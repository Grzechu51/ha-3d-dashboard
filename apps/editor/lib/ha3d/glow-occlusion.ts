import type { Mesh, Object3D, Raycaster } from 'three'

export function isHa3dGlowOccluded(ray: Raycaster, roots: Object3D[], housing: Object3D): boolean {
  for (const hit of ray.intersectObjects(roots, true)) {
    const mesh = hit.object as Mesh
    if (!mesh.isMesh || !mesh.castShadow) continue
    let object: Object3D | null = mesh
    let root: Object3D | undefined
    let blocked = false
    while (object) {
      if (object === housing) blocked = true
      if (roots.includes(object)) root = object
      object = object.parent
    }
    if (blocked || !root) continue
    object = root.parent
    while (object) {
      if (!object.visible) blocked = true
      object = object.parent
    }
    if (blocked) continue
    const material = Array.isArray(mesh.material)
      ? mesh.material[hit.face?.materialIndex ?? 0]
      : mesh.material
    if (!material?.visible) continue
    // Cutaway is a display film; the authored opaque wall still blocks light.
    if (
      !root.userData.wallHidden &&
      ((material.transparent && material.opacity < 1) ||
        ((material as { transmission?: number }).transmission ?? 0) > 0)
    )
      continue
    if (hit.distance > 0.001 && hit.distance < ray.far - 0.001) return true
  }
  return false
}
