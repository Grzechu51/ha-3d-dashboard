import type { CoverMotionConfig } from './entity-binding'
import type { HomeAssistantEntityState, HomeAssistantServiceCall } from './home-assistant-adapter'

const coverFeatures = {
  open_cover: 1,
  close_cover: 2,
  set_cover_position: 4,
  stop_cover: 8,
  open_cover_tilt: 16,
  close_cover_tilt: 32,
  stop_cover_tilt: 64,
  set_cover_tilt_position: 128,
} as const

export type HomeAssistantCoverService = keyof typeof coverFeatures

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function resolveHomeAssistantCoverState(entity: HomeAssistantEntityState | undefined) {
  const available = !!entity && ['open', 'closed', 'opening', 'closing'].includes(entity.state)
  const features = entity?.attributes.supported_features
  const fraction = (value: unknown) =>
    available && typeof value === 'number' && Number.isFinite(value)
      ? clamp(value / 100, 0, 1)
      : null
  return {
    available,
    state: entity?.state ?? 'missing',
    features:
      typeof features === 'number' && Number.isSafeInteger(features) && features >= 0
        ? features
        : 0,
    position: fraction(entity?.attributes.current_position),
    tilt: fraction(entity?.attributes.current_tilt_position),
  }
}

export function coverSupportsService(
  cover: ReturnType<typeof resolveHomeAssistantCoverState>,
  service: HomeAssistantCoverService,
): boolean {
  return cover.available && !!(cover.features & coverFeatures[service])
}

export function resolveHomeAssistantCoverServiceCall(
  entity: HomeAssistantEntityState | undefined,
  service: HomeAssistantCoverService,
  value?: number,
): HomeAssistantServiceCall | null {
  if (!entity?.entityId.startsWith('cover.')) return null
  const cover = resolveHomeAssistantCoverState(entity)
  if (!coverSupportsService(cover, service)) return null

  const call = { domain: 'cover', service, target: { entityId: entity.entityId } }
  const tilt = service === 'set_cover_tilt_position'
  if (!tilt && service !== 'set_cover_position') return call
  if (
    (tilt ? cover.tilt : cover.position) === null ||
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 100
  ) {
    return null
  }
  return { ...call, data: tilt ? { tilt_position: value } : { position: value } }
}

export function resolveHomeAssistantCoverOpenFraction(
  entity: HomeAssistantEntityState | undefined,
): number | null {
  const state = resolveHomeAssistantCoverState(entity)
  if (state.position !== null) return state.position
  // Open/closed can describe the slats alone, without establishing any lift position.
  if (state.features & 240 && !(state.features & 15)) return null
  return state.state === 'closed' ? 0 : state.state === 'open' ? 1 : null
}

export function resolveCoverOpenOffset(
  entity: HomeAssistantEntityState | undefined,
  motion: CoverMotionConfig,
): number | null {
  const fraction = resolveHomeAssistantCoverOpenFraction(entity)
  return fraction === null ? null : fraction * motion.openOffsetMeters
}

export function stepCoverOffset(
  current: number,
  target: number,
  deltaSeconds: number,
  durationMs: number,
): number {
  if (!Number.isFinite(current) || !Number.isFinite(target)) return target
  if (durationMs <= 0) return target
  if (deltaSeconds <= 0) return current

  const durationSeconds = durationMs / 1000
  const factor = 1 - Math.exp((-4.605170186 * deltaSeconds) / durationSeconds)
  const next = current + (target - current) * clamp(factor, 0, 1)
  return Math.abs(target - next) < 0.0001 ? target : next
}
