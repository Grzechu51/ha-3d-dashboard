import {
  type AnyNodeId,
  CEILING_DRAW_OFFSET,
  CeilingNode,
  pointInPolygon,
  resolveCeilingHeight,
  sceneRegistry,
  useScene,
} from '@pascal-app/core'
import { Object3D } from 'three'

export function ceilingMounts(levelId: string) {
  const { nodes } = useScene.getState()
  const level = nodes[levelId as AnyNodeId]
  return level?.type === 'level'
    ? level.children.flatMap((id) => {
        const node = nodes[id as AnyNodeId]
        return node?.type === 'ceiling' ? [node] : []
      })
    : []
}

export function canMountAt(ceiling: CeilingNode, x: number, z: number) {
  return (
    pointInPolygon(x, z, ceiling.polygon) &&
    !ceiling.holes.some((hole) => pointInPolygon(x, z, hole))
  )
}

export function createCeilingMount(levelId: string, x: number, z: number) {
  const scene = useScene.getState()
  const level = scene.nodes[levelId as AnyNodeId]
  if (level?.type !== 'level') return null
  if (ceilingMounts(levelId).some((ceiling) => pointInPolygon(x, z, ceiling.polygon))) return null
  for (const id of level.children) {
    const slab = scene.nodes[id as AnyNodeId]
    if (
      slab?.type !== 'slab' ||
      slab.visible === false ||
      !pointInPolygon(x, z, slab.polygon) ||
      slab.holes.some((hole) => pointInPolygon(x, z, hole))
    )
      continue
    const ceiling = CeilingNode.parse({
      name: 'Lighting mount',
      parentId: level.id,
      polygon: slab.polygon,
      holes: slab.holes,
    })
    scene.createNode(ceiling, level.id)
    return ceiling
  }
  return null
}

export function ceilingMountFrame(ceiling: CeilingNode) {
  const mesh = sceneRegistry.nodes.get(ceiling.id)
  if (mesh) return mesh
  const level = ceiling.parentId && sceneRegistry.nodes.get(ceiling.parentId)
  if (!level) return null
  level.updateWorldMatrix(true, false)
  const object = new Object3D()
  const y = resolveCeilingHeight(ceiling, useScene.getState().nodes) - CEILING_DRAW_OFFSET
  object.applyMatrix4(level.matrixWorld)
  object.translateY(y)
  object.updateMatrixWorld(true)
  return object
}
