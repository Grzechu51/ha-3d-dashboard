import {
  type AnyNode,
  detectSpacesForLevel,
  getWallCurveFrameAt,
  getWallCurveLength,
  type Space,
  type WallNode,
} from '@pascal-app/core'

export type ReadabilityRoom = Readonly<{
  polygon: Space['polygon']
  windows: readonly [number, number][]
}>

function nearSegment(point: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const lengthSq = dx * dx + dz * dz
  const t = lengthSq
    ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / lengthSq))
    : 0
  return Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dz) < 0.35
}

export function readabilityRooms(
  levelId: string,
  nodes: Readonly<Record<string, AnyNode>>,
): ReadabilityRoom[] {
  const level = nodes[levelId]
  if (level?.type !== 'level') return []
  const walls = level.children
    .map((id) => nodes[id])
    .filter((node): node is WallNode => node?.type === 'wall')
  const spaces = detectSpacesForLevel(levelId, walls).spaces.filter((space) => !space.isExterior)
  const windows = Object.values(nodes).flatMap((node) => {
    if (node.type !== 'window') return []
    const wall = nodes[node.wallId ?? node.parentId ?? '']
    if (wall?.type !== 'wall' || wall.parentId !== levelId) return []
    const length = getWallCurveLength(wall)
    if (length < 1e-6) return []
    const point = getWallCurveFrameAt(wall, node.position[0] / length).point
    return [{ wallId: wall.id, point: [point.x, point.y] as [number, number] }]
  })
  return spaces.map((space) => ({
    polygon: space.polygon,
    windows: windows
      .filter((window) =>
        space.boundaryFaces.some(
          (face) =>
            face.wallId === window.wallId &&
            face.points.some((a, index) => {
              const b = face.points[index + 1]
              return b && nearSegment(window.point, a, b)
            }),
        ),
      )
      .map((window) => window.point),
  }))
}

export const READABILITY = {
  dayBase: 0.07,
  dayWindow: 0.12,
  nightBase: 0.045,
  nightWindow: 0.015,
  exteriorDay: 0.12,
  exteriorNight: 0.04,
} as const
