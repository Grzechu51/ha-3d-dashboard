import { expect, test } from 'bun:test'
import { BoundingBox, type Entity } from 'playcanvas'
import { createEntityBinding } from '../entity-binding'
import type { HomeAssistantHassState } from '../hass-adapter'
import type { PreviewManifest } from './artifact'
import { PreviewPress, previewBindings } from './interaction'
import { PreviewMarkers } from './markers'

class ElementStub {
  readonly children: ElementStub[] = []
  readonly dataset = {}
  readonly style = {}
  readonly ownerDocument = { createElement: () => new ElementStub() }
  readonly attributes = new Map<string, string>()
  labelWrites = 0
  textContent = ''
  title = ''
  hidden = false

  append(...children: ElementStub[]) {
    this.children.push(...children)
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
    if (name === 'aria-label') this.labelWrites += 1
  }

  getAttribute(name: string) {
    return this.attributes.get(name)
  }

  addEventListener() {}
  remove() {}
}

function markersFor(entities: Record<string, string[]>) {
  const layer = new ElementStub()
  const ids = Object.keys(entities)
  const root = {
    findComponents: () =>
      ids.map((name) => ({ entity: { name }, meshInstances: [{ aabb: new BoundingBox() }] })),
  } as unknown as Entity
  const manifest = {
    objects: ids.map((id) => ({ id, authoredVisible: true })),
    emitters: [],
  } as unknown as PreviewManifest
  const bindings = Object.entries(entities).flatMap(([nodeId, entityIds]) =>
    entityIds.map((entityId) => createEntityBinding({ nodeId, entityId })),
  )
  const markers = new PreviewMarkers(
    root,
    manifest,
    previewBindings(manifest, bindings),
    layer as unknown as HTMLElement,
    () => {},
    () => false,
    new PreviewPress(),
    () => 'Wall Touch Panel',
  )
  return { markers, buttons: layer.children }
}

function state(entityId: string, value: string, name?: string): HomeAssistantHassState {
  return { entity_id: entityId, state: value, attributes: { friendly_name: name } }
}

test('updates only markers with a changed displayed value across 128 objects', () => {
  const devices = Object.fromEntries(
    Array.from({ length: 128 }, (_, index) => [`item_${index}`, [`sensor.value_${index}`]]),
  )
  const initial = Object.fromEntries(
    Object.values(devices)
      .flat()
      .map((id) => [id, state(id, '20')]),
  )
  const { markers, buttons } = markersFor(devices)
  markers.states(initial)
  const writes = () => buttons.reduce((sum, button) => sum + button.labelWrites, 0)
  expect(writes()).toBe(128)
  markers.states({ ...initial, 'sensor.unbound': state('sensor.unbound', '100') })
  expect(writes()).toBe(128)
  markers.states({
    ...initial,
    'sensor.value_5': { ...initial['sensor.value_5']!, last_updated: 'now' },
  })
  expect(writes()).toBe(128)
  markers.states({ ...initial, 'sensor.value_5': state('sensor.value_5', '21') })
  expect(writes()).toBe(129)
  expect(buttons[5]?.getAttribute('aria-label')).toBe('sensor.value_5 · 21')
  markers.dispose()
})

test('group labels show separate readings and retain overflow in the accessible name', () => {
  const { markers, buttons } = markersFor({
    item_panel: ['input_boolean.panel', 'sensor.temperature', 'binary_sensor.window'],
  })
  const states = {
    'input_boolean.panel': state('input_boolean.panel', 'off', 'Lights'),
    'sensor.temperature': state('sensor.temperature', '21.5', 'Temperature'),
  }
  markers.states(states)
  const button = buttons[0]!
  expect(button.getAttribute('aria-label')).toBe(
    'Wall Touch Panel · Lights · Off · Temperature · 21.5 · binary_sensor.window · Entity missing',
  )
  expect(button.children[0]?.children.at(-1)?.textContent).toBe('+1 more')
  markers.states({ ...states, 'input_boolean.panel': state('input_boolean.panel', 'on', 'Lights') })
  expect(button.getAttribute('aria-label')).toContain('Lights · On · Temperature · 21.5')
  markers.dispose()
})
