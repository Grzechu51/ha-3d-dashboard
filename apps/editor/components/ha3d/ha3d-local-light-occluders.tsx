'use client'

import { CEILING_DRAW_OFFSET, sceneRegistry } from '@pascal-app/core'
import { LOCAL_LIGHT_OCCLUDER_LAYER, SHADOW_ONLY_LAYER, useViewer } from '@pascal-app/viewer'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, type Object3D } from 'three'
import { getHa3dProjectConfigSnapshot } from '../../lib/ha3d/project-config'

const STRUCTURE_KINDS = [
  'wall',
  'slab',
  'ceiling',
  'roof',
  'column',
  'beam',
  'stair',
  'door',
  'window',
]

export function Ha3dLocalLightOccluders() {
  const scene = useThree((state) => state.scene)
  const cache = useRef({
    revision: -1,
    roots: [] as Object3D[],
    childCounts: [] as number[],
    meshes: new Set<Mesh>(),
    openingFlags: new Map<Mesh, boolean>(),
    covers: [] as { source: Mesh; root: Object3D; proxy: Mesh; offset: Matrix4 }[],
  })
  const clearCovers = useCallback(() => {
    for (const { proxy } of cache.current.covers) {
      scene.remove(proxy)
      ;(proxy.material as MeshBasicMaterial).dispose()
    }
    cache.current.covers = []
  }, [scene])
  useEffect(
    () => () => {
      for (const mesh of cache.current.meshes) mesh.layers.disable(LOCAL_LIGHT_OCCLUDER_LAYER)
      for (const [mesh, original] of cache.current.openingFlags) mesh.castShadow = original
      clearCovers()
    },
    [clearCovers],
  )

  useFrame(() => {
    const coversIds = getHa3dProjectConfigSnapshot()
      .bindings.filter((binding) => binding.enabled && binding.domain === 'cover')
      .map((binding) => binding.nodeId)
    const rootIds = new Set([
      ...STRUCTURE_KINDS.flatMap((kind) => [...(sceneRegistry.byType[kind] ?? [])]),
      ...coversIds,
    ])
    const roots = [...rootIds].flatMap((id) => {
      const root = sceneRegistry.nodes.get(id)
      return root ? [root] : []
    })
    const previous = cache.current
    const revision = useViewer.getState().geometryRevision
    if (
      revision !== previous.revision ||
      roots.length !== previous.roots.length ||
      roots.some((root, index) => root.children.length !== previous.childCounts[index]) ||
      roots.some((root, index) => root !== previous.roots[index])
    ) {
      for (const mesh of previous.meshes) mesh.layers.disable(LOCAL_LIGHT_OCCLUDER_LAYER)
      for (const [mesh, original] of previous.openingFlags) mesh.castShadow = original
      clearCovers()
      const registered = new Set(sceneRegistry.nodes.values())
      const meshes = new Set<Mesh>()
      const openingFlags = new Map<Mesh, boolean>()
      const covers: typeof previous.covers = []
      for (const root of roots) {
        const opening = [
          ...(sceneRegistry.byType.window ?? []),
          ...(sceneRegistry.byType.door ?? []),
          ...coversIds,
        ].some((id) => sceneRegistry.nodes.get(id) === root)
        const cover = [
          ...(sceneRegistry.byType.roof ?? []),
          ...(sceneRegistry.byType.ceiling ?? []),
        ].some((id) => sceneRegistry.nodes.get(id) === root)
        const visit = (object: Object3D) => {
          if (object !== root && registered.has(object)) return
          if (object !== root && !object.visible) return
          const mesh = object as Mesh
          if (opening && mesh.isMesh) {
            openingFlags.set(mesh, mesh.castShadow)
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
            mesh.castShadow = materials.some(
              (material) =>
                material.visible &&
                (!material.transparent || material.opacity >= 1) &&
                !((material as { transmission?: number }).transmission ?? 0),
            )
          }
          if (mesh.isMesh && mesh.castShadow) {
            meshes.add(mesh)
            if (cover) {
              // Borrow the real cut geometry; hiding a cover never fills its skylight/stair holes.
              const proxy = new Mesh(mesh.geometry, new MeshBasicMaterial({ side: DoubleSide }))
              proxy.name = 'ha3d-hidden-cover-shadow'
              proxy.matrixAutoUpdate = false
              proxy.castShadow = true
              proxy.layers.set(SHADOW_ONLY_LAYER)
              proxy.layers.enable(LOCAL_LIGHT_OCCLUDER_LAYER)
              scene.add(proxy)
              // The visible underside is lowered to avoid z-fighting; its shadow seals at the physical ceiling plane.
              const ceiling = [...(sceneRegistry.byType.ceiling ?? [])].some(
                (id) => sceneRegistry.nodes.get(id) === root,
              )
              const offset = new Matrix4().makeTranslation(0, ceiling ? CEILING_DRAW_OFFSET : 0, 0)
              covers.push({ source: mesh, root, proxy, offset })
            }
          }
          for (const child of object.children) visit(child)
        }
        visit(root)
      }
      cache.current = {
        revision,
        roots,
        childCounts: roots.map((root) => root.children.length),
        meshes,
        openingFlags,
        covers,
      }
    }
    // Batching/cutaway owners can replace layer masks after a geometry rebuild.
    for (const mesh of cache.current.meshes) mesh.layers.enable(LOCAL_LIGHT_OCCLUDER_LAYER)
    for (const { source, root, proxy, offset } of cache.current.covers) {
      let ancestor = root.parent
      let ancestorsVisible = true
      while (ancestor) {
        ancestorsVisible &&= ancestor.visible
        ancestor = ancestor.parent
      }
      proxy.visible = !root.visible && ancestorsVisible
      source.updateWorldMatrix(true, false)
      proxy.geometry = source.geometry
      proxy.matrix.copy(source.matrixWorld).multiply(offset)
      proxy.matrixWorldNeedsUpdate = true
    }
  })
  return null
}
