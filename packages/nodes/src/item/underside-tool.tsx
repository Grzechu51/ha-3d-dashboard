'use client'

import {
  type AnyNodeId,
  type AssetInput,
  emitter,
  type GridEvent,
  ItemNode,
  type NodeEvent,
  sceneRegistry,
  useScene,
} from '@pascal-app/core'
import { nodeLevelFrame } from '@pascal-app/core/procedural-items'
import {
  isGridSnapActive,
  triggerSFX,
  useDraftNode,
  useEditor,
  useInteractionScope,
  useRegistryToolContext,
} from '@pascal-app/editor'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Euler, type Object3D, Quaternion, Vector3 } from 'three'
import { undersidePlacement, undersidePlacementInPlan } from './underside-placement'

export default function UndersideTool({ asset, source }: { asset: AssetInput; source?: ItemNode }) {
  const { activeLevelId, sceneApi, selectNode } = useRegistryToolContext()
  const draft = useDraftNode()
  const prototype = useMemo(
    () => source ?? ItemNode.parse({ asset, name: asset.name }),
    [asset, source],
  )
  const valid = useRef(false)
  const raycasts = useRef(new Map<Object3D, Object3D['raycast']>())
  const roots = useRef(new Set<Object3D>())
  useFrame(() => {
    const mesh = draft.current ? sceneRegistry.nodes.get(draft.current.id) : null
    if (!mesh) return
    roots.current.add(mesh)
    mesh.visible = valid.current
    mesh.traverse((child) => {
      if (raycasts.current.has(child)) return
      raycasts.current.set(child, child.raycast)
      child.raycast = () => {}
    })
  })
  useEffect(() => {
    if (!activeLevelId) return
    const temporal = useScene.temporal.getState()
    const tracking = temporal.isTracking
    temporal.pause()
    if (source && sceneApi.get(source.id)) draft.adopt(source)
    let last: ReturnType<typeof undersidePlacement> = null
    const sourceMesh = source ? sceneRegistry.nodes.get(source.id) : null
    const levelMesh = sceneRegistry.nodes.get(activeLevelId)
    const levelYaw = levelMesh
      ? new Euler().setFromQuaternion(levelMesh.getWorldQuaternion(new Quaternion()), 'YXZ').y
      : 0
    const sourceFrame =
      source && sceneApi.get(source.id) ? nodeLevelFrame(source.id, sceneApi.nodes()) : null
    let yaw = sourceMesh
      ? new Euler().setFromQuaternion(sourceMesh.getWorldQuaternion(new Quaternion()), 'YXZ').y
      : sourceFrame
        ? Math.atan2(sourceFrame.axes[2][0], sourceFrame.axes[2][2]) + levelYaw
        : levelYaw
    let scopeId = prototype.id
    let view: '2d' | '3d' = '3d'
    let grab: { hostId: string; x: number; z: number } | null = null
    const snap = (value: number) =>
      isGridSnapActive()
        ? Math.round(value / useEditor.getState().gridSnapStep) * useEditor.getState().gridSnapStep
        : value
    const scope = () => {
      const node = source ?? draft.current ?? prototype
      scopeId = node.id
      useInteractionScope.getState().begin(
        source
          ? {
              kind: 'moving',
              node,
              nodeId: node.id,
              nodeType: 'item',
              view,
            }
          : {
              kind: 'placing',
              node,
              nodeId: node.id,
              nodeType: 'item',
              view,
              pressDrag: false,
              driver: 'registry-tool',
            },
      )
    }
    scope()
    const preview = (pose: ReturnType<typeof undersidePlacement>) => {
      last = pose
      valid.current = !!pose
      if (!pose) return
      if (!draft.current) {
        draft.create(
          new Vector3(...pose.position),
          asset,
          pose.rotation,
          source?.scale,
          source?.slots,
          source?.metadata?.isNew ? source : undefined,
        )
        scope()
      }
      draft.updateSurface(pose, null)
    }
    const onHostMove = (event: NodeEvent) => {
      if (event.node.type !== 'cabinet') return
      const mesh = sceneRegistry.nodes.get(event.node.id)
      if (!mesh) return
      const local = mesh.worldToLocal(new Vector3(...event.position))
      const hostYaw = new Euler().setFromQuaternion(
        mesh.getWorldQuaternion(new Quaternion()),
        'YXZ',
      ).y
      if (source?.parentId === event.node.id && !source.metadata?.isNew) {
        grab ??= {
          hostId: event.node.id,
          x: source.position[0] - local.x,
          z: source.position[2] - local.z,
        }
        if (grab.hostId === event.node.id) {
          local.x += grab.x
          local.z += grab.z
        }
      } else grab = null
      preview(
        undersidePlacement(
          event.node,
          draft.current ?? prototype,
          local.toArray(),
          yaw - hostYaw,
          sceneApi,
          snap,
        ),
      )
      if (last) event.stopPropagation()
    }
    const inPlan = (event: GridEvent) =>
      typeof SVGElement !== 'undefined' && event.nativeEvent?.target instanceof SVGElement
    const onGridMove = (event: GridEvent) => {
      if (inPlan(event)) {
        view = '2d'
        useInteractionScope.getState().update({ kind: source ? 'moving' : 'placing', view })
        preview(
          undersidePlacementInPlan(
            draft.current ?? prototype,
            [event.localPosition[0], event.localPosition[2]],
            activeLevelId,
            sceneApi,
            snap,
            yaw - levelYaw,
          ),
        )
      } else {
        view = '3d'
        last = null
        valid.current = false
      }
    }
    const commit = () => {
      if (!last || !draft.current) return
      const host = sceneApi.get(last.parentId as AnyNodeId)
      if (!host) return
      const checked = undersidePlacement(
        host,
        draft.current,
        last.position,
        last.rotation[1],
        sceneApi,
      )
      if (!checked) return
      if (source) useEditor.getState().setMovingNodeOrigin('3d')
      const id = draft.commit(checked)
      if (!id) return
      valid.current = false
      selectNode(id as AnyNodeId)
      triggerSFX('sfx:item-place')
      if (source) useEditor.getState().setMovingNode(null)
      else if (useEditor.getState().getContinuation('point') === 'repeat') {
        last = null
        scope()
      } else useEditor.getState().setTool(null)
      if (source || useEditor.getState().getContinuation('point') !== 'repeat')
        useEditor.getState().setMode('select')
    }
    const onHostClick = (event: NodeEvent) => {
      onHostMove(event)
      if (last) {
        event.stopPropagation()
        commit()
      }
    }
    const onGridClick = (event: GridEvent) => {
      if (inPlan(event)) {
        onGridMove(event)
        commit()
      }
    }
    const onCancel = () => {
      valid.current = false
      last = null
      draft.destroy()
      if (source) useEditor.getState().setMovingNode(null)
      else useEditor.getState().setTool(null)
      useEditor.getState().setMode('select')
    }
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest('input,textarea,[contenteditable=true]')) return
      if (event.key.toLowerCase() !== 'r' && event.key.toLowerCase() !== 't') return
      event.preventDefault()
      yaw += ((event.key.toLowerCase() === 'r' ? 1 : -1) * Math.PI) / 4
      if (last && draft.current) {
        const host = sceneApi.get(last.parentId as AnyNodeId)
        if (host)
          preview(
            undersidePlacement(
              host,
              draft.current,
              last.position,
              last.rotation[1] + ((event.key.toLowerCase() === 'r' ? 1 : -1) * Math.PI) / 4,
              sceneApi,
              snap,
            ),
          )
      }
    }
    emitter.on('cabinet:move', onHostMove)
    emitter.on('cabinet:enter', onHostMove)
    emitter.on('cabinet:click', onHostClick)
    emitter.on('grid:move', onGridMove)
    emitter.on('grid:click', onGridClick)
    emitter.on('tool:cancel', onCancel)
    window.addEventListener('keydown', onKey)
    return () => {
      emitter.off('cabinet:move', onHostMove)
      emitter.off('cabinet:enter', onHostMove)
      emitter.off('cabinet:click', onHostClick)
      emitter.off('grid:move', onGridMove)
      emitter.off('grid:click', onGridClick)
      emitter.off('tool:cancel', onCancel)
      window.removeEventListener('keydown', onKey)
      draft.destroy()
      for (const mesh of roots.current) mesh.visible = true
      roots.current.clear()
      for (const [mesh, raycast] of raycasts.current) mesh.raycast = raycast
      raycasts.current.clear()
      useInteractionScope
        .getState()
        .endIf(
          (current) =>
            (current.kind === 'moving' || current.kind === 'placing') && current.nodeId === scopeId,
        )
      if (tracking) temporal.resume()
    }
  }, [activeLevelId, asset, draft, prototype, sceneApi, selectNode, source])
  return null
}
