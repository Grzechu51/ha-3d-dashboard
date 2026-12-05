import type { Vec3Tuple } from './artifact'
import {
  distance,
  midpoint,
  responseWeight,
  type StaticOcclusion,
  type SurfaceTriangle,
} from './occlusion'

const SHADOW_SOFTNESS = 0.65
const axes = [0, 1, 2] as const

function shadowGrid(points: Vec3Tuple[], normal: Vec3Tuple) {
  const wall = Math.abs(normal[1]) <= 0.5
  const buckets = new Map<string, number>()
  const coordinates: [number, number][] = []
  const pointBuckets = points.map((p) => {
    const x = Math.floor((wall ? p[0] * normal[2] - p[2] * normal[0] : p[0]) / SHADOW_SOFTNESS)
    const y = Math.floor((wall ? p[1] : p[2]) / SHADOW_SOFTNESS)
    const key = `${x},${y}`
    const existing = buckets.get(key)
    if (existing !== undefined) return existing
    const index = coordinates.length
    coordinates.push([x, y])
    buckets.set(key, index)
    return index
  })
  const neighbors = coordinates.map(([x, y]) => {
    const adjacent: number[] = []
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const index = buckets.get(`${x + dx},${y + dy}`)
        if (index !== undefined) adjacent.push(index)
      }
    }
    return adjacent
  })
  return { pointBuckets, neighbors }
}

export function sampleSurface(
  triangles: SurfaceTriangle[],
  roomPolygon?: Vec3Tuple[],
  normal: Vec3Tuple = [0, 1, 0],
) {
  const points: Vec3Tuple[] = [],
    ids = new Map<string, number>(),
    cells: number[] = []
  const edges = new Map<string, { a: number; b: number; count: number }>()
  const offset = normal.map((axis) => axis * 0.008) as Vec3Tuple
  const point = (p: Vec3Tuple) => {
    const key = p.map((v) => Math.round(v * 100_000)).join(',')
    let id = ids.get(key)
    if (id === undefined) {
      id = points.length
      ids.set(key, id)
      points.push([p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]])
    }
    return id
  }
  for (const t of triangles) {
    const corners = [t.a, t.b, t.c].map(point)
    cells.push(
      ...corners,
      point(midpoint(t.a, t.b)),
      point(midpoint(t.b, t.c)),
      point(midpoint(t.c, t.a)),
      point(axes.map((i) => (t.a[i] + t.b[i] + t.c[i]) / 3) as Vec3Tuple),
    )
    for (let i = 0; i < 3; i++) {
      const a = corners[i]!,
        b = corners[(i + 1) % 3]!,
        key = a < b ? `${a}:${b}` : `${b}:${a}`
      const edge = edges.get(key)
      if (edge) edge.count++
      else edges.set(key, { a, b, count: 1 })
    }
  }
  const boundary = new Uint8Array(points.length)
  const lines = new Map<string, { a: number; b: number; count: number; lo: number; hi: number }[]>()
  for (const edge of edges.values()) {
    const a = points[edge.a]!,
      b = points[edge.b]!
    const length = Math.hypot(...axes.map((i) => b[i] - a[i]))
    if (length < 1e-6) continue
    const direction = axes.map((i) => (b[i] - a[i]) / length) as Vec3Tuple
    if (direction.find((v) => Math.abs(v) > 1e-6)! < 0) for (const i of axes) direction[i] *= -1
    const moment = [
      a[1] * direction[2] - a[2] * direction[1],
      a[2] * direction[0] - a[0] * direction[2],
      a[0] * direction[1] - a[1] * direction[0],
    ]
    const key = [...direction, ...moment].map((v) => Math.round(v * 10_000)).join(',')
    const from = axes.reduce<number>((sum, i) => sum + a[i] * direction[i], 0)
    const to = axes.reduce<number>((sum, i) => sum + b[i] * direction[i], 0)
    const list = lines.get(key) ?? []
    list.push({ ...edge, lo: Math.min(from, to), hi: Math.max(from, to) })
    lines.set(key, list)
  }
  for (const list of lines.values())
    for (const edge of list) {
      if (edge.count !== 1) continue
      // Coarse/fine neighbours share a line even when they do not share an entire edge.
      const covered = [0.25, 0.75].every((t) => {
        const at = edge.lo + t * (edge.hi - edge.lo)
        return list.some((other) => other !== edge && other.lo < at + 1e-6 && other.hi > at - 1e-6)
      })
      if (!covered) {
        boundary[edge.a] = boundary[edge.b] = 1
        const a = points[edge.a]!,
          b = points[edge.b]!
        const middle = ids.get(
          axes.map((i) => Math.round(((a[i] + b[i]) / 2 - offset[i]) * 100_000)).join(','),
        )
        if (middle !== undefined) boundary[middle] = 1
      }
    }
  const feather = new Float32Array(points.length).fill(1)
  if (roomPolygon)
    points.forEach((p, id) => {
      let distance = Infinity
      roomPolygon.forEach((a, i) => {
        const b = roomPolygon[(i + 1) % roomPolygon.length]!,
          dx = b[0] - a[0],
          dz = b[2] - a[2],
          length = dx * dx + dz * dz,
          t = length
            ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / length))
            : 0
        distance = Math.min(distance, Math.hypot(p[0] - a[0] - t * dx, p[2] - a[2] - t * dz))
      })
      // A fixed world-space fade hides conservative cell steps without softening the occlusion test.
      const t = Math.min(1, distance / 0.8),
        smooth = t * t * (3 - 2 * t)
      feather[id] = smooth * smooth
    })
  return {
    points,
    cells: new Uint32Array(cells),
    boundary,
    feather,
    normal,
    grid: shadowGrid(points, normal),
  }
}
export type ResponseSampling = ReturnType<typeof sampleSurface>

