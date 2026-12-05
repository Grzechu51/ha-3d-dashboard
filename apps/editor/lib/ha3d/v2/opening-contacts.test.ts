import { expect, test } from 'bun:test'
import { AnimCurve, AnimData, AnimTrack, GraphNode, INTERPOLATION_LINEAR } from 'playcanvas'
import { createEntityBinding } from '../entity-binding'
import {
  ContactOpeningMotion,
  configuredOpeningKind,
  contactClipTime,
  contactOpeningKind,
  contactOpeningRestPose,
  contactOpeningTarget,
  contactWindowRestPose,
} from '../opening-contact'
import type { PreviewManifest } from './artifact'
import { PreviewOpeningContacts } from './opening-contacts'

test('garage cover follows confirmed positions and preserves its last pose on lost or moving-only state', () => {
  for (const doorType of ['garage-sectional', 'garage-tiltup']) {
    expect(contactOpeningRestPose({ type: 'door', doorType, operationState: 0.35 })).toBe(0.35)
    expect(
      contactOpeningRestPose({ type: 'door', doorType, openingKind: 'opening' }),
    ).toBeUndefined()
  }
  const motion = new ContactOpeningMotion('garage-door')
  const entity = (state: string, current_position?: number) => ({
    state,
    attributes: { current_position },
  })
  expect(motion.update(entity('unavailable', 90), 0.35, 1)).toBe(0.35)
  expect(motion.update(entity('open', 50), 0.35, 1)).toBe(0.5)
  for (const state of ['unknown', 'unavailable', 'opening', 'closing']) {
    expect(motion.update(entity(state), 0.35, 1)).toBe(0.5)
  }
  expect(motion.update(entity('opening', 75), 0.35, 1)).toBe(0.75)
  expect(motion.update(entity('closed'), 0.35, 1)).toBe(0)
  expect(motion.update(entity('open'), 0.35, 1)).toBe(1)
  expect(contactClipTime('garage-door', 0.5)).toBe(0.5)
})

test('French casements accept a window contact and ignore tilt saved for a single sash', () => {
  const node = { type: 'window', windowType: 'casement', operationState: 0.25 }
  const french = { ...node, casementStyle: 'french' }
  expect(contactWindowRestPose(node)).toBe(0.25)
  expect(contactWindowRestPose(french)).toBe(0.25)
  const kind = configuredOpeningKind(contactOpeningKind(french), 'tilt')
  expect(kind).toBe('french-window')
  expect(
    contactOpeningTarget(kind, { state: 'on', attributes: { device_class: 'window' } }, 72),
  ).toBe(0.8)
  expect(contactWindowRestPose({ ...node, openingKind: 'opening' })).toBeUndefined()
  expect(contactWindowRestPose({ ...node, windowType: 'fixed' })).toBeUndefined()
  expect(
    contactOpeningTarget('window', { state: 'on', attributes: { device_class: 'opening' } }),
  ).toBe(1)
  expect(
    contactOpeningTarget('window', { state: 'on', attributes: { device_class: 'motion' } }),
  ).toBeNull()
  expect(
    contactOpeningTarget('window', { state: 'unknown', attributes: { device_class: 'window' } }),
  ).toBeNull()
})

test('swing doors support both single and paired leaves driven by a door contact', () => {
  const node = { type: 'door', doorType: 'hinged', swingAngle: Math.PI / 8 }
  expect(contactOpeningRestPose(node)).toBe(0.25)
  expect(contactOpeningRestPose({ ...node, doorType: 'folding' })).toBeUndefined()
  for (const doorType of ['pocket', 'barn']) {
    expect(contactOpeningRestPose({ ...node, doorType, operationState: 0.6 })).toBe(0.6)
  }
  expect(contactOpeningRestPose({ ...node, doorType: 'sliding', operationState: 0.6 })).toBe(0.6)
  for (const doorType of ['double', 'french']) {
    expect(contactOpeningRestPose({ ...node, doorType })).toBe(0.25)
  }
  expect(contactOpeningRestPose({ ...node, openingKind: 'opening' })).toBeUndefined()
  expect(
    contactOpeningTarget('door', { state: 'on', attributes: { device_class: 'window' } }),
  ).toBeNull()
})

