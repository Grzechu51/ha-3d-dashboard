import { deriveSlotId, isSlotMaterialName } from '@pascal-app/core'
import type { Material, Mesh, Object3D } from 'three'

export function itemHasAuthoredSlots(root: Object3D) {
  let found = false
  root.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh || mesh.name === 'cutout') return
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    if (materials.some((material) => isSlotMaterialName(material.name))) found = true
  })
  return found
}

export function itemMaterialSlot(material: Material, body = false): string | null {
  if (isSlotMaterialName(material.name)) return deriveSlotId(material.name)
  // Unannotated models expose their opaque body without making glass part of the paint target.
  if (material.name.toLowerCase() === 'glass' || (material.transparent && material.opacity < 0.5))
    return null
  return body ? 'body' : null
}
