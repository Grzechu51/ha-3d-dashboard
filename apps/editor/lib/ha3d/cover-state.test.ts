import { describe, expect, test } from 'bun:test'
import {
  resolveCoverOpenOffset,
  resolveHomeAssistantCoverOpenFraction,
  resolveHomeAssistantCoverServiceCall,
  stepCoverOffset,
} from './cover-state'

describe('Home Assistant cover state', () => {
  test('maps current_position to an open fraction', () => {
    expect(
      resolveHomeAssistantCoverOpenFraction({
        entityId: 'cover.salon',
        state: 'open',
        attributes: { current_position: 42 },
      }),
    ).toBe(0.42)
  })

  test('falls back to the cover state when position is absent', () => {
    expect(
      resolveHomeAssistantCoverOpenFraction({
        entityId: 'cover.salon',
        state: 'open',
        attributes: {},
      }),
    ).toBe(1)
    expect(
      resolveHomeAssistantCoverOpenFraction({
        entityId: 'cover.salon',
        state: 'closed',
        attributes: {},
      }),
    ).toBe(0)
  })

  test('maps HA position into a signed physical offset', () => {
    expect(
      resolveCoverOpenOffset(
        {
          entityId: 'cover.salon',
          state: 'open',
          attributes: { current_position: 50 },
        },
        {
          axis: 'y',
          openOffsetMeters: 2,
          durationMs: 800,
        },
      ),
    ).toBe(1)
  })

  test('damps toward the target and supports instant motion', () => {
    const next = stepCoverOffset(0, 2, 0.1, 1000)
    expect(next).toBeGreaterThan(0)
    expect(next).toBeLessThan(2)
    expect(stepCoverOffset(0, 2, 0.1, 0)).toBe(2)
  })

  test('tilt-only capabilities never imply a lift position from open or closed state', () => {
    for (const supported_features of [16, 32, 64, 128, 240])
      for (const state of ['open', 'closed', 'opening', 'closing']) {
        const entity = {
          entityId: 'cover.tilt_only',
          state,
          attributes: { supported_features, current_tilt_position: 75 },
        }
        expect(resolveHomeAssistantCoverOpenFraction(entity)).toBeNull()
        expect(
          resolveCoverOpenOffset(entity, { axis: 'y', openOffsetMeters: 2, durationMs: 0 }),
        ).toBeNull()
      }
  })

  test('actual position wins for a read-only cover and known lift states keep their fallback', () => {
    expect(
      resolveHomeAssistantCoverOpenFraction({
        entityId: 'cover.test',
        state: 'open',
        attributes: { supported_features: 240, current_position: 35 },
      }),
    ).toBe(0.35)
    for (const supported_features of [0, 1, 2, 4, 8, 243])
      expect(
        resolveHomeAssistantCoverOpenFraction({
          entityId: 'cover.test',
          state: 'open',
          attributes: { supported_features },
        }),
      ).toBe(1)
  })

  test('positionless covers only accept their advertised open, close and stop commands', () => {
    const entity = {
      entityId: 'cover.no_position',
      state: 'opening',
      attributes: { supported_features: 11 },
    }
    for (const service of ['open_cover', 'close_cover', 'stop_cover'] as const) {
      expect(resolveHomeAssistantCoverServiceCall(entity, service)).toEqual({
        domain: 'cover',
        service,
        target: { entityId: entity.entityId },
      })
    }
    expect(resolveHomeAssistantCoverServiceCall(entity, 'set_cover_position', 50)).toBeNull()
    expect(resolveHomeAssistantCoverServiceCall(entity, 'open_cover_tilt')).toBeNull()
  })

  test('tilt-only covers send separate tilt commands and the tilt_position argument', () => {
    const entity = {
      entityId: 'cover.tilt_only',
      state: 'open',
      attributes: { supported_features: 240, current_tilt_position: 0 },
    }
    for (const service of ['open_cover_tilt', 'close_cover_tilt', 'stop_cover_tilt'] as const) {
      expect(resolveHomeAssistantCoverServiceCall(entity, service)).toEqual({
        domain: 'cover',
        service,
        target: { entityId: entity.entityId },
      })
    }
    expect(resolveHomeAssistantCoverServiceCall(entity, 'set_cover_tilt_position', 50)).toEqual({
      domain: 'cover',
      service: 'set_cover_tilt_position',
      target: { entityId: entity.entityId },
      data: { tilt_position: 50 },
    })
    expect(resolveHomeAssistantCoverServiceCall(entity, 'open_cover')).toBeNull()
    expect(resolveHomeAssistantCoverServiceCall(entity, 'set_cover_position', 50)).toBeNull()
  })

  test('setters require a supported, reported axis and a valid percentage at dispatch time', () => {
    const entity = {
      entityId: 'cover.gate',
      state: 'open',
      attributes: { supported_features: 15, current_position: 25 },
    }
    expect(resolveHomeAssistantCoverServiceCall(entity, 'set_cover_position', 50)).toEqual({
      domain: 'cover',
      service: 'set_cover_position',
      target: { entityId: entity.entityId },
      data: { position: 50 },
    })
    for (const stale of [
      undefined,
      { ...entity, state: 'unknown' },
      { ...entity, state: 'unavailable' },
      { ...entity, attributes: { supported_features: 15 } },
      { ...entity, attributes: { ...entity.attributes, supported_features: -1 } },
      { ...entity, attributes: { ...entity.attributes, supported_features: 11 } },
    ]) {
      expect(resolveHomeAssistantCoverServiceCall(stale, 'set_cover_position', 50)).toBeNull()
    }
    for (const value of [undefined, -1, 1.5, Number.NaN, 101]) {
      expect(resolveHomeAssistantCoverServiceCall(entity, 'set_cover_position', value)).toBeNull()
    }
  })
})
