import {
  type AnyNode,
  type AnyNodeId,
  findLevelAncestorId,
  getLinkedWallUpdates,
  getScaledDimensions,
  getWallCurveLength,
  type WallNode,
} from '@pascal-app/core'
import { nodeLevelFrame, transformPoint, type Vec3 } from '@pascal-app/core/procedural-items'

type Nodes = Record<string, AnyNode>

export type CornerSnapMode = 'point' | 'x' | 'z'

export type SnapPoint = {
  id: AnyNodeId
  index: number
  name: string
  position: Vec3
  plan: boolean
  source: boolean
}

function locked(node: AnyNode) {
  return (node.metadata as { locked?: boolean } | undefined)?.locked === true
}

export function snapPoints(nodes: Nodes, levelId: string): SnapPoint[] {
  const cache = new Map()
  return Object.values(nodes).flatMap<SnapPoint>((node) => {
    if (node.visible === false || findLevelAncestorId(node.id, nodes) !== levelId) return []
    if (
      node.type !== 'wall' &&
      node.type !== 'slab' &&
      node.type !== 'item' &&
      node.type !== 'window' &&
      node.type !== 'door'
    )
      return []
    if (node.type === 'slab') {
      return node.polygon.map(([x, z], index) => ({
        id: node.id,
        index,
        name: node.name || 'Slab',
        position: [x, node.elevation, z],
        plan: true,
        source: !locked(node) && !node.autoFromWalls,
      }))
    }

    const frame = nodeLevelFrame(node.id, nodes, new Set(), { cache })
    const source = !locked(node) && (node.type === 'wall' || node.type === 'item')
    if (node.type === 'wall') {
      return [node.start, node.end].map(([x, z], index) => ({
        id: node.id,
        index,
        name: node.name || 'Wall',
        position: [x, frame.position[1], z] as Vec3,
        plan: true,
        source,
      }))
    }

    const opening = node.type === 'window' || node.type === 'door'
    const dimensions =
      node.type === 'item' ? getScaledDimensions(node) : [node.width, node.height, 0]
    const [width = 0, height = 0, depth = 0] = dimensions
    const wallSide = node.type === 'item' && node.asset.attachTo === 'wall-side'
    const wallMounted =
      opening || wallSide || (node.type === 'item' && node.asset.attachTo === 'wall')
    const ceiling = node.type === 'item' && node.asset.attachTo === 'ceiling'
    const bottom = opening ? -height / 2 : 0
    const front = wallSide ? depth : depth / 2
    const points: Vec3[] = wallMounted
      ? [
          [-width / 2, bottom, front],
          [width / 2, bottom, front],
          [width / 2, bottom + height, front],
          [-width / 2, bottom + height, front],
        ]
      : [
          [-width / 2, 0, -depth / 2],
          [width / 2, 0, -depth / 2],
          [width / 2, 0, depth / 2],
          [-width / 2, 0, depth / 2],
        ]
    const name =
      node.name ||
      (node.type === 'item' ? node.asset.name : node.type === 'window' ? 'Window' : 'Door')
    return points.map((point, index) => ({
      id: node.id,
      index,
      name,
      position: transformPoint(
        frame,
        ceiling && node.type === 'item' && !node.asset.recessed
          ? [point[0], height, point[2]]
          : point,
      ),
      plan: !wallMounted || index < 2,
      source,
    }))
  })
}

export function cornerSnapDestination(
  source: SnapPoint,
  target: SnapPoint,
  mode: CornerSnapMode,
): Vec3 {
  const [x, y, z] = target.position
  if (mode === 'x') return [x, source.position[1], source.position[2]]
  if (mode === 'z') return [source.position[0], source.position[1], z]
  return [x, y, z]
}

export function snapUpdates(
  nodes: Nodes,
  source: SnapPoint,
  target: SnapPoint,
  plan: boolean,
  mode: CornerSnapMode = 'point',
) {
  const node = nodes[source.id]
  if (!node || !source.source || locked(node) || source.id === target.id) return []
  const destination = cornerSnapDestination(source, target, mode)
  const delta = destination.map((value, i) => value - source.position[i]!) as Vec3

  if (node.type === 'slab' && !node.autoFromWalls) {
    if (Math.abs(delta[0]) + Math.abs(delta[2]) < 1e-8) return []
    const translate = (ring: [number, number][]): [number, number][] =>
      ring.map(([x, z]) => [x + delta[0], z + delta[2]])
    return [
      { id: node.id, data: { polygon: translate(node.polygon), holes: node.holes.map(translate) } },
    ]
  }

  if (node.type === 'wall') {
    if (Math.abs(delta[0]) + Math.abs(delta[2]) < 1e-8) return []
    const point: [number, number] = [destination[0], destination[2]]
    const start = source.index === 0 ? point : node.start
    const end = source.index === 1 ? point : node.end
    const connected = Object.values(nodes)
      .filter(
        (candidate): candidate is WallNode =>
          candidate.type === 'wall' &&
          candidate.id !== node.id &&
          candidate.parentId === node.parentId,
      )
      .map((wall) => ({ wall }))
    const updates = [
      { id: node.id, start, end },
      ...getLinkedWallUpdates(connected, node.start, node.end, start, end),
    ].filter((entry) => {
      const existing = nodes[entry.id] as WallNode
      return entry.start !== existing.start || entry.end !== existing.end
    })
    if (
      updates.some(
        (entry) =>
          locked(nodes[entry.id]!) ||
          Math.hypot(entry.end[0] - entry.start[0], entry.end[1] - entry.start[1]) < 0.01,
      )
    )
      return []
    return updates.map(({ id, start, end }) => ({ id, data: { start, end } }))
  }
  if (node.type !== 'item' || !node.parentId) return []

  const parent = nodeLevelFrame(node.parentId, nodes)
  const item = nodeLevelFrame(node.id, nodes)
  const hostedOnWall = node.asset.attachTo === 'wall' || node.asset.attachTo === 'wall-side'
  const normal = hostedOnWall ? item.axes[2] : item.axes[1]
  if (plan || !hostedOnWall) delta[1] = 0
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const normalDistance = dot(delta, normal)
  let offset = delta.map((value, i) => value - normalDistance * normal[i]!) as Vec3
  const axis = mode === 'x' ? 0 : 2
  if (mode !== 'point') {
    if (Math.abs(delta[axis]) < 1e-8 || Math.abs(offset[axis]) < 1e-8) return []
    const factor = delta[axis] / offset[axis]
    offset = offset.map((value) => value * factor) as Vec3
  }
  const position = node.position.map(
    (value, axis) => value + dot(offset, parent.axes[axis]!),
  ) as Vec3
  const host = nodes[node.parentId]
  if (hostedOnWall && host?.type === 'wall') {
    const halfWidth = getScaledDimensions(node)[0] / 2
    const length = getWallCurveLength(host)
    if (halfWidth * 2 > length) return []
    position[0] = Math.max(halfWidth, Math.min(length - halfWidth, position[0]))
    position[1] = Math.max(0, position[1])
  }
  if (mode !== 'point') {
    const applied = position.reduce(
      (sum, value, i) => sum + (value - node.position[i]!) * parent.axes[i]![axis],
      0,
    )
    if (Math.abs(applied - delta[axis]) > 1e-6) return []
  }
  return [{ id: node.id, data: { position } }]
}
