import { expect, test } from 'bun:test'
import { previewEnvironment, previewSolar } from './solar'
import { SCENE_LIGHTING } from './stylized'

test('V2 solar reuses HA date/location/clock and saved manual time without entity commands', () => {
  const config = { latitude: 52.2297, longitude: 21.0122, time_zone: 'Europe/Warsaw' }
  const now = Date.parse('2026-06-21T10:00Z')
  const context = { config, clock: { epochMs: now, receivedAt: 1000 } }
  const auto = previewSolar(context, { mode: 'auto', manualTime: '00:00' }, 2000)
  expect(auto.instant).toBe(now + 1000)
  expect(auto.clockSource).toBe('HA')
  expect(auto.fallback).toBe(false)
  const manual = previewSolar(context, { mode: 'manual', manualTime: '18:30' }, 2000)
  expect(new Date(manual.instant).toISOString()).toBe('2026-06-21T16:30:00.000Z')
  expect(manual.daylight).toBeLessThanOrEqual(1)
  expect(manual.direction.every(Number.isFinite)).toBe(true)
})

test('morning/noon/sunset/night vary with season, longitude and HA zone; missing data remain explicit and finite', () => {
  const context = { config: { latitude: 52.2297, longitude: 21.0122, time_zone: 'Europe/Warsaw' } }
  const now = Date.parse('2026-10-17T12:00Z')
  const values = ['06:00', '12:00', '18:00', '00:00'].map((manualTime) =>
    previewSolar(context, { mode: 'manual', manualTime }, now),
  )
  expect(values[1].daylight).toBe(1)
  expect(values[3].daylight).toBe(0)
  expect(values[2].daylight).toBeGreaterThan(0)
  expect(values[2].daylight).toBeLessThan(1)
  const winter = previewSolar(
    context,
    { mode: 'manual', manualTime: '08:00' },
    Date.parse('2026-01-15T12:00Z'),
  )
  const summer = previewSolar(
    context,
    { mode: 'manual', manualTime: '08:00' },
    Date.parse('2026-06-21T12:00Z'),
  )
  expect(summer.elevation).toBeGreaterThan(winter.elevation)
  const fallback = previewSolar(undefined, { mode: 'auto', manualTime: '12:00' }, now)
  expect(fallback.fallback).toBe(true)
  expect(fallback.clockSource).toBe('browser')
  expect(fallback.direction.every(Number.isFinite)).toBe(true)
})

test('continuous V2 lighting retains calibrated Day/Night endpoints and finite bounded twilight', () => {
  expect(previewEnvironment(1).ambient).toEqual([...SCENE_LIGHTING.Day.ambient])
  expect(previewEnvironment(0).key).toBe(SCENE_LIGHTING.Night.key)
  expect(previewEnvironment(0).windowAlpha).toBe(SCENE_LIGHTING.Night.windowAlpha)
  for (let i = 0; i <= 100; i++) {
    const environment = previewEnvironment(i / 100)
    expect(environment.key).toBeGreaterThanOrEqual(SCENE_LIGHTING.Night.key)
    expect(environment.key).toBeLessThanOrEqual(SCENE_LIGHTING.Day.key)
    expect(
      [...environment.ambient, ...environment.windowColor, ...environment.background].every(
        Number.isFinite,
      ),
    ).toBe(true)
    if (i > 0)
      expect(Math.abs(environment.key - previewEnvironment((i - 1) / 100).key)).toBeLessThan(0.01)
  }
})
