'use client'

import { emitter } from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'
import { CameraControls, type CameraControlsImpl } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { type OrthographicCamera, type PerspectiveCamera, Vector3 } from 'three'
import { resolveHa3dSceneCameraBoundsDetail } from '../../lib/ha3d/camera-bounds'
import {
  type Ha3dDashboardCameraPreset,
  resolveHa3dDashboardCameraPose,
} from '../../lib/ha3d/dashboard-camera'

export type Ha3dDashboardCameraRequest = Readonly<{ id: number; preset: Ha3dDashboardCameraPreset }>

export function Ha3dCameraFraming({
  request,
  editor = false,
}: {
  request: Ha3dDashboardCameraRequest | null
  editor?: boolean
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera | OrthographicCamera
  const control = useThree((state) => state.controls) as CameraControlsImpl | null
  const { width, height } = useThree((state) => state.size)
  const selectedLevelId = useViewer((state) => state.selection.levelId)
  const levelMode = useViewer((state) => state.levelMode)
  const appliedRequest = useRef<Ha3dDashboardCameraRequest | null>(null)
  const diagnostics = useRef<{ elapsed: number; samples: unknown[]; requested: unknown } | null>(
    null,
  )

  useFrame((_, delta) => {
    const record = diagnostics.current
    if (!record?.requested || !control || record.samples.length >= 40) return
    record.elapsed += delta
    if (record.elapsed < 0.5) return
    record.elapsed = 0
    const sample = {
      at: performance.now(),
      position: camera.position.toArray(),
      target: control.getTarget(new Vector3(), false).toArray(),
      endpoint: control.getPosition(new Vector3()).toArray(),
      zoom: camera.zoom,
      near: camera.near,
      far: camera.far,
      frustum: (camera as OrthographicCamera).isOrthographicCamera
        ? {
            left: (camera as OrthographicCamera).left,
            right: (camera as OrthographicCamera).right,
            top: (camera as OrthographicCamera).top,
            bottom: (camera as OrthographicCamera).bottom,
          }
        : undefined,
      fov: (camera as PerspectiveCamera).fov,
      aspect: width / height,
      projection: (camera as PerspectiveCamera).isPerspectiveCamera
        ? 'perspective'
        : 'orthographic',
    }
    record.samples.push(sample)
    if ([1, 4, 12, 40].includes(record.samples.length))
      console.info('[ha3d/camera] settled-pose sample', JSON.stringify(sample))
  })

  useEffect(() => {
    if (typeof window === 'undefined') return
    const enabled =
      process.env.NODE_ENV === 'development' ||
      new URLSearchParams(window.location.search).get('ha3dCameraDebug') === '1'
    if (!enabled) return
    const record = { elapsed: 0, samples: [] as unknown[], requested: null as unknown }
    diagnostics.current = record
    const host = window as typeof window & { __ha3dCameraDiagnostics?: typeof record }
    host.__ha3dCameraDiagnostics = record
    return () => {
      diagnostics.current = null
      if (host.__ha3dCameraDiagnostics === record) delete host.__ha3dCameraDiagnostics
    }
  }, [])

  useEffect(() => {
    if (!request || request === appliedRequest.current || !control || width <= 0 || height <= 0)
      return
    const detail = resolveHa3dSceneCameraBoundsDetail(selectedLevelId, levelMode)
    const bounds = detail.bounds
    if (!bounds) {
      if (diagnostics.current) {
        diagnostics.current.requested = {
          request,
          selectedLevelId,
          levelMode,
          error: 'No finite building bounds',
          source: detail.source,
          contributors: detail.contributors,
        }
        diagnostics.current.samples.length = 0
        console.info('[ha3d/camera] requested', JSON.stringify(diagnostics.current.requested))
      }
      return
    }
    const center = bounds.getCenter(new Vector3())
    const size = bounds.getSize(new Vector3())
    const perspective = (camera as PerspectiveCamera).isPerspectiveCamera
    const projection = perspective ? 'perspective' : 'orthographic'
    const pose = resolveHa3dDashboardCameraPose(
      { center: [center.x, center.y, center.z], size: [size.x, size.y, size.z] },
      request.preset,
      {
        aspect: width / height,
        fov: perspective ? (camera as PerspectiveCamera).getEffectiveFOV() : 50,
        near: camera.near,
        projection,
      },
    )
    if (!pose) {
      if (diagnostics.current) {
        diagnostics.current.requested = {
          request,
          selectedLevelId,
          levelMode,
          error: 'Invalid framing inputs',
          center: center.toArray(),
          size: size.toArray(),
          projection,
          near: camera.near,
          fov: (camera as PerspectiveCamera).fov,
          viewport: { width, height },
        }
        diagnostics.current.samples.length = 0
        console.info('[ha3d/camera] requested', JSON.stringify(diagnostics.current.requested))
      }
      return
    }
    appliedRequest.current = request
    if (diagnostics.current) {
      diagnostics.current.requested = {
        at: performance.now(),
        request,
        levelMode,
        selectedLevelId,
        bounds: {
          min: bounds.min.toArray(),
          max: bounds.max.toArray(),
          center: center.toArray(),
          size: size.toArray(),
          source: detail.source,
          contributors: detail.contributors,
        },
        pose,
        projection,
        fov: (camera as PerspectiveCamera).fov,
        aspect: width / height,
        viewport: { width, height },
        near: camera.near,
        far: camera.far,
        zoom: camera.zoom,
      }
      diagnostics.current.elapsed = 0
      diagnostics.current.samples.length = 0
      console.info('[ha3d/camera] requested', JSON.stringify(diagnostics.current.requested))
    }
    const distance = new Vector3(...pose.position).distanceTo(center)
    control.maxDistance = Math.max(control.maxDistance, distance)
    camera.far = Math.max(camera.far, distance + size.length())
    camera.updateProjectionMatrix()
    if (editor) {
      emitter.emit('camera-controls:apply-pose', {
        position: [...pose.position],
        target: [...pose.target],
        projection,
        viewWidth: pose.viewWidth,
      })
    } else {
      if (!perspective)
        void control.zoomTo(
          ((camera as OrthographicCamera).right - (camera as OrthographicCamera).left) /
            pose.viewWidth,
          true,
        )
      void control.setLookAt(...pose.position, ...pose.target, true)
    }
  }, [camera, control, editor, height, levelMode, request, selectedLevelId, width])
  return null
}

export function Ha3dDashboardCameraControls({
  request,
}: {
  request: Ha3dDashboardCameraRequest | null
}) {
  return (
    <>
      <CameraControls
        makeDefault
        maxDistance={250}
        maxPolarAngle={Math.PI / 2}
        minDistance={0.5}
        smoothTime={0.35}
      />
      <Ha3dCameraFraming request={request} />
    </>
  )
}