test.each([
  'door',
  'window',
  'french-window',
  'tilting-window',
] as const)('the exported %s clip follows its contact and holds on unavailable', (kind) => {
  const root = new GraphNode('root')
  const window = new GraphNode('window_a')
  const sash = new GraphNode('sash')
  window.addChild(sash)
  const pairedSash = new GraphNode('paired-sash')
  window.addChild(pairedSash)
  root.addChild(window)
  const halfAngle = kind === 'tilting-window' ? Math.PI / 6 : Math.PI / 4
  const track = new AnimTrack(
    'window_a: open',
    1,
    [new AnimData(1, [0, 1])],
    [-1, 1].map(
      (sign) =>
        new AnimData(4, [0, 0, 0, 1, 0, sign * Math.sin(halfAngle), 0, Math.cos(halfAngle)]),
    ),
    [sash, pairedSash].map(
      (part, index) =>
        new AnimCurve(
          [
            {
              entityPath: ['root', 'window_a', part.name],
              component: 'graph',
              propertyPath: ['localRotation'],
            },
          ],
          0,
          index,
          INTERPOLATION_LINEAR,
        ),
    ),
  )
  const manifest = {
    objects: [
      {
        id: 'window_a',
        type: kind === 'door' ? 'door' : 'window',
        authoredVisible: true,
        contactOpeningRestPose: 0.25,
        contactOpeningKind: kind,
      },
    ],
  } as PreviewManifest
  const entity_id = 'binary_sensor.test'
  const binding = createEntityBinding({
    entityId: entity_id,
    nodeId: 'window_a',
    ...(kind === 'door' ? { doorOpenAngle: 45 } : { windowOpenAngle: 45 }),
    windowOpenMode: kind === 'french-window' ? 'tilt' : undefined,
  })
  const contacts = new PreviewOpeningContacts(root, manifest, [binding], [track])
  const expectedFraction = kind === 'tilting-window' ? 0.75 : 0.5
  const expectedRotation = -Math.sin(expectedFraction * halfAngle)
  const update = (state: string, delta: number) =>
    contacts.tick(
      {
        [entity_id]: {
          entity_id,
          state,
          attributes: { device_class: kind === 'door' ? 'door' : 'window' },
        },
      },
      delta,
    )

  update('unavailable', 1)
  expect(contacts.snapshot()[0]?.visualOpen).toBe(0.25)
  update('off', 1)
  expect(sash.getLocalRotation().y).toBeCloseTo(0)
  update('on', 0.1)
  const partlyOpen = sash.getLocalRotation().y
  expect(partlyOpen).toBeLessThan(0)
  expect(partlyOpen).toBeGreaterThan(expectedRotation)
  update('unavailable', 1)
  expect(sash.getLocalRotation().y).toBe(partlyOpen)
  update('on', 1)
  expect(contacts.snapshot()[0]?.visualOpen).toBe(expectedFraction)
  expect(sash.getLocalRotation().y).toBeCloseTo(expectedRotation, 4)
  expect(pairedSash.getLocalRotation().y).toBeCloseTo(-expectedRotation, 4)
})

test('sliding door samples linear travel and holds the last position when the contact is unavailable', () => {
  const root = new GraphNode('root')
  const door = new GraphNode('door_a')
  const panel = new GraphNode('panel')
  root.addChild(door)
  door.addChild(panel)
  const track = new AnimTrack(
    'door_a: open',
    1,
    [new AnimData(1, [0, 1])],
    [new AnimData(3, [0, 0, 0, 1.2, 0, 0])],
    [
      new AnimCurve(
        [
          {
            entityPath: ['root', 'door_a', 'panel'],
            component: 'graph',
            propertyPath: ['localPosition'],
          },
        ],
        0,
        0,
        INTERPOLATION_LINEAR,
      ),
    ],
  )
  const manifest = {
    objects: [
      {
        id: 'door_a',
        type: 'door',
        authoredVisible: true,
        contactOpeningRestPose: 0.25,
        contactOpeningKind: 'sliding-door',
      },
    ],
  } as PreviewManifest
  const entity_id = 'binary_sensor.door'
  const binding = createEntityBinding({ entityId: entity_id, nodeId: 'door_a' })
  const contacts = new PreviewOpeningContacts(root, manifest, [binding], [track])
  const update = (state: string, delta: number, deviceClass = 'door') =>
    contacts.tick(
      { [entity_id]: { entity_id, state, attributes: { device_class: deviceClass } } },
      delta,
    )

  update('on', 1, 'window')
  expect(panel.getLocalPosition().x).toBeCloseTo(0.3, 5)
  update('off', 1)
  expect(panel.getLocalPosition().x).toBe(0)
  update('on', 0.1)
  const midway = panel.getLocalPosition().x
  expect(midway).toBeCloseTo(1.2 * (contacts.snapshot()[0]?.visualOpen ?? 0), 5)
  update('unavailable', 1)
  expect(panel.getLocalPosition().x).toBe(midway)
  update('on', 1)
  expect(panel.getLocalPosition().x).toBeCloseTo(1.2, 5)
})
