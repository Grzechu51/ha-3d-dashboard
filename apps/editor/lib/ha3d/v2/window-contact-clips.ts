import type { AnyNode } from '@pascal-app/core'
import { poseWindowMovingParts } from '@pascal-app/viewer'
import { AnimationClip, type Object3D, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import { contactOpeningRestPose } from '../opening-contact'

export function appendWindowTiltClips(
  prepared: { scene: Object3D; animations: AnimationClip[] },
  nodes: Record<string, AnyNode>,
) {
  for (const node of Object.values(nodes)) {
    if (
      node.type !== 'window' ||
      node.windowType !== 'casement' ||
      node.casementStyle === 'french' ||
      contactOpeningRestPose(node) === undefined
    )
      continue
    const owner = prepared.scene.getObjectByName(node.id)
    if (!owner || !poseWindowMovingParts(node, owner, 0)) continue
    const parts: Object3D[] = []
    owner.traverse((part) => parts.push(part))
    const base = parts.map((part) => ({
      position: part.position.clone(),
      quaternion: part.quaternion.clone(),
    }))
    const times = Array.from({ length: 33 }, (_, index) => index / 32)
    const positions = parts.map(() => [] as number[])
    const rotations = parts.map(() => [] as number[])
    for (const time of times) {
      poseWindowMovingParts(node, owner, time, 'tilt')
      parts.forEach((part, index) => {
        positions[index]!.push(...part.position.toArray())
        rotations[index]!.push(...part.quaternion.toArray())
      })
    }
    const tracks = parts.flatMap((part, index) => {
      if (
        part.position.distanceToSquared(base[index]!.position) < 1e-10 &&
        part.quaternion.angleTo(base[index]!.quaternion) < 1e-5
      )
        return []
      return [
        new VectorKeyframeTrack(`${part.uuid}.position`, times, positions[index]!),
        new QuaternionKeyframeTrack(`${part.uuid}.quaternion`, times, rotations[index]!),
      ]
    })
    poseWindowMovingParts(node, owner, 0)
    if (!tracks.length) continue
    const clip = new AnimationClip(`${node.id}: tilt`, 1, tracks)
    clip.userData = { loop: false }
    prepared.animations.push(clip)
    owner.userData.clips = [...(owner.userData.clips ?? []), clip.name]
  }
}
