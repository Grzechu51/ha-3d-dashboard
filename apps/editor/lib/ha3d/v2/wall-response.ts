import type { Vec3Tuple } from './artifact'
import { type SurfaceTriangle, surfaceNormal } from './occlusion'

export function wallResponsePlanes(walls: SurfaceTriangle[]) {
  const planes = new Map<string, { normal: Vec3Tuple; triangles: SurfaceTriangle[] }>()
  for (const triangle of walls) {
    const normal = surfaceNormal(triangle)
    if (!normal || Math.abs(normal[1]) > 0.15) continue
    const distance = ([0, 1, 2] as const).reduce<number>(
      (sum, axis) => sum + normal[axis] * triangle.a[axis],
      0,
    )
    const orientation = [...normal, distance].map((value) => Math.round(value * 1000)).join(':')
    const key = `${triangle.levelId ?? ''}:${triangle.surfaceId ?? ''}:${orientation}`
    const plane = planes.get(key)
    if (plane) plane.triangles.push(triangle)
    else planes.set(key, { normal, triangles: [triangle] })
  }
  return [...planes.values()]
}
