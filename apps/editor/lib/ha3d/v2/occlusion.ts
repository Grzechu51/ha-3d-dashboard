import type { Vec3Tuple } from './artifact'

export type SurfaceTriangle = {
  a: Vec3Tuple
  b: Vec3Tuple
  c: Vec3Tuple
  kind: string
  levelId?: string | null
  surfaceId?: string
}
type Branch = { min: Vec3Tuple; max: Vec3Tuple; left?: Branch; right?: Branch; ids?: number[] }
const axes = [0, 1, 2] as const
export const midpoint = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple =>
  axes.map((i) => (a[i] + b[i]) / 2) as Vec3Tuple
export const distance = (a: Vec3Tuple, b: Vec3Tuple) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export function surfaceNormal({ a, b, c }: SurfaceTriangle): Vec3Tuple | null {
  const u = axes.map((axis) => b[axis] - a[axis]) as Vec3Tuple
  const v = axes.map((axis) => c[axis] - a[axis]) as Vec3Tuple
  const x = u[1] * v[2] - u[2] * v[1]
  const y = u[2] * v[0] - u[0] * v[2]
  const z = u[0] * v[1] - u[1] * v[0]
  const length = Math.hypot(x, y, z)
  return length > 0.000001 ? [x / length, y / length, z / length] : null
}

export function polygonContains(p: Vec3Tuple, polygon: Vec3Tuple[]) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!,
      b = polygon[j]!
    const cross = (p[0] - a[0]) * (b[2] - a[2]) - (p[2] - a[2]) * (b[0] - a[0])
    if (
      Math.abs(cross) < 1e-6 &&
      p[0] >= Math.min(a[0], b[0]) - 1e-6 &&
      p[0] <= Math.max(a[0], b[0]) + 1e-6 &&
      p[2] >= Math.min(a[2], b[2]) - 1e-6 &&
      p[2] <= Math.max(a[2], b[2]) + 1e-6
    )
      return true
    if (
      a[2] > p[2] !== b[2] > p[2] &&
      p[0] < ((b[0] - a[0]) * (p[2] - a[2])) / (b[2] - a[2]) + a[0]
    )
      inside = !inside
  }
  return inside
}

export function subdivideFloor(
  triangle: SurfaceTriangle,
  edgeMeters: number,
  intersects?: (triangle: SurfaceTriangle) => boolean,
): SurfaceTriangle[] {
  const pending = [triangle],
    result: SurfaceTriangle[] = []
  while (pending.length) {
    const t = pending.pop()!
    if (intersects && !intersects(t)) continue
    const lengths = [distance(t.a, t.b), distance(t.b, t.c), distance(t.c, t.a)]
    const edge = lengths.indexOf(Math.max(...lengths))
    if (lengths[edge]! <= edgeMeters) {
      result.push(t)
      continue
    }
    const points = [t.a, t.b, t.c] as const,
      a = points[edge]!,
      b = points[(edge + 1) % 3]!,
      c = points[(edge + 2) % 3]!
    const m = midpoint(a, b)
    pending.push({ ...t, a, b: m, c }, { ...t, a: m, b, c })
  }
  return result
}

