import { type AnyNodeId, findLevelAncestorId, sceneRegistry, useScene } from '@pascal-app/core'
import {
  BATCHED_LAYER,
  getLevelPresentationY,
  SCENE_LAYER,
  SHADOW_ONLY_LAYER,
  type useViewer,
} from '@pascal-app/viewer'
import {
  Box3,
  type InstancedMesh,
  type Mesh,
  type Object3D,
  type SkinnedMesh,
  Vector3,
} from 'three'

type Ha3dLevelMode = ReturnType<typeof useViewer.getState>['levelMode']
const STRUCTURE = new Set(['wall', 'slab', 'ceiling', 'roof', 'column', 'beam', 'stair'])

function finite(bounds: Box3) {
  return (
    !bounds.isEmpty() && [...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite)
  )
}

function geometryBounds(root: Object3D) {
  const result = new Box3()
  const box = new Box3()
  const semanticRoots = new Set(sceneRegistry.nodes.values())
  root.updateWorldMatrix(true, true)
  root.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh || !mesh.geometry?.getAttribute('position')) return
    if (
      ![SCENE_LAYER, BATCHED_LAYER, SHADOW_ONLY_LAYER].some((layer) => mesh.layers.isEnabled(layer))
    )
      return
    for (
      let ancestor: Object3D | null = mesh;
      ancestor && ancestor !== root;
      ancestor = ancestor.parent
    ) {
      if (!ancestor.visible) return
      if (semanticRoots.has(ancestor)) return
    }
    // A group includes invisible collision proxies and imported decoration;
    // this mesh's own bounds exclude its children and presentation helpers.
    const aggregate = mesh as InstancedMesh | SkinnedMesh
    if ((mesh as InstancedMesh).isInstancedMesh || (mesh as SkinnedMesh).isSkinnedMesh) {
      aggregate.computeBoundingBox()
      if (!aggregate.boundingBox) return
      box.copy(aggregate.boundingBox).applyMatrix4(mesh.matrixWorld)
    } else {
      mesh.geometry.computeBoundingBox()
      if (!mesh.geometry.boundingBox) return
      box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
    }
    if (finite(box)) result.union(box)
  })
  return result
}

export function resolveHa3dSceneCameraBoundsDetail(
  levelId: string | null,
  levelMode: Ha3dLevelMode,
) {
  const nodes = useScene.getState().nodes
  const candidates: Array<{ id: string; kind: string; bounds: Box3; structural: boolean }> = []
  for (const [id, object] of sceneRegistry.nodes) {
    const node = nodes[id as AnyNodeId]
    if (
      !node ||
      ['site', 'building', 'level', 'zone'].includes(node.type) ||
      node.visible === false
    )
      continue
    let ancestor = node
    const visited = new Set<string>()
    while (ancestor.type !== 'building' && ancestor.parentId && !visited.has(ancestor.id)) {
      visited.add(ancestor.id)
      const parent = nodes[ancestor.parentId as AnyNodeId]
      if (!parent || (parent.type !== 'site' && parent.visible === false)) break
      ancestor = parent
    }
    if (ancestor.type !== 'building') continue
    const ownerLevel = findLevelAncestorId(node.id, nodes)
    if (levelMode === 'solo' && levelId && ownerLevel !== levelId) continue
    const bounds = geometryBounds(object)
    const level = ownerLevel ? sceneRegistry.nodes.get(ownerLevel) : null
    if (level) {
      const offset = new Vector3(
        0,
        getLevelPresentationY(ownerLevel!, nodes, levelMode) - level.position.y,
        0,
      )
      if (level.parent) {
        level.parent.updateWorldMatrix(true, false)
        offset
          .applyMatrix4(level.parent.matrixWorld)
          .sub(new Vector3().setFromMatrixPosition(level.parent.matrixWorld))
      }
      bounds.translate(offset)
    }
    if (finite(bounds))
      candidates.push({ id, kind: node.type, bounds, structural: STRUCTURE.has(node.type) })
  }
  const structural = candidates.filter((entry) => entry.structural)
  const chosen = structural.length > 0 ? structural : candidates
  const bounds = new Box3()
  for (const entry of chosen) bounds.union(entry.bounds)
  return {
    bounds: finite(bounds) ? bounds : null,
    source: structural.length > 0 ? 'building-structure' : 'building-content',
    contributors: chosen.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      min: entry.bounds.min.toArray(),
      max: entry.bounds.max.toArray(),
    })),
  }
}

export function resolveHa3dSceneCameraBounds(
  levelId: string | null,
  levelMode: Ha3dLevelMode,
): Box3 | null {
  return resolveHa3dSceneCameraBoundsDetail(levelId, levelMode).bounds
}
