import { expect, test } from 'bun:test'
import { fanSpeedPercentage, resolveFanSpeedCall, resolveFanSpeedControl } from './fan-state'

const fan = {
  entityId: 'fan.office',
  state: 'on',
  attributes: { supported_features: 49, percentage_step: 100 / 3, percentage: 66 },
}

test('uses the fan capability and converts discrete speeds to HA percentages', () => {
  expect(resolveFanSpeedControl(fan)).toEqual({ percentage: 66, levels: 3, level: 2 })
  expect([0, 1, 2, 3].map((level) => fanSpeedPercentage(level, 3))).toEqual([0, 33, 66, 100])
  expect(resolveFanSpeedCall(fan, 33)).toEqual({
    domain: 'fan',
    service: 'set_percentage',
    data: { percentage: 33 },
    target: { entityId: 'fan.office' },
  })
  expect(resolveFanSpeedControl({ ...fan, state: 'off' })?.percentage).toBe(0)
  expect(resolveFanSpeedCall(fan, 0)?.data).toEqual({ percentage: 0 })
  expect(resolveFanSpeedCall(fan, 67)).toBeNull()
})

test('suppresses speed controls when the reading or capability is unavailable', () => {
  for (const entity of [
    undefined,
    { ...fan, state: 'unknown' },
    { ...fan, state: 'unavailable' },
    { ...fan, entityId: 'switch.office' },
    { ...fan, attributes: { ...fan.attributes, supported_features: 48 } },
    { ...fan, attributes: { ...fan.attributes, percentage: null } },
    { ...fan, attributes: { ...fan.attributes, percentage: -10 } },
  ]) {
    expect(resolveFanSpeedControl(entity)).toBeNull()
    expect(resolveFanSpeedCall(entity, 33)).toBeNull()
  }
})
