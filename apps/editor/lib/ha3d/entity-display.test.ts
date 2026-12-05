import { describe, expect, test } from 'bun:test'
import { createEntityBinding } from './entity-binding'
import {
  entityFriendlyName,
  formatHomeAssistantEntityDetail,
  formatHomeAssistantEntityValue,
  numericEntityAttribute,
  stringListEntityAttribute,
  switchRockerStatuses,
} from './entity-display'

describe('Home Assistant entity display', () => {
  test('formats sensors with their units', () => {
    const entity = {
      entityId: 'sensor.salon_temperature',
      state: '22.4',
      attributes: {
        friendly_name: 'Salon temperature',
        unit_of_measurement: '°C',
      },
    }

    expect(entityFriendlyName(entity)).toBe('Salon temperature')
    expect(formatHomeAssistantEntityValue(entity)).toBe('22.4 °C')
  })

  test('formats common binary sensor device classes', () => {
    expect(
      formatHomeAssistantEntityValue({
        entityId: 'binary_sensor.motion',
        state: 'on',
        attributes: { device_class: 'motion' },
      }),
    ).toBe('Detected')
    expect(
      formatHomeAssistantEntityValue({
        entityId: 'binary_sensor.window',
        state: 'off',
        attributes: { device_class: 'window' },
      }),
    ).toBe('Closed')
  })

  test('formats input booleans with switch-style labels', () => {
    expect(
      formatHomeAssistantEntityValue({
        entityId: 'input_boolean.night_mode',
        state: 'on',
        attributes: { friendly_name: 'Night mode' },
      }),
    ).toBe('On')
    expect(
      formatHomeAssistantEntityValue({
        entityId: 'input_boolean.night_mode',
        state: 'off',
        attributes: {},
      }),
    ).toBe('Off')
  })

  test('shows rocker states independently in physical order', () => {
    const left = createEntityBinding({
      nodeId: 'item_switch',
      entityId: 'light.left',
      channel: 'left',
    })
    const right = createEntityBinding({
      nodeId: 'item_switch',
      entityId: 'switch.right',
      channel: 'right',
    })
    const values = (leftState?: string, rightState?: string) => (entityId: string) =>
      entityId === left.entityId ? leftState : rightState

    expect(switchRockerStatuses([right, left], values('on', 'off'))).toEqual([
      { channel: 'left', label: 'Left rocker', value: 'On' },
      { channel: 'right', label: 'Right rocker', value: 'Off' },
    ])
    expect(switchRockerStatuses([left, right], values('off', 'on')).map((s) => s.value)).toEqual([
      'Off',
      'On',
    ])
    expect(
      switchRockerStatuses([left, right], values('unavailable', 'unknown')).map((s) => s.value),
    ).toEqual(['Unavailable', 'Unknown'])
    expect(switchRockerStatuses([left, right], values('unexpected')).map((s) => s.value)).toEqual([
      'Unknown',
      'Entity missing',
    ])
    expect(
      switchRockerStatuses([{ ...right, enabled: false }], values('on', 'on')).map((s) => s.value),
    ).toEqual(['No active binding', 'No active binding'])
  })

  test('distinguishes smoke detection from an unavailable detector', () => {
    const detector = {
      entityId: 'binary_sensor.smoke',
      attributes: { device_class: 'smoke' },
    }
    expect(formatHomeAssistantEntityValue({ ...detector, state: 'on' })).toBe('Smoke detected')
    expect(formatHomeAssistantEntityValue({ ...detector, state: 'off' })).toBe('Clear')
    expect(formatHomeAssistantEntityValue({ ...detector, state: 'unavailable' })).toBe(
      'unavailable',
    )
  })

  test('requires a confirmed binary state before displaying an inactive sensor', () => {
    for (const deviceClass of ['smoke', 'moisture', 'door', 'motion']) {
      const sensor = {
        entityId: 'binary_sensor.test',
        attributes: { device_class: deviceClass },
      }
      expect(formatHomeAssistantEntityValue({ ...sensor, state: 'unexpected' })).toBe('unknown')
      expect(formatHomeAssistantEntityValue({ ...sensor, state: 'unknown' })).toBe('unknown')
      expect(formatHomeAssistantEntityValue({ ...sensor, state: 'unavailable' })).toBe(
        'unavailable',
      )
    }
  })

  test('shows button history without inventing an ON/OFF state', () => {
    const entity = { entityId: 'input_button.scene', attributes: {} }
    expect(formatHomeAssistantEntityValue({ ...entity, state: 'unknown' })).toBe('Never pressed')
    expect(formatHomeAssistantEntityValue({ ...entity, state: '2026-11-21T10:00:00Z' })).toMatch(
      /^Last press /,
    )
    expect(formatHomeAssistantEntityValue({ ...entity, state: 'unavailable' })).toBe('unavailable')
  })

  test('formats climate current and target temperatures', () => {
    const entity = {
      entityId: 'climate.salon',
      state: 'heat',
      attributes: {
        current_temperature: 21.5,
        temperature: 22.5,
        temperature_unit: '°C',
        hvac_modes: ['off', 'heat', 'cool'],
      },
    }

    expect(formatHomeAssistantEntityValue(entity)).toBe('Mode · Heat · 21.5 °C')
    expect(formatHomeAssistantEntityDetail(entity)).toBe('Target 22.5 °C · heat')
    expect(numericEntityAttribute(entity, 'temperature')).toBe(22.5)
    expect(stringListEntityAttribute(entity, 'hvac_modes')).toEqual(['off', 'heat', 'cool'])
    for (const [state, action, label] of [
      ['heat', 'heating', 'Heating · 21.5 °C'],
      ['heat', 'idle', 'Idle · 21.5 °C'],
      ['heat', 'unexpected', 'Mode · Heat · 21.5 °C'],
      ['off', 'heating', 'Off · 21.5 °C'],
      ['unknown', 'heating', 'Unknown'],
      ['unavailable', 'heating', 'Unavailable'],
      ['unexpected', 'heating', 'Unknown'],
    ] as const) {
      expect(
        formatHomeAssistantEntityValue({
          ...entity,
          state,
          attributes: { ...entity.attributes, hvac_action: action },
        }),
      ).toBe(label)
    }
    for (const state of ['unknown', 'unavailable', 'unexpected']) {
      expect(formatHomeAssistantEntityDetail({ ...entity, state })).toBeNull()
    }
    expect(
      formatHomeAssistantEntityValue({ ...entity, attributes: { hvac_action: 'heating' } }),
    ).toBe('Heating')
  })
})
