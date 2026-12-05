import { expect, test } from 'bun:test'
import { CoverAnimation, coverPartPose } from './cover-motion'

const slat = (index: number, open: number, tilt = 1) =>
  coverPartPose('venetian', `CoverSlat_${String(index).padStart(2, '0')}`, open, tilt)!

test('the hanging slats retain their spacing and open aperture as the blind is raised', () => {
  for (const open of [0, 0.25, 0.5, 0.75]) {
    const top = slat(0, open),
      second = slat(1, open),
      third = slat(2, open)
    expect(top.y).toBeCloseTo(1.47)
    expect(top.y - second.y).toBeCloseTo(0.045)
    expect(second.y - third.y).toBeCloseTo(0.045)
    expect(second.y - third.y - 0.004).toBeCloseTo(0.041)
    expect([top.angleX, second.angleX, third.angleX]).toEqual([0, 0, 0])
  }
})

test('raising gathers the bottom slats above the bottom rail while the upper run stays in place', () => {
  for (let i = 0; i < 15; i++) expect(slat(i, 0.5).y).toBe(slat(i, 0).y)
  expect(slat(31, 0.5).y).toBeGreaterThan(slat(31, 0).y + 0.5)
  expect(slat(16, 0.5).y - slat(17, 0.5).y).toBeCloseTo(0.0045)
  const rail = coverPartPose('venetian', 'CoverBottom', 0.5, 1)!
  expect(slat(31, 0.5).y - 0.002 - (rail.y + 0.02)).toBeCloseTo(0)
})

test('HA tilt remains independent for hanging slats and collected slats lie flat', () => {
  for (const open of [0.25, 0.5, 0.75]) {
    for (const tilt of [0, 0.25, 0.5, 1]) {
      expect(slat(0, open, tilt).angleX).toBeCloseTo(80 * (1 - tilt))
      expect(slat(31, open, tilt).angleX).toBe(0)
    }
  }
})

test('all slats fit in a compact packet at full lift without stretching their geometry', () => {
  const top = slat(0, 1),
    bottom = slat(31, 1)
  expect(top.y - bottom.y).toBeCloseTo(31 * 0.0045)
  expect(top.y + 0.002).toBeLessThan(1.5)
  for (let i = 0; i < 32; i++) {
    expect(slat(i, 1, 0).angleX).toBeCloseTo(0)
    expect(slat(i, 1).scaleY).toBe(1)
  }
})

test('pickup remains continuous and ordered over the complete travel', () => {
  for (let step = 1; step <= 100; step++) {
    const open = step / 100
    for (let i = 0; i < 32; i++) {
      const current = slat(i, open, 0),
        previous = slat(i, open - 0.01, 0)
      expect(current.y).toBeGreaterThanOrEqual(previous.y - 1e-10)
      expect(current.y - previous.y).toBeLessThanOrEqual(0.013)
      expect(Math.abs(current.angleX - previous.angleX)).toBeLessThanOrEqual(52)
      if (i < 31) expect(current.y - slat(i + 1, open, 0).y).toBeGreaterThanOrEqual(0.0045 - 1e-10)
    }
  }
})

test('facade slats keep 70 mm hanging pitch, independent tilt and gather in a 7 mm packet', () => {
  const part = (index: number, open: number, tilt: number) =>
    coverPartPose('facade', `CoverSlat_${String(index).padStart(2, '0')}`, open, tilt)!
  for (const open of [0, 0.25, 0.5, 0.75]) {
    expect(part(0, open, 1).y - part(1, open, 1).y).toBeCloseTo(0.07)
    expect(part(0, open, 0).angleX).toBeCloseTo(80)
    expect(part(0, open, 1).angleX).toBe(0)
  }
  for (let i = 0; i < 20; i++) {
    expect(part(i, 1, 0).angleX).toBeCloseTo(0)
    expect(part(i, 1, 0).scaleY).toBe(1)
    if (i < 19) expect(part(i, 1, 0).y - part(i + 1, 1, 0).y).toBeCloseTo(0.007)
  }
  expect(part(19, 0.5, 0).y).toBeGreaterThan(part(19, 0, 0).y)
  expect(coverPartPose('facade', 'CoverGuideLeft', 1, 0)).toBeNull()
  expect(coverPartPose('facade', 'CoverSlat_20', 0, 0)).toBeNull()
})

test('the shutter retracts panels into its cassette without squeezing exposed panels or tilting them', () => {
  const part = (index: number, open: number, tilt = 0) =>
    coverPartPose('shutter', `CoverShutter_${String(index).padStart(2, '0')}`, open, tilt)!
  for (const open of [0, 0.25, 0.5, 0.75]) {
    const exposed = Array.from({ length: 32 }, (_, i) => part(i, open)).filter(
      (p) => p.scaleY > 0.999,
    )
    expect(exposed.length).toBeGreaterThan(1)
    for (let i = 1; i < exposed.length; i++)
      expect(exposed[i - 1].y - exposed[i].y).toBeCloseTo(0.045)
    for (let i = 0; i < 32; i++) {
      expect(part(i, open)).toEqual(part(i, open, 1))
      expect(part(i, open).y + part(i, open).scaleY * 0.0225).toBeLessThan(1.5001)
    }
  }
  for (let i = 0; i < 32; i++) expect(part(i, 1).scaleY).toBe(0.001)
  expect(coverPartPose('shutter', 'CoverBottom', 1, null)!.y).toBeCloseTo(1.48)
  expect(coverPartPose('shutter', 'CoverShutter_32', 0, 0)).toBeNull()
  expect(coverPartPose('shutter', 'CoverGuideRight', 1, 0)).toBeNull()
})

test('a tilt-only blind stays lowered while its slats change angle and unavailable freezes them', () => {
  const animation = new CoverAnimation()
  for (const tilt of [0, 50, 100]) {
    animation.step(
      {
        entityId: 'cover.tilt_only',
        state: 'open',
        attributes: { supported_features: 240, current_tilt_position: tilt },
      },
      1,
      0,
    )
    expect(animation.open).toBe(0)
    expect(animation.tilt).toBe(tilt / 100)
    expect(coverPartPose('venetian', 'CoverBottom', animation.open, animation.tilt)!.y).toBeCloseTo(
      0.02,
    )
    expect(
      coverPartPose('venetian', 'CoverSlat_00', animation.open, animation.tilt)!.angleX,
    ).toBeCloseTo(80 * (1 - tilt / 100))
  }
  animation.step(
    {
      entityId: 'cover.tilt_only',
      state: 'unavailable',
      attributes: { supported_features: 240, current_tilt_position: 0 },
    },
    20,
    0,
  )
  expect(animation.open).toBe(0)
  expect(animation.tilt).toBe(1)
})
