import { Vector3 } from 'three'

export type Ha3dDashboardCameraPreset = 'fit' | 'iso' | 'top' | 'front' | 'right'
export type Ha3dDashboardCameraBounds = Readonly<{
  center: readonly [number, number, number]
  size: readonly [number, number, number]
}>
export type Ha3dCameraFrustum = Readonly<{
  aspect: number
  fov: number
  near: number
  projection: 'perspective' | 'orthographic'
}>
export type Ha3dDashboardCameraPose = Readonly<{
  position: readonly [number, number, number]
  target: readonly [number, number, number]
  viewWidth: number
}>

export function resolveHa3dDashboardCameraPose(
  bounds: Ha3dDashboardCameraBounds,
  preset: Ha3dDashboardCameraPreset,
  frustum: Ha3dCameraFrustum,
): Ha3dDashboardCameraPose | null {
  if (
    !bounds.center.every(Number.isFinite) ||
    !bounds.size.every((value) => Number.isFinite(value) && value >= 0) ||
    !bounds.size.some((value) => value > 0) ||
    !Number.isFinite(frustum.aspect) ||
    frustum.aspect <= 0 ||
    !Number.isFinite(frustum.fov) ||
    frustum.fov <= 0 ||
    frustum.fov >= 180 ||
    !Number.isFinite(frustum.near) ||
    (frustum.projection === 'perspective' && frustum.near <= 0)
  )
    return null

  const direction = new Vector3(
    ...(
      {
        fit: [0.74, 0.56, 0.74],
        iso: [0.62, 0.72, 0.62],
        top: [0, 1, 0.0001],
        front: [0, 0.12, 1],
        right: [1, 0.12, 0],
      } satisfies Record<Ha3dDashboardCameraPreset, [number, number, number]>
    )[preset],
  ).normalize()
  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), direction).normalize()
  const up = new Vector3().crossVectors(direction, right).normalize()
  const tanY = Math.tan((frustum.fov * Math.PI) / 360)
  const tanX = tanY * frustum.aspect
  const corner = new Vector3()
  let distance = 0
  let halfWidth = 0
  // Reserve 4% at each viewport edge; depth is accounted for per corner,
  // so long buildings and portrait viewports do not need a distance heuristic.
  const usable = 0.92
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) {
        corner.set((x * bounds.size[0]) / 2, (y * bounds.size[1]) / 2, (z * bounds.size[2]) / 2)
        const depth = corner.dot(direction)
        const horizontal = Math.abs(corner.dot(right))
        const vertical = Math.abs(corner.dot(up))
        halfWidth = Math.max(halfWidth, horizontal / usable, (vertical * frustum.aspect) / usable)
        distance = Math.max(
          distance,
          depth + Math.max(0.1, frustum.near * 2),
          depth + horizontal / (tanX * usable),
          depth + vertical / (tanY * usable),
        )
      }
  const viewWidth = frustum.projection === 'orthographic' ? 2 * halfWidth : 2 * distance * tanX
  const position = direction.multiplyScalar(distance).add(new Vector3(...bounds.center))
  if (![...position.toArray(), viewWidth].every(Number.isFinite)) return null
  return { position: [position.x, position.y, position.z], target: bounds.center, viewWidth }
}
