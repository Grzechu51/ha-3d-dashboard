import { expect, test } from 'bun:test'
import { WindowNode } from '@pascal-app/core'
import { poseWindowMovingParts } from '@pascal-app/viewer'
import { AnimCurve, AnimData, AnimTrack, GraphNode, INTERPOLATION_LINEAR } from 'playcanvas'
import { type AnimationClip, Group, Vector3 } from 'three'
import { createEntityBinding } from '../entity-binding'
import { configuredOpeningKind, windowContactMaxAngle } from '../opening-contact'
import type { PreviewManifest } from './artifact'
import { PreviewOpeningContacts } from './opening-contacts'
import { appendWindowTiltClips } from './window-contact-clips'

test.each([
  'left',
  'right',
] as const)('tilt keeps the bottom edge fixed with %s side hinges and exports the same pose', (hingesSide) => {
  const node = WindowNode.parse({
    id: 'window_test',
    windowType: 'casement',
    hingesSide,
    width: 1.6,
    height: 1.4,
  })
  const root = new Group()
  root.name = 'root'
  const owner = new Group()
  owner.name = node.id
  const sash = new Group()
  sash.name = 'casement-window-sash'
  const halfHeight = (node.height - 2 * node.frameThickness) / 2
  sash.position.set(
    ((hingesSide === 'left' ? -1 : 1) * (node.width - 2 * node.frameThickness)) / 2,
    0,
    node.frameDepth * 0.06,
  )
  root.add(owner)
  owner.add(sash)
  for (const fraction of [0, 0.2, 0.5, 1]) {
    poseWindowMovingParts(node, owner, fraction, 'tilt')
    owner.updateMatrixWorld(true)
    const edge = sash.localToWorld(new Vector3(0, -halfHeight, 0))
    expect(edge.y).toBeCloseTo(-halfHeight, 6)
    expect(edge.z).toBeCloseTo(node.frameDepth * 0.06, 6)
  }
  poseWindowMovingParts(node, owner, 0.5)
  expect(sash.rotation.x).toBe(0)
  expect(sash.position.y).toBe(0)
  expect(sash.position.z).toBe(node.frameDepth * 0.06)
  expect(Math.abs(sash.rotation.y)).toBeCloseTo(Math.PI / 4, 6)

  const prepared = { scene: root, animations: [] as AnimationClip[] }
  appendWindowTiltClips(prepared, { [node.id]: node })
  const clip = prepared.animations[0]!
  expect(clip.name).toBe(`${node.id}: tilt`)
  const pcRoot = new GraphNode('root')
  const pcOwner = new GraphNode(node.id)
  const pcSash = new GraphNode(sash.name)
  pcSash.setLocalPosition(sash.position.x, 0, sash.position.z)
  pcRoot.addChild(pcOwner)
  pcOwner.addChild(pcSash)
  const tiltTrack = new AnimTrack(
    clip.name,
    1,
    clip.tracks.map((track) => new AnimData(1, Array.from(track.times))),
    clip.tracks.map((track) => new AnimData(track.getValueSize(), Array.from(track.values))),
    clip.tracks.map(
      (track, index) =>
        new AnimCurve(
          [
            {
              entityPath: ['root', node.id, sash.name],
              component: 'graph',
              propertyPath: [track.name.endsWith('.position') ? 'localPosition' : 'localRotation'],
            },
          ],
          index,
          index,
          INTERPOLATION_LINEAR,
        ),
    ),
  )
  const sign = hingesSide === 'left' ? -1 : 1
  const restTrack = new AnimTrack(
    `${node.id}: open`,
    1,
    [new AnimData(1, [0, 1])],
    [new AnimData(4, [0, 0, 0, 1, 0, sign * Math.sin(Math.PI / 4), 0, Math.cos(Math.PI / 4)])],
    [
      new AnimCurve(
        [
          {
            entityPath: ['root', node.id, sash.name],
            component: 'graph',
            propertyPath: ['localRotation'],
          },
        ],
        0,
        0,
        INTERPOLATION_LINEAR,
      ),
    ],
  )
  const binding = createEntityBinding({
    nodeId: node.id,
    entityId: 'binary_sensor.test',
    windowOpenMode: 'tilt',
    windowOpenAngle: 20,
  })
  const contacts = new PreviewOpeningContacts(
    pcRoot,
    {
      objects: [
        { id: node.id, type: 'window', contactOpeningRestPose: 0.25, contactOpeningKind: 'window' },
      ],
    } as PreviewManifest,
    [binding],
    [restTrack, tiltTrack],
  )
  const tick = (state: string) =>
    contacts.tick(
      {
        'binary_sensor.test': {
          entity_id: 'binary_sensor.test',
          state,
          attributes: { device_class: 'window' },
        },
      },
      1,
    )
  tick('unavailable')
  expect(pcSash.getLocalRotation().y).toBeCloseTo(sign * Math.sin(Math.PI / 16), 5)
  tick('on')
  poseWindowMovingParts(node, owner, 1 / 3, 'tilt')
  expect(pcSash.getLocalPosition().y).toBeCloseTo(sash.position.y, 3)
  expect(pcSash.getLocalPosition().z).toBeCloseTo(sash.position.z, 3)
  expect(pcSash.getLocalRotation().x).toBeCloseTo(sash.quaternion.x, 5)
  expect(pcSash.getLocalRotation().y).toBe(0)
  tick('unavailable')
  expect(contacts.snapshot()[0]?.visualOpen).toBe(1 / 3)
  tick('off')
  expect(pcSash.getLocalPosition().y).toBe(0)
  expect(pcSash.getLocalRotation().x).toBe(0)
})

test('only a casement can opt into tilt and its angle is bounded independently', () => {
  expect(configuredOpeningKind('window', 'tilt')).toBe('tilting-casement')
  expect(configuredOpeningKind('tilting-window', 'turn')).toBe('tilting-window')
  expect(configuredOpeningKind('door', 'tilt')).toBe('door')
  expect(windowContactMaxAngle('casement', 'tilt')).toBe(60)
  expect(windowContactMaxAngle('casement', 'turn')).toBe(90)
})
