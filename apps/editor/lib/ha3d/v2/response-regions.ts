import * as pc from 'playcanvas'
import type { PreviewEmitter, PreviewManifest, Vec3Tuple } from './artifact'
import { midpoint, polygonContains, type SurfaceTriangle, subdivideFloor } from './occlusion'

export type ResponseRegion = {
  polygon: Vec3Tuple[]
  floorY: number
  area: number
  levelId?: string | null
  surfaceId?: string
}

const axes = [0, 1, 2] as const

export function responseRegions(manifest: PreviewManifest, floors: SurfaceTriangle[]) {
  const rooms: ResponseRegion[] = manifest.rooms.map((room) => {
    const matrix = new pc.Mat4().set(room.matrix)
    const polygon = room.polygon.map(
      (p) => matrix.transformPoint(new pc.Vec3(p[0], 0, p[1])).toArray() as Vec3Tuple,
    )
    let area = 0
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i]!,
        b = polygon[(i + 1) % polygon.length]!
      area += a[0] * b[2] - b[0] * a[2]
    }
    return { polygon, floorY: polygon[0]![1], area: Math.abs(area / 2), levelId: room.levelId }
  })
  const slabs = new Map<string, { levelId?: string | null; min: Vec3Tuple; max: Vec3Tuple }>()
  for (const floor of floors) {
    const id = floor.surfaceId ?? `${floor.levelId ?? ''}:${floor.a[1]}`
    let bounds = slabs.get(id)
    if (!bounds) {
      bounds = { levelId: floor.levelId, min: [...floor.a], max: [...floor.a] }
      slabs.set(id, bounds)
    }
    for (const p of [floor.a, floor.b, floor.c])
      for (const axis of axes) {
        bounds.min[axis] = Math.min(bounds.min[axis], p[axis])
        bounds.max[axis] = Math.max(bounds.max[axis], p[axis])
      }
  }
  for (const [surfaceId, { levelId, min, max }] of slabs) {
    rooms.push({
      polygon: [
        [min[0], min[1], min[2]],
        [max[0], min[1], min[2]],
        [max[0], min[1], max[2]],
        [min[0], min[1], max[2]],
      ],
      floorY: min[1],
      area: (max[0] - min[0]) * (max[2] - min[2]),
      levelId,
      surfaceId,
    })
  }
  return rooms
}

export function regionContains(room: ResponseRegion, point: Vec3Tuple, floor = false) {
  const height = point[1] - room.floorY
  return height >= -0.35 && height <= (floor ? 0.6 : 4.5) && polygonContains(point, room.polygon)
}

export function regionSupportsSource(room: ResponseRegion, source: PreviewEmitter) {
  if (source.levelId && room.levelId && source.levelId !== room.levelId) return false
  if (regionContains(room, source.position)) return true
  const { path } = source
  if (!path) return false
  if (path.some((p) => regionContains(room, p))) return true
  return path.slice(1).some((b, pathIndex) => {
    const a = path[pathIndex]!
    return room.polygon.some((c, index) => {
      const d = room.polygon[(index + 1) % room.polygon.length]!
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        ex = d[0] - c[0],
        ez = d[2] - c[2]
      const cross = dx * ez - dz * ex
      if (Math.abs(cross) < 1e-8) return false
      const t = ((c[0] - a[0]) * ez - (c[2] - a[2]) * ex) / cross
      const u = ((c[0] - a[0]) * dz - (c[2] - a[2]) * dx) / cross
      const height = a[1] + t * (b[1] - a[1]) - room.floorY
      return t >= 0 && t <= 1 && u >= 0 && u <= 1 && height >= -0.35 && height <= 4.5
    })
  })
}

function bounds(triangle: SurfaceTriangle) {
  const points = [triangle.a, triangle.b, triangle.c]
  return {
    min: axes.map((a) => Math.min(...points.map((p) => p[a]))) as Vec3Tuple,
    max: axes.map((a) => Math.max(...points.map((p) => p[a]))) as Vec3Tuple,
  }
}

export function partitionResponseFloors(
  floors: SurfaceTriangle[],
  rooms: ResponseRegion[],
  sources: PreviewEmitter[],
  windows: { position: Vec3Tuple }[],
  edgeMeters: number,
) {
  const grouped: SurfaceTriangle[][] = rooms.map(() => [])
  for (const floor of floors) {
    const floorId = floor.surfaceId ?? `${floor.levelId ?? ''}:${floor.a[1]}`
    const candidates = rooms
      .map((room, index) => ({ room, index }))
      .filter(
        ({ room }) =>
          (!room.levelId || !floor.levelId || room.levelId === floor.levelId) &&
          Math.abs(room.floorY - floor.a[1]) <= 0.6 &&
          (!room.surfaceId || room.surfaceId === floorId),
      )
      .sort(
        (a, b) =>
          Number(!!a.room.surfaceId) - Number(!!b.room.surfaceId) || a.room.area - b.room.area,
      )
    if (!candidates.length) continue
    const nearby = sources
      .filter(
        (source) =>
          (!floor.levelId || !source.levelId || floor.levelId === source.levelId) &&
          Math.max(...(source.path ?? [source.position]).map((p) => p[1])) > floor.a[1] &&
          Math.min(...(source.path ?? [source.position]).map((p) => p[1])) - floor.a[1] <= 4.5,
      )
      .map((source) => ({
        min: axes.map((axis) =>
          Math.min(...(source.path ?? [source.position]).map((p) => p[axis])),
        ) as Vec3Tuple,
        max: axes.map((axis) =>
          Math.max(...(source.path ?? [source.position]).map((p) => p[axis])),
        ) as Vec3Tuple,
        range: Math.min(4, source.rangeMeters),
      }))
    nearby.push(
      ...windows.map((window) => ({ min: window.position, max: window.position, range: 4 })),
    )
    const boxes = candidates
      .filter(({ room }) => !room.surfaceId)
      .map(({ room }) => ({
        min: [
          Math.min(...room.polygon.map((p) => p[0])),
          Math.min(...room.polygon.map((p) => p[2])),
        ] as const,
        max: [
          Math.max(...room.polygon.map((p) => p[0])),
          Math.max(...room.polygon.map((p) => p[2])),
        ] as const,
      }))
    const intersects = (triangle: SurfaceTriangle) => {
      const { min, max } = bounds(triangle)
      return (
        boxes.some(
          (box) =>
            min[0] <= box.max[0] &&
            max[0] >= box.min[0] &&
            min[2] <= box.max[1] &&
            max[2] >= box.min[1],
        ) ||
        nearby.some(
          ({ min: lightMin, max: lightMax, range }) =>
            axes.reduce<number>(
              (sum, axis) =>
                sum + Math.max(min[axis] - lightMax[axis], 0, lightMin[axis] - max[axis]) ** 2,
              0,
            ) <
            range ** 2,
        )
      )
    }
    for (const t of subdivideFloor(floor, edgeMeters, intersects)) {
      const points = [
        t.a,
        t.b,
        t.c,
        midpoint(t.a, t.b),
        midpoint(t.b, t.c),
        midpoint(t.c, t.a),
        axes.map((axis) => (t.a[axis] + t.b[axis] + t.c[axis]) / 3) as Vec3Tuple,
      ]
      const target = candidates.find(({ room }) =>
        points.every((p) => regionContains(room, p, true)),
      )
      if (target) grouped[target.index]!.push(t)
    }
  }
  return grouped
}
