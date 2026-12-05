import { expect, test } from 'bun:test'
import { createEntityBinding } from '../entity-binding'
import type { HomeAssistantHassLike } from '../hass-adapter'
import type { PreviewManifest } from './artifact'
import { activatePreviewBinding, PreviewPress, previewBindings } from './interaction'
import { normalizePreviewLight } from './light-input'

const pointer = (pointerId = 1, clientX = 10, button = 0) => ({
  pointerId,
  clientX,
  clientY: 10,
  button,
})

test('tap/hold accept a small jitter but reject excursions, pan, modifiers, cancellation and wheel', () => {
  const press = new PreviewPress()
  press.down(pointer(), 0)
  expect(press.up(pointer(1, 14), 200)).toBe('tap')
  press.down(pointer(), 0)
  expect(press.up(pointer(), 520)).toBe('hold')
  press.down(pointer(), 0)
  press.move(pointer(1, 30))
  expect(press.up(pointer(), 100)).toBeNull()
  for (const event of [
    pointer(1, 10, 2),
    { ...pointer(), shiftKey: true },
    { ...pointer(), ctrlKey: true },
  ]) {
    press.down(event, 0)
    expect(press.up(event, 200)).toBeNull()
  }
  press.down(pointer(), 0)
  press.cancel()
  expect(press.up(pointer(), 200)).toBeNull()
  press.down(pointer(), 0)
  press.release(1)
  expect(press.up(pointer(), 200)).toBeNull()
})

test('pinch across canvas/marker cannot turn into a click after either finger lifts', () => {
  const press = new PreviewPress()
  press.down(pointer(), 0)
  press.down(pointer(2), 10)
  expect(press.up(pointer(2), 100)).toBeNull()
  expect(press.up(pointer(), 200)).toBeNull()
  press.down(pointer(), 300)
  expect(press.up(pointer(), 400)).toBe('tap')
})

test('exact semantic IDs retain all entities and shared models, excluding missing/hidden/disabled objects', () => {
  const manifest = {
    objects: [
      { id: 'lamp-a', authoredVisible: true },
      { id: 'lamp-b', authoredVisible: true },
      { id: 'hidden', authoredVisible: false },
    ],
  } as PreviewManifest
  const binding = (nodeId: string, entityId = 'light.shared', enabled = true) =>
    createEntityBinding({ nodeId, entityId, enabled })
  const map = previewBindings(manifest, [
    binding('lamp-a'),
    binding('lamp-b'),
    binding('lamp-a', 'sensor.power'),
    binding('lamp-a'),
    binding('missing'),
    binding('hidden'),
    binding('lamp-b', 'switch.disabled', false),
  ])
  expect([...map.keys()]).toEqual(['lamp-a', 'lamp-b'])
  expect(map.get('lamp-a')?.map((b) => b.entityId)).toEqual(['light.shared', 'sensor.power'])
  expect(map.get('lamp-b')?.map((b) => b.entityId)).toEqual(['light.shared'])
})

test('V1 light contract uses current authoritative state and exact HA service target without optimistic writes', async () => {
  const binding = createEntityBinding({ nodeId: 'lamp', entityId: 'light.actual' })
  const calls: unknown[][] = [],
    info: string[] = []
  const state = { entity_id: binding.entityId, state: 'off', attributes: {} }
  const host = {
    states: { [binding.entityId]: state },
    callService: async (...args: Parameters<HomeAssistantHassLike['callService']>) => {
      calls.push(args)
    },
    onShowMoreInfo: (id: string) => info.push(id),
  }
  await activatePreviewBinding(binding, 'tap', host)
  expect(calls).toEqual([['light', 'turn_on', undefined, { entity_id: 'light.actual' }]])
  expect(state.state).toBe('off')
  state.state = 'on'
  await activatePreviewBinding(binding, 'tap', host)
  expect(calls[1]).toEqual(['light', 'turn_off', undefined, { entity_id: 'light.actual' }])
  await activatePreviewBinding(binding, 'hold', host)
  expect(info).toEqual(['light.actual'])
  expect(calls.length).toBe(2)
})

test('missing/unavailable/unknown do not send commands; other domains and configured more-info use HA', async () => {
  const calls: unknown[] = [],
    info: string[] = []
  const host = {
    states: {} as HomeAssistantHassLike['states'],
    callService: async () => {
      calls.push(1)
    },
    onShowMoreInfo: (id: string) => info.push(id),
  }
  const binding = createEntityBinding({ nodeId: 'lamp', entityId: 'light.actual' })
  await expect(activatePreviewBinding(binding, 'tap', host)).rejects.toThrow('missing')
  for (const state of ['unavailable', 'unknown']) {
    host.states = { [binding.entityId]: { entity_id: binding.entityId, state, attributes: {} } }
    await activatePreviewBinding(binding, 'tap', host)
  }
  await activatePreviewBinding({ ...binding, tapAction: 'none' }, 'tap', host)
  for (const domain of ['cover', 'sensor', 'binary_sensor', 'climate']) {
    const other = createEntityBinding({ nodeId: 'object', entityId: `${domain}.actual` })
    host.states = { [other.entityId]: { entity_id: other.entityId, state: 'off', attributes: {} } }
    await activatePreviewBinding(other, 'tap', host)
    expect(info.at(-1)).toBe(other.entityId)
  }
  expect(calls).toEqual([])
})

test('HA service errors propagate without changing entity state', async () => {
  const binding = createEntityBinding({ nodeId: 'lamp', entityId: 'light.actual' })
  const entity = { entity_id: binding.entityId, state: 'off', attributes: {} }
  await expect(
    activatePreviewBinding(binding, 'tap', {
      states: { [binding.entityId]: entity },
      callService: async () => {
        throw new Error('denied')
      },
      onShowMoreInfo: () => {},
    }),
  ).rejects.toThrow('denied')
  expect(entity.state).toBe('off')
})

test.each([
  'button',
  'input_button',
])('an explicit %s press targets only the selected entity, including its first press', async (domain) => {
  const binding = createEntityBinding({ nodeId: 'knx', entityId: `${domain}.selected` })
  const state = { entity_id: binding.entityId, state: 'unknown', attributes: {} }
  const calls: unknown[][] = []
  const host = {
    states: { [binding.entityId]: state },
    callService: async (...args: Parameters<HomeAssistantHassLike['callService']>) => {
      calls.push(args)
    },
    onShowMoreInfo: () => {},
  }
  await activatePreviewBinding(binding, 'tap', host)
  expect(calls).toEqual([])
  await activatePreviewBinding(binding, 'press', host)
  expect(calls).toEqual([[domain, 'press', undefined, { entity_id: binding.entityId }]])
  expect(state.state).toBe('unknown')
  state.state = 'unavailable'
  await activatePreviewBinding(binding, 'press', host)
  await activatePreviewBinding(binding, 'press', { ...host, states: {} })
  expect(calls).toHaveLength(1)
})

test('switching RGBW to CCT or RGB ignores stale channels from another color mode', () => {
  const entity = {
    entityId: 'light.test',
    state: 'on',
    attributes: {
      color_mode: 'color_temp',
      color_temp_kelvin: 2700,
      rgbw_color: [0, 0, 255, 0],
      rgb_color: [0, 0, 255],
    },
  }
  expect(normalizePreviewLight(entity).color).toBe(
    normalizePreviewLight({ ...entity, attributes: { color_temp_kelvin: 2700 } }).color,
  )
  expect(
    normalizePreviewLight({
      ...entity,
      attributes: { ...entity.attributes, color_mode: 'rgb', rgb_color: [255, 0, 0] },
    }).color,
  ).toBe('#ff0000')
})
