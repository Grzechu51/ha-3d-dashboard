import {
  AnimClip,
  AnimEvaluator,
  type AnimTrack,
  DefaultAnimBinder,
  type GraphNode,
} from 'playcanvas'
import { DEFAULT_COVER_MOTION, type EntityBinding } from '../entity-binding'
import type { HomeAssistantHassState } from '../hass-adapter'
import {
  ContactOpeningMotion,
  configuredOpeningKind,
  contactClipTime,
  drivewayGatePositionState,
  openingBindingDomain,
} from '../opening-contact'
import type { PreviewManifest } from './artifact'

export class PreviewOpeningContacts {
  private entries: {
    binding: EntityBinding
    contact?: EntityBinding
    clip: AnimClip
    evaluator: AnimEvaluator
    rest?: { clip: AnimClip; evaluator: AnimEvaluator }
    motion: ContactOpeningMotion
    restPose: number
    applied: number | null
    confirmed: boolean
  }[] = []

  constructor(
    root: GraphNode,
    manifest: PreviewManifest,
    bindings: readonly EntityBinding[],
    tracks: readonly AnimTrack[],
  ) {
    for (const object of manifest.objects) {
      const restPose = object.contactOpeningRestPose
      const baseKind = object.contactOpeningKind
      if (restPose === undefined || baseKind === undefined) continue
      const contact =
        baseKind === 'driveway-gate'
          ? bindings.find(
              (entry) =>
                entry.enabled && entry.domain === 'binary_sensor' && entry.nodeId === object.id,
            )
          : undefined
      const binding =
        bindings.find(
          (entry) =>
            entry.enabled &&
            entry.domain === openingBindingDomain(baseKind) &&
            entry.nodeId === object.id,
        ) ?? contact
      if (!binding) continue
      const kind = configuredOpeningKind(baseKind, binding.windowOpenMode)
      const owner = root.findByName(object.id)
      const track = tracks.find(
        (entry) => entry.name === `${object.id}: ${kind === 'tilting-casement' ? 'tilt' : 'open'}`,
      )
      if (!owner || !track) continue
      const clip = new AnimClip(track, 0, 0, false, false)
      const evaluator = new AnimEvaluator(new DefaultAnimBinder(owner))
      evaluator.addClip(clip)
      let rest: { clip: AnimClip; evaluator: AnimEvaluator } | undefined
      if (kind === 'tilting-casement') {
        const restTrack = tracks.find((entry) => entry.name === `${object.id}: open`)
        if (!restTrack) continue
        const restClip = new AnimClip(restTrack, 0, 0, false, false)
        const restEvaluator = new AnimEvaluator(new DefaultAnimBinder(owner))
        restEvaluator.addClip(restClip)
        rest = { clip: restClip, evaluator: restEvaluator }
      }
      this.entries.push({
        binding,
        contact,
        clip,
        evaluator,
        rest,
        motion: new ContactOpeningMotion(kind),
        restPose,
        applied: null,
        confirmed: false,
      })
    }
  }

  tick(states: Readonly<Record<string, HomeAssistantHassState>>, deltaSeconds: number) {
    for (const entry of this.entries) {
      const coverState = states[entry.binding.entityId]
      const contactState = entry.contact ? states[entry.contact.entityId] : undefined
      const state = entry.contact ? drivewayGatePositionState(coverState, contactState) : coverState
      const fraction = entry.motion.update(
        state,
        entry.restPose,
        deltaSeconds,
        entry.motion.kind === 'door' || entry.motion.kind === 'wicket-gate'
          ? entry.binding.doorOpenAngle
          : entry.binding.windowOpenAngle,
        entry.binding.domain === 'cover'
          ? (entry.binding.coverMotion?.durationMs ?? DEFAULT_COVER_MOTION.durationMs)
          : undefined,
      )
      const confirmed = entry.motion.hasConfirmedState
      if (fraction === entry.applied && confirmed === entry.confirmed) continue
      entry.applied = fraction
      entry.confirmed = confirmed
      const animation = !confirmed && entry.rest ? entry.rest : entry
      const time = contactClipTime(
        !confirmed && entry.rest ? 'window' : entry.motion.kind,
        fraction,
      )
      animation.clip.time = time * animation.clip.track.duration
      animation.evaluator.update(0)
    }
  }

  snapshot() {
    return this.entries.map(({ binding, applied }) => ({
      objectId: binding.nodeId,
      entityId: binding.entityId,
      visualOpen: applied,
    }))
  }
}
