import type { Object3D } from 'three'
import type { CoverAssetKind } from './cover-assets'
import { CoverAnimation, coverPartPose } from './cover-motion'
import type { HomeAssistantEntityState } from './home-assistant-adapter'

export class ThreeCoverMotion {
  readonly animation = new CoverAnimation()
  private parts: {
    object: Object3D
    position: Object3D['position']
    scale: Object3D['scale']
    rotation: Object3D['rotation']
  }[] = []

  constructor(
    readonly root: Object3D,
    private kind: CoverAssetKind,
  ) {
    root.traverse((object) => {
      if (!coverPartPose(kind, object.name, 0, null)) return
      this.parts.push({
        object,
        position: object.position.clone(),
        scale: object.scale.clone(),
        rotation: object.rotation.clone(),
      })
      object.userData.ha3dCoverPart = true
    })
  }

  get ready() {
    return this.parts.length > 0
  }

  update(entity: HomeAssistantEntityState | undefined, delta: number, durationMs: number) {
    this.animation.step(entity, delta, durationMs)
    for (const { object } of this.parts) {
      const pose = coverPartPose(this.kind, object.name, this.animation.open, this.animation.tilt)!
      object.position.y = pose.y
      object.scale.y = pose.scaleY
      if (pose.scaleX !== undefined) object.scale.x = pose.scaleX
      object.rotation.x = (pose.angleX * Math.PI) / 180
    }
  }

  dispose() {
    for (const { object, position, scale, rotation } of this.parts) {
      object.position.y = position.y
      object.scale.y = scale.y
      if (this.kind === 'curtain') object.scale.x = scale.x
      object.rotation.copy(rotation)
      delete object.userData.ha3dCoverPart
    }
  }
}
