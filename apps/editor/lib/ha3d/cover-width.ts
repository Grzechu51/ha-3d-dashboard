import type { Object3D } from 'three'
import type { CoverAssetKind } from './cover-assets'

export function coverWidthPose(kind: CoverAssetKind, name: string, widthScale: number) {
  if (!Number.isFinite(widthScale) || widthScale <= 0) return null
  if (kind === 'curtain') {
    if (!/^CoverCurtainSpan(Left|Right)$/.test(name)) return null
    const margin = 0.04 * Math.min(1, (2.4 * widthScale) / 0.09)
    return {
      x: (name.endsWith('Left') ? -1 : 1) * (1.2 - margin / widthScale),
      scaleX: (2.4 * widthScale - 2 * margin) / (2.32 * widthScale),
    }
  }
  const exterior = kind === 'shutter' || kind === 'facade'
  // Below the combined profile width, shrink the profiles together so they cannot cross.
  const profileScale = Math.min(1, (1.2 * widthScale) / 0.11)
  if (exterior && /^CoverGuide(Left|Right)$/.test(name)) {
    return {
      x: (name.endsWith('Left') ? -1 : 1) * (0.6 - (0.025 * profileScale) / widthScale),
      scaleX: profileScale / widthScale,
    }
  }
  const fabric = kind === 'roller' && name === 'CoverFabric'
  if (!fabric && name !== 'CoverBottom' && !/^Cover(Slat|Shutter)_\d{2}$/.test(name)) return null
  const authoredWidth = fabric ? 1.14 : exterior ? 1.1 : 1.16
  const margin = 1.2 - authoredWidth
  return { x: 0, scaleX: (1.2 * widthScale - margin * profileScale) / (authoredWidth * widthScale) }
}

export class ThreeCoverWidth {
  private parts: { object: Object3D; x: number; scaleX: number }[] = []
  constructor(
    readonly root: Object3D,
    readonly kind: CoverAssetKind,
  ) {
    root.traverse((object) => {
      if (!coverWidthPose(kind, object.name, 1)) return
      let owner = object.parent
      while (owner && owner !== root) {
        if (owner.userData.pascalId) return
        owner = owner.parent
      }
      this.parts.push({ object, x: object.position.x, scaleX: object.scale.x })
    })
  }
  get ready() {
    const first = this.parts[0]
    return first !== undefined && this.root.getObjectById(first.object.id) === first.object
  }
  update(widthScale: number) {
    if (!Number.isFinite(widthScale) || widthScale <= 0) return
    for (const { object } of this.parts) {
      const pose = coverWidthPose(this.kind, object.name, widthScale)!
      object.position.x = pose.x
      object.scale.x = pose.scaleX
    }
  }
  dispose() {
    for (const { object, x, scaleX } of this.parts) {
      object.position.x = x
      object.scale.x = scaleX
    }
  }
}