export class StaticOcclusion {
  private root: Branch | undefined
  private data: Float64Array
  private traversal: Branch[] = []
  constructor(readonly triangles: SurfaceTriangle[]) {
    this.data = new Float64Array(triangles.length * 9)
    triangles.forEach((t, i) => {
      this.data.set(
        [...t.a, ...axes.map((a) => t.b[a] - t.a[a]), ...axes.map((a) => t.c[a] - t.a[a])],
        i * 9,
      )
    })
    const build = (ids: number[]): Branch => {
      const min: Vec3Tuple = [Infinity, Infinity, Infinity],
        max: Vec3Tuple = [-Infinity, -Infinity, -Infinity]
      for (const id of ids) {
        const { a, b, c } = triangles[id]!
        for (const p of [a, b, c])
          for (const i of axes) {
            min[i] = Math.min(min[i], p[i])
            max[i] = Math.max(max[i], p[i])
          }
      }
      if (ids.length <= 12) return { min, max, ids }
      const spans = axes.map((i) => max[i] - min[i])
      const axis = axes[spans.indexOf(Math.max(...spans))]!
      const center = (id: number) => {
        const { a, b, c } = triangles[id]!
        return a[axis] + b[axis] + c[axis]
      }
      ids.sort((a, b) => center(a) - center(b))
      const middle = Math.floor(ids.length / 2)
      return { min, max, left: build(ids.slice(0, middle)), right: build(ids.slice(middle)) }
    }
    if (triangles.length) this.root = build(triangles.map((_, i) => i))
  }
  pack(): number[] {
    const texels: number[] = []
    const write = (node: Branch) => {
      const start = texels.length
      texels.push(...node.min, 0, ...node.max, node.ids?.length ?? 0)
      if (node.ids) {
        for (const id of node.ids) {
          const offset = id * 9
          for (let i = offset; i < offset + 9; i += 3)
            texels.push(this.data[i]!, this.data[i + 1]!, this.data[i + 2]!, 0)
        }
      } else {
        write(node.left!)
        write(node.right!)
      }
      // The escape address lets the fragment shader skip the whole subtree without a stack.
      texels[start + 3] = texels.length / 4
    }
    if (this.root) write(this.root)
    return texels
  }
  blocked(start: Vec3Tuple, end: Vec3Tuple, ignoreCutaway = false) {
    if (!this.root) return false
    const delta: Vec3Tuple = [end[0] - start[0], end[1] - start[1], end[2] - start[2]]
    const length = Math.hypot(delta[0], delta[1], delta[2])
    if (length < 0.02) return false
    const first = 0.005 / length,
      last = 1 - 0.005 / length
    const boxes = this.traversal
    boxes.length = 0
    boxes.push(this.root)
    while (boxes.length) {
      const box = boxes.pop()!
      let lo = first,
        hi = last
      for (const axis of axes) {
        if (Math.abs(delta[axis]) < 1e-10) {
          if (start[axis] < box.min[axis] || start[axis] > box.max[axis]) hi = -1
        } else {
          const a = (box.min[axis] - start[axis]) / delta[axis],
            b = (box.max[axis] - start[axis]) / delta[axis]
          lo = Math.max(lo, Math.min(a, b))
          hi = Math.min(hi, Math.max(a, b))
        }
        if (lo > hi) break
      }
      if (lo > hi) continue
      if (!box.ids) {
        boxes.push(box.left!, box.right!)
        continue
      }
      for (const id of box.ids) {
        const t = this.triangles[id]!
        if (ignoreCutaway && (t.kind === 'ceiling' || t.kind === 'roof')) continue
        const d = this.data,
          offset = id * 9
        const e1x = d[offset + 3]!,
          e1y = d[offset + 4]!,
          e1z = d[offset + 5]!
        const e2x = d[offset + 6]!,
          e2y = d[offset + 7]!,
          e2z = d[offset + 8]!
        const hx = delta[1] * e2z - delta[2] * e2y
        const hy = delta[2] * e2x - delta[0] * e2z
        const hz = delta[0] * e2y - delta[1] * e2x
        const det = e1x * hx + e1y * hy + e1z * hz
        if (Math.abs(det) < 1e-9) continue
        const sx = start[0] - d[offset]!,
          sy = start[1] - d[offset + 1]!,
          sz = start[2] - d[offset + 2]!,
          inverse = 1 / det
        const u = inverse * (sx * hx + sy * hy + sz * hz)
        if (u < -1e-7 || u > 1 + 1e-7) continue
        const qx = sy * e1z - sz * e1y,
          qy = sz * e1x - sx * e1z,
          qz = sx * e1y - sy * e1x
        const v = inverse * (delta[0] * qx + delta[1] * qy + delta[2] * qz)
        if (v < -1e-7 || u + v > 1 + 1e-7) continue
        const hit = inverse * (e2x * qx + e2y * qy + e2z * qz)
        if (hit >= first && hit <= last) return true
      }
    }
    return false
  }
}

export function responseWeight(
  source: Vec3Tuple,
  target: Vec3Tuple,
  range: number,
  normal: Vec3Tuple = [0, 1, 0],
) {
  const separation = distance(source, target),
    reach = Math.min(4, range)
  if (separation >= reach || separation === 0) return 0
  const incidence =
    (source[0] - target[0]) * normal[0] +
    (source[1] - target[1]) * normal[1] +
    (source[2] - target[2]) * normal[2]
  if (incidence <= 0) return 0
  const falloff = Math.max(0, 1 - (separation / reach) ** 2) ** 2
  return (falloff * Math.min(1, incidence / separation) * 6) / (1 + separation ** 2)
}

export function boundedResponse(energy: number, night: boolean) {
  return (night ? 0.5 : 0.32) * -Math.expm1(-Math.max(0, energy))
}
