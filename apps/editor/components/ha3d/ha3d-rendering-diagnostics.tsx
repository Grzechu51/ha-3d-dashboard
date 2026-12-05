'use client'

import { type AnyNodeId, sceneRegistry, useScene } from '@pascal-app/core'
import { useGraphicsQuality, useItemLightPool, useViewer } from '@pascal-app/viewer'
import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { type Mesh, type MeshStandardMaterial, type PointLight, Raycaster, Vector3 } from 'three'
import { getHa3dProjectConfigSnapshot } from '../../lib/ha3d/project-config'
import { getHomeAssistantRuntimeSnapshot } from '../../lib/ha3d/runtime'

type DebugWindow = Window & {
  ha3dRenderingDebug?: (wallId?: string) => unknown
  ha3dRenderingControl?: (
    command:
      | 'sun-shadows'
      | 'sky-shadows'
      | 'flat-materials'
      | 'natural-shadow-offsets'
      | 'natural-shadow-filter',
    enabled: boolean,
  ) => void
}

export function Ha3dRenderingDiagnostics() {
  const { scene, camera, gl } = useThree()
  const quality = useGraphicsQuality()

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      new URLSearchParams(window.location.search).get('ha3dRenderingDebug') !== '1'
    )
      return
    const target = window as DebugWindow
    const shadowFlags = new Map<PointLight, boolean>()
    const shadowParameters = new Map<
      PointLight,
      { bias: number; normalBias: number; radius: number }
    >()
    const materialMaps = new Map<
      MeshStandardMaterial,
      { map: MeshStandardMaterial['map']; normalMap: MeshStandardMaterial['normalMap'] }
    >()
    const control: NonNullable<DebugWindow['ha3dRenderingControl']> = (command, enabled) => {
      let index = 0
      scene.traverse((object) => {
        const light = object as PointLight
        if (light.type === 'DirectionalLight') {
          if (command === 'natural-shadow-offsets' || command === 'natural-shadow-filter') {
            if (!shadowParameters.has(light))
              shadowParameters.set(light, {
                bias: light.shadow.bias,
                normalBias: light.shadow.normalBias,
                radius: light.shadow.radius,
              })
            const saved = shadowParameters.get(light)!
            if (command === 'natural-shadow-offsets') {
              light.shadow.bias = enabled ? saved.bias : 0
              light.shadow.normalBias = enabled ? saved.normalBias : 0
            } else light.shadow.radius = enabled ? saved.radius : 0
            return
          }
          const selected = index++ === (command === 'sun-shadows' ? 0 : 1)
          if (command !== 'flat-materials' && selected) {
            if (!shadowFlags.has(light)) shadowFlags.set(light, light.castShadow)
            light.castShadow = enabled
          }
        }
        const mesh = object as Mesh
        if (command !== 'flat-materials' || !mesh.isMesh) return
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          const m = material as MeshStandardMaterial
          if (
            !m.isMeshStandardMaterial &&
            !('isMeshStandardNodeMaterial' in m) &&
            !('isMeshLambertNodeMaterial' in m)
          )
            continue
          if (!materialMaps.has(m)) materialMaps.set(m, { map: m.map, normalMap: m.normalMap })
          const maps = materialMaps.get(m)!
          m.map = enabled ? null : maps.map
          m.normalMap = enabled ? null : maps.normalMap
          m.needsUpdate = true
        }
      })
    }
    const snapshot = (wallId?: string) => {
      const bindings = getHa3dProjectConfigSnapshot().bindings.filter((b) => b.domain === 'light')
      const adapter = getHomeAssistantRuntimeSnapshot().adapter
      const root = gl.domElement?.getRootNode?.() as ShadowRoot | undefined
      const host = root?.host as HTMLElement | undefined
      const lights: unknown[] = []
      scene.traverse((object) => {
        const light = object as PointLight
        if (!light.isLight) return
        lights.push({
          type: light.type,
          sourceKey: light.userData.itemLightSourceKey,
          position: light.position.toArray(),
          color: light.color.getHexString(),
          intensity: light.intensity,
          castShadow: light.castShadow,
          shadow: light.shadow && {
            bias: light.shadow.bias,
            normalBias: light.shadow.normalBias,
            layers: light.shadow.camera.layers.mask,
            size: light.shadow.mapSize.toArray(),
            camera: { near: light.shadow.camera.near, far: light.shadow.camera.far },
          },
        })
      })
      return {
        frontend: host && {
          configuredVersion: host.dataset.ha3dVersion,
          executedVersion: host.dataset.ha3dFrontendVersion,
          buildId: host.dataset.ha3dBuildId,
        },
        icons: Array.from(root?.querySelectorAll<HTMLImageElement>('img') ?? [])
          .filter((image) => image.src.includes('/icons/'))
          .map((image) => ({
            path: new URL(image.currentSrc || image.src).pathname,
            complete: image.complete,
            width: image.naturalWidth,
            height: image.naturalHeight,
          })),
        backend: (gl as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend
          ?.isWebGPUBackend
          ? 'WebGPU'
          : 'WebGL2',
        quality,
        theme: useViewer.getState().sceneTheme,
        camera: camera.matrixWorld.toArray(),
        bindings: bindings.map(({ nodeId, entityId, enabled }) => ({ nodeId, entityId, enabled })),
        entities: [...new Set(bindings.map((b) => b.entityId))].map((id) => {
          const entity = adapter?.getEntity(id)
          return {
            id,
            state: entity?.state,
            attributes: Object.fromEntries(
              ['color_mode', 'brightness', 'rgb_color', 'rgbw_color', 'color_temp_kelvin'].map(
                (key) => [key, entity?.attributes[key]],
              ),
            ),
          }
        }),
        sources: [...useItemLightPool.getState().registrations.values()].map((source) => {
          const position = new Vector3()
          const located = source.getWorldPosition(position)
          const ray = new Raycaster(position, new Vector3(0, -1, 0), 0.01, 30)
          ray.layers.mask =
            source.shadowCasterLayer === undefined ? 1 : 1 << source.shadowCasterLayer
          const below = located
            ? ray.intersectObjects(scene.children, true).find((hit) => {
                const mesh = hit.object as Mesh
                return mesh.castShadow && mesh.visible
              })
            : undefined
          let hitRoot = below?.object
          const entries = [...sceneRegistry.nodes.entries()]
          let hitId: string | undefined
          while (hitRoot && !hitId) {
            hitId = entries.find(([, object]) => object === hitRoot)?.[0]
            hitRoot = hitRoot.parent ?? undefined
          }
          return {
            key: source.key,
            allocationGroup: source.allocationGroup,
            eligible: source.isEligible(),
            intensity: source.getIntensity(),
            color: source.color,
            position: located ? position.toArray() : null,
            below: below && {
              nodeId: hitId,
              distance: below.distance,
              point: below.point.toArray(),
            },
          }
        }),
        lights,
        walls: [...(sceneRegistry.byType.wall ?? [])].map((id) => {
          const meshes: unknown[] = []
          sceneRegistry.nodes.get(id)?.traverse((object) => {
            const mesh = object as Mesh
            if (!mesh.isMesh) return
            const geometry = mesh.geometry
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
            meshes.push({
              uuid: mesh.uuid,
              name: mesh.name,
              visible: mesh.visible,
              layers: mesh.layers.mask,
              castShadow: mesh.castShadow,
              receiveShadow: mesh.receiveShadow,
              matrix: mesh.matrixWorld.toArray(),
              vertices: geometry.getAttribute('position')?.count,
              groups: geometry.groups,
              materials: materials.map((material) => {
                const m = material as MeshStandardMaterial
                return {
                  type: m.type,
                  side: m.side,
                  map: Boolean(m.map),
                  normalMap: Boolean(m.normalMap),
                  normalScale: m.normalScale?.toArray(),
                }
              }),
              // Raw buffers are opt-in for one wall, so a large project stays inspectable.
              geometry:
                id === wallId
                  ? {
                      type: 'BufferGeometry',
                      data: {
                        attributes: Object.fromEntries(
                          ['position', 'normal', 'uv', 'uv2', 'tangent'].flatMap((key) => {
                            const attribute = geometry.getAttribute(key)
                            return attribute
                              ? [
                                  [
                                    key,
                                    {
                                      itemSize: attribute.itemSize,
                                      array: Array.from(attribute.array),
                                    },
                                  ],
                                ]
                              : []
                          }),
                        ),
                        index: geometry.index
                          ? { array: Array.from(geometry.index.array) }
                          : undefined,
                      },
                    }
                  : undefined,
            })
          })
          const node = useScene.getState().nodes[id as AnyNodeId]
          return {
            id,
            node:
              node?.type === 'wall'
                ? {
                    start: node.start,
                    end: node.end,
                    height: node.height,
                    thickness: node.thickness,
                    curveOffset: node.curveOffset,
                  }
                : undefined,
            meshes,
          }
        }),
      }
    }
    target.ha3dRenderingDebug = snapshot
    target.ha3dRenderingControl = control
    return () => {
      if (target.ha3dRenderingDebug === snapshot) delete target.ha3dRenderingDebug
      if (target.ha3dRenderingControl === control) delete target.ha3dRenderingControl
      for (const [light, flag] of shadowFlags) light.castShadow = flag
      for (const [light, parameters] of shadowParameters) Object.assign(light.shadow, parameters)
      for (const [material, maps] of materialMaps) {
        material.map = maps.map
        material.normalMap = maps.normalMap
        material.needsUpdate = true
      }
    }
  }, [scene, camera, gl, quality])

  return null
}
