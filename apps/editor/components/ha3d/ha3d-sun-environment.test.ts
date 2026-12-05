import { describe, expect, test } from 'bun:test'
import { parseSolarPreference } from '../../lib/ha3d/solar-preferences'
import {
  DEFAULT_SOLAR_LOCATION,
  manualSolarInstant,
  solarCivilTime,
  solarDirection,
  solarIllumination,
  solarLocation,
  solarPosition,
} from '../../lib/ha3d/solar-time'

describe('HA solar time', () => {
  test('same local hour differs between winter and summer; summer noon is high in Warsaw', () => {
    const winter = manualSolarInstant(Date.parse('2026-01-15T12:00Z'), '08:00', 'Europe/Warsaw')
    const summer = manualSolarInstant(Date.parse('2026-06-21T12:00Z'), '08:00', 'Europe/Warsaw')
    expect(new Date(winter).toISOString()).toBe('2026-01-15T07:00:00.000Z')
    expect(new Date(summer).toISOString()).toBe('2026-06-21T06:00:00.000Z')
    const w = solarPosition(winter, 52.2297, 21.0122)
    const s = solarPosition(summer, 52.2297, 21.0122)
    expect(w.elevation).toBeGreaterThan(0)
    expect(w.elevation).toBeLessThan(3)
    expect(s.elevation).toBeGreaterThan(25)
    const noon = solarPosition(Date.parse('2026-06-21T10:36Z'), 52.2297, 21.0122)
    expect(noon.elevation).toBeGreaterThan(60)
    expect(noon.elevation).toBeLessThan(62)
    expect(noon.azimuth).toBeGreaterThan(175)
    expect(noon.azimuth).toBeLessThan(185)
  })

  test('timezone sets the date, including previous day, fractional offsets and DST edges', () => {
    const now = Date.parse('2026-06-21T23:30Z')
    expect(solarCivilTime(now, 'Europe/Warsaw').day).toBe(22)
    expect(new Date(manualSolarInstant(now, '01:00', 'Europe/Warsaw')).toISOString()).toBe(
      '2026-06-21T23:00:00.000Z',
    )
    expect(new Date(manualSolarInstant(now, '08:00', 'Asia/Kolkata')).toISOString()).toBe(
      '2026-06-22T02:30:00.000Z',
    )
    expect(
      new Date(
        manualSolarInstant(Date.parse('2026-03-29T12:00Z'), '02:30', 'Europe/Warsaw'),
      ).toISOString(),
    ).toBe('2026-03-29T01:30:00.000Z')
    expect(
      new Date(
        manualSolarInstant(Date.parse('2026-10-25T12:00Z'), '02:30', 'Europe/Warsaw'),
      ).toISOString(),
    ).toBe('2026-10-25T00:30:00.000Z')
  })

  test('longitude shifts solar noon and all polar results are finite', () => {
    const now = Date.parse('2026-03-20T12:00Z')
    const equator = solarPosition(now, 0, 0)
    expect(equator.elevation).toBeGreaterThan(87)
    expect(solarPosition(now, 0, 90).elevation).toBeLessThan(5)
    for (const lat of [-90, 90])
      for (const month of ['01', '06']) {
        const p = solarPosition(Date.parse(`2026-${month}-21T12:00Z`), lat, 180)
        expect(Number.isFinite(p.elevation)).toBe(true)
        expect(Number.isFinite(p.azimuth)).toBe(true)
      }
  })

  test('true north rotates only the light direction', () => {
    expect(solarDirection(0, 0)).toEqual([0, 0, -1])
    const direction = solarDirection(0, 30, Math.PI / 2)
    expect(direction[0]).toBeCloseTo(Math.sqrt(3) / 2)
    expect(direction[1]).toBeCloseTo(0.5)
    expect(direction[2]).toBeCloseTo(0)
  })

  test('illumination is continuous around former preset thresholds and night fill is bounded', () => {
    for (const elevation of [-9, -6, -0.8, 0, 2, 9, 12, 18]) {
      const a = solarIllumination(elevation - 0.001)
      const b = solarIllumination(elevation + 0.001)
      expect(Math.abs(a.sunIntensity - b.sunIntensity)).toBeLessThan(0.002)
      expect(Math.abs(a.skyIntensity - b.skyIntensity)).toBeLessThan(0.002)
    }
    expect(solarIllumination(-20).sunIntensity).toBe(0)
    expect(solarIllumination(-20).skyIntensity).toBe(0.65)
    expect(solarIllumination(6).skyIntensity).toBe(0)
    expect(solarIllumination(60).skyIntensity).toBe(0)
    expect(solarIllumination(60).sunIntensity).toBe(2.6)
  })

  test('missing or invalid HA config falls back without input fields', () => {
    expect(solarLocation()).toEqual(DEFAULT_SOLAR_LOCATION)
    expect(solarLocation({ latitude: NaN, longitude: 181, time_zone: 'invalid' })).toEqual(
      DEFAULT_SOLAR_LOCATION,
    )
    expect(solarLocation({ latitude: 0, longitude: 0, time_zone: 'UTC' })).toEqual({
      latitude: 0,
      longitude: 0,
      timeZone: 'UTC',
    })
  })

  test('legacy preferences migrate; malformed input and unrelated fields cannot select a preset', () => {
    expect(parseSolarPreference('{"mode":"night"}')).toEqual({
      mode: 'manual',
      manualTime: '00:00',
    })
    expect(parseSolarPreference('"day"')).toEqual({ mode: 'manual', manualTime: '12:00' })
    expect(parseSolarPreference('{"mode":"twilight"}')).toEqual({
      mode: 'manual',
      manualTime: '18:00',
    })
    expect(parseSolarPreference('{"mode":"manual","manualTime":"18:45"}')).toEqual({
      mode: 'manual',
      manualTime: '18:45',
    })
    expect(parseSolarPreference('{"mode":"__proto__","manualTime":"24:00"}')).toEqual({
      mode: 'auto',
      manualTime: '12:00',
    })
    expect(parseSolarPreference('oops').mode).toBe('auto')
  })
})
