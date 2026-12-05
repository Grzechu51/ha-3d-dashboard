import {
  type AnyNode,
  type AnyNodeId,
  findLevelAncestorId,
  getScaledDimensions,
  type ItemNode,
  resolveSurfacePlacement,
  type SceneApi,
} from '@pascal-app/core'
import { nodeLevelFrame } from '@pascal-app/core/procedural-items'

export function undersidePlacement(
  host: AnyNode,
  item: ItemNode,
  point: [number, number, number],
  rotationY: number,
  scene: Pick<SceneApi, 'get' | 'nodes'>,
  snapScalar?: (value: number, dimension: number) => number,
) {
  const pose = resolveSurfacePlacement({
    host,
    mounting: 'underside',
    childKind: item.type,
    childId: item.id,
    childFootprint: { size: getScaledDimensions(item), rotationY, rotation: [0, rotationY, 0] },
    hit: { point, normalWorldY: -1 },
    scene,
    snapScalar,
  })
  return pose
    ? {
        parentId: host.id,
        position: [...pose.position] as ItemNode['position'],
        rotation: [0, rotationY, 0] as ItemNode['rotation'],
        supportSlabId: undefined,
      }
    : null
}

export function undersidePlacementInPlan(
  item: ItemNode,
  point: readonly [number, number],
  levelId: AnyNodeId,
  scene: Pick<SceneApi, 'get' | 'nodes'>,
  snapScalar?: (value: number, dimension: number) => number,
  levelRotationY?: number,
) {
  const nodes = scene.nodes()
  const itemFrame = nodes[item.id] ? nodeLevelFrame(item.id, nodes) : null
  const yaw =
    levelRotationY ??
    (itemFrame ? Math.atan2(itemFrame.axes[2][0], itemFrame.axes[2][2]) : item.rotation[1])
  const hosts = Object.values(nodes)
    .filter((host) => host.type === 'cabinet' && findLevelAncestorId(host.id, nodes) === levelId)
    .sort((a, b) => Number(b.id === item.parentId) - Number(a.id === item.parentId))
  for (const host of hosts) {
    const hostFrame = nodeLevelFrame(host.id, nodes)
    const delta = [point[0] - hostFrame.position[0], 0, point[1] - hostFrame.position[2]]
    const local = hostFrame.axes.map((axis) =>
      axis.reduce((sum, value, i) => sum + value * delta[i]!, 0),
    ) as ItemNode['position']
    const hostYaw = Math.atan2(hostFrame.axes[2][0], hostFrame.axes[2][2])
    const pose = undersidePlacement(host, item, local, yaw - hostYaw, scene, snapScalar)
    if (pose) return pose
  }
  return null
}
