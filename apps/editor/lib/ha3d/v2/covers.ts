import type * as pc from 'playcanvas'
import { CoverAnimation, coverPartPose } from '../cover-motion'
import { resolveHomeAssistantCoverState } from '../cover-state'
import { DEFAULT_COVER_MOTION, type EntityBinding } from '../entity-binding'
import type { HomeAssistantHassState } from '../hass-adapter'
import type { PreviewManifest } from './artifact'

export class PreviewCovers {
  private states: Readonly<Record<string, HomeAssistantHassState>> = {}
  private entries: {
    binding: EntityBinding
    animation: CoverAnimation
    kind: NonNullable<PreviewManifest['objects'][number]['cover']>
    parts: pc.GraphNode[]
  }[] = []

  constructor(root: pc.Entity, manifest: PreviewManifest, bindings: readonly EntityBinding[]) {
    for (const object of manifest.objects) {
      if (!object.cover) continue
      const binding = bindings.find(
        (entry) => entry.enabled && entry.domain === 'cover' && entry.nodeId === object.id,
      )
      const owner = root.findByName(object.id)
      if (!binding || !owner) continue
      const kind = object.cover
      const parts = owner.find(
        (part) => !!coverPartPose(kind, part.name, 0, null),
      ) as pc.GraphNode[]
      this.entries.push({ binding, kind, parts, animation: new CoverAnimation() })
    }
  }

  updateStates(states: Readonly<Record<string, HomeAssistantHassState>>) {
    this.states = states
  }

  snapshot() {
    return this.entries.map(({ binding, kind, parts, animation }) => {
      const state = this.states[binding.entityId]
      return {
        objectId: binding.nodeId,
        kind,
        parts: parts.length,
        ...resolveHomeAssistantCoverState(
          state ? { entityId: binding.entityId, ...state } : undefined,
        ),
        visualOpen: animation.open,
        visualTilt: animation.tilt,
      }
    })
  }

  tick(delta: number) {
    for (const { binding, kind, parts, animation } of this.entries) {
      const state = this.states[binding.entityId]
      animation.step(
        state
          ? { entityId: binding.entityId, state: state.state, attributes: state.attributes }
          : undefined,
        delta,
        binding.coverMotion?.durationMs ?? DEFAULT_COVER_MOTION.durationMs,
      )
      for (const part of parts) {
        const pose = coverPartPose(kind, part.name, animation.open, animation.tilt)!
        const position = part.getLocalPosition()
        part.setLocalPosition(position.x, pose.y, position.z)
        const scale = part.getLocalScale()
        part.setLocalScale(pose.scaleX ?? scale.x, pose.scaleY, scale.z)
        part.setLocalEulerAngles(pose.angleX, 0, 0)
      }
    }
  }
}