export type WindowPortal = { position: Vec3Tuple; normal: Vec3Tuple; area: number }
export function windowHasSky(
  portal: WindowPortal,
  occlusion: Pick<StaticOcclusion, 'blocked'>,
  extent: number,
) {
  const { position: p, normal: n } = portal
  const offset = (amount: number): Vec3Tuple => axes.map((i) => p[i] + n[i] * amount) as Vec3Tuple
  // A pane embedded in a solid wall is not an opening, even if its outward ray starts past the wall.
  if (occlusion.blocked(offset(-0.35), offset(0.35))) return false
  return [-1, 1].some((sign) => {
    const direction: Vec3Tuple = [n[0] * sign, Math.abs(n[1]) + 0.5, n[2] * sign],
      length = Math.hypot(...direction)
    const target = axes.map((i) => p[i] + (direction[i] * extent) / length) as Vec3Tuple
    return !occlusion.blocked(p, target)
  })
}

export function preparePatch(
  sampling: ResponseSampling,
  source: Vec3Tuple,
  range: number,
  occlusion: Pick<StaticOcclusion, 'blocked'>,
  intensity = 1,
  path?: Vec3Tuple[],
  boundaryMode: 'feather' | 'contact' = 'feather',
) {
  const { points, cells, grid } = sampling
  const weights = new Float64Array(points.length).fill(-1),
    visibility = new Uint8Array(points.length)
  const contact = boundaryMode === 'contact'
  const shadowed = contact ? new Uint8Array(points.length) : sampling.boundary.slice(),
    clear = new Uint8Array(cells.length / 7)
  let rays = 0,
    blockedCells = 0
  let anyClear = false
  const origins: Vec3Tuple[] = []
  const origin = (id: number) => {
    if (!path || path.length < 2) return source
    const cached = origins[id]
    if (cached) return cached
    const point = points[id]!
    let nearest = Infinity
    for (let edge = 1; edge < path.length; edge++) {
      const a = path[edge - 1]!,
        b = path[edge]!
      const delta = axes.map((i) => b[i] - a[i]) as Vec3Tuple
      const squared = delta.reduce((sum, v) => sum + v * v, 0)
      const t = squared
        ? Math.max(
            0,
            Math.min(
              1,
              axes.reduce<number>((sum, i) => sum + delta[i] * (point[i] - a[i]), 0) / squared,
            ),
          )
        : 0
      const candidate = axes.map((i) => a[i] + delta[i] * t) as Vec3Tuple
      const distance = axes.reduce<number>((sum, i) => sum + (candidate[i] - point[i]) ** 2, 0)
      if (distance < nearest) {
        nearest = distance
        origins[id] = candidate
      }
    }
    return origins[id] ?? source
  }
  const weight = (id: number) => {
    if (weights[id]! < 0)
      weights[id] =
        responseWeight(origin(id), points[id]!, range, sampling.normal) *
        (contact ? 1 : sampling.feather[id]!)
    return weights[id]!
  }
  for (let cell = 0; cell < clear.length; cell++) {
    const offset = cell * 7
    if (
      !(
        weight(cells[offset]!) > 0 ||
        weight(cells[offset + 1]!) > 0 ||
        weight(cells[offset + 2]!) > 0
      )
    )
      continue
    let blocked = false
    for (let probe = 0; probe < 7; probe++) {
      const id = cells[offset + probe]!
      if (!visibility[id]) {
        visibility[id] = occlusion.blocked(origin(id), points[id]!) ? 1 : 2
        rays++
      }
      if (visibility[id] === 1) {
        // A receiver edge can touch a wall. Only interior occlusion casts a soft shadow across the receiver.
        if (contact && sampling.boundary[id]) continue
        blocked = true
        break
      }
    }
    if (blocked) {
      blockedCells++
      for (let corner = 0; corner < 3; corner++) shadowed[cells[offset + corner]!] = 1
    } else {
      clear[cell] = 1
      anyClear = true
    }
  }
  const values = new Float32Array(clear.length * 3)
  if (!anyClear) return { values, rays, blockedCells }

  const shadowEdge: Vec3Tuple[][] = []
  for (let id = 0; id < points.length; id++) {
    if (!shadowed[id]) continue
    const index = grid.pointBuckets[id]!
    shadowEdge[index] ??= []
    shadowEdge[index].push(points[id]!)
  }
  const fade = new Float32Array(points.length).fill(-1)
  const edgeFade = (id: number) => {
    if (fade[id]! >= 0) return fade[id]!
    const p = points[id]!
    let nearestSquared = SHADOW_SOFTNESS ** 2
    let nearestPoint: Vec3Tuple | undefined
    for (const index of grid.neighbors[grid.pointBuckets[id]!]!) {
      const bucket = shadowEdge[index]
      if (!bucket) continue
      for (const q of bucket) {
        const x = p[0] - q[0],
          y = p[1] - q[1],
          z = p[2] - q[2]
        const squared = x * x + y * y + z * z
        if (squared < nearestSquared) {
          nearestSquared = squared
          nearestPoint = q
        }
      }
    }
    const t = nearestPoint ? Math.min(1, distance(p, nearestPoint) / SHADOW_SOFTNESS) : 1
    fade[id] = t * t * (3 - 2 * t)
    return fade[id]!
  }
  for (let cell = 0; cell < clear.length; cell++)
    if (clear[cell])
      for (let corner = 0; corner < 3; corner++) {
        const id = cells[cell * 7 + corner]!
        if (!shadowed[id] && visibility[id] !== 1)
          values[cell * 3 + corner] = weight(id) * intensity * edgeFade(id)
      }
  return { values, rays, blockedCells }
}
