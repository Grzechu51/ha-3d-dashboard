import type { AnyNode } from '@pascal-app/core'
import { AnimationClip, type Object3D, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import { isDrivewayGate, isWicketGate, poseDrivewayGate, poseWicketGate } from '../gate-asset'

export function appendGateContactClips(
  prepared: { scene: Object3D; animations: AnimationClip[] },
  nodes: Record<string, AnyNode>,
) {
  for (const node of Object.values(nodes)) {
    const slide = isDrivewayGate(node)
    if (!slide && !isWicketGate(node)) continue
    const owner = prepared.scene.getObjectByName(node.id)
    const pose = slide ? poseDrivewayGate : poseWicketGate
    const leaf = pose(owner, 0)
    if (!owner || !leaf) continue
    const closed = slide ? leaf.position.toArray() : leaf.quaternion.toArray()
    pose(owner, 1)
    const track = slide
      ? new VectorKeyframeTrack(
          `${leaf.uuid}.position`,
          [0, 1],
          [...closed, ...leaf.position.toArray()],
        )
      : new QuaternionKeyframeTrack(
          `${leaf.uuid}.quaternion`,
          [0, 1],
          [...closed, ...leaf.quaternion.toArray()],
        )
    pose(owner, 0)
    const clip = new AnimationClip(`${node.id}: open`, 1, [track])
    clip.userData = { loop: false }
    prepared.animations.push(clip)
    owner.userData.clips = [...(owner.userData.clips ?? []), clip.name]
  }
}
