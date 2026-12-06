const SUPPORTED_DOMAINS = [
  'light',
  'cover',
  'switch',
  'sensor',
  'binary_sensor',
  'climate',
  'fan',
  'input_boolean',
  'input_number',
  'input_select',
  'input_text',
  'input_datetime',
  'number',
  'select',
  'text',
  'button',
  'input_button',
] as const

const COVER_MOTION_AXES = ['x', 'y', 'z'] as const
const INTERACTION_ACTIONS = ['default', 'toggle', 'more-info', 'none'] as const

export type SupportedHomeAssistantDomain = (typeof SUPPORTED_DOMAINS)[number]
export type CoverMotionAxis = (typeof COVER_MOTION_AXES)[number]
export type SwitchChannel = 'left' | 'right'
export type AquariumRole = 'light' | 'pump'
export type DashboardInteractionAction = (typeof INTERACTION_ACTIONS)[number]
export type ResolvedDashboardInteractionAction = Exclude<DashboardInteractionAction, 'default'>

export type CoverMotionConfig = Readonly<{
  axis: CoverMotionAxis
  openOffsetMeters: number
  durationMs: number
}>

export const DEFAULT_COVER_MOTION: CoverMotionConfig = {
  axis: 'y',
  openOffsetMeters: 1.8,
  durationMs: 800,
}

export type EntityBinding = Readonly<{
  nodeId: string
  entityId: string
  domain: SupportedHomeAssistantDomain
  enabled: boolean
  tapAction: DashboardInteractionAction
  holdAction: DashboardInteractionAction
  channel?: SwitchChannel
  aquariumRole?: AquariumRole
  coverMotion?: CoverMotionConfig
  windowOpenAngle?: number
  windowOpenMode?: 'turn' | 'tilt'
  doorOpenAngle?: number
}>

export type CreateEntityBindingInput = Readonly<{
  nodeId: string
  entityId: string
  enabled?: boolean
  tapAction?: DashboardInteractionAction
  holdAction?: DashboardInteractionAction
  channel?: SwitchChannel
  aquariumRole?: AquariumRole
  coverMotion?: CoverMotionConfig
  windowOpenAngle?: number
  windowOpenMode?: 'turn' | 'tilt'
  doorOpenAngle?: number
}>

export function normalizeDashboardInteractionAction(
  value: unknown,
  fallback: DashboardInteractionAction = 'default',
): DashboardInteractionAction {
  return typeof value === 'string' && (INTERACTION_ACTIONS as readonly string[]).includes(value)
    ? (value as DashboardInteractionAction)
    : fallback
}

export function resolveDashboardInteractionAction(
  binding: Pick<EntityBinding, 'domain' | 'tapAction' | 'holdAction'>,
  gesture: 'tap' | 'hold',
): ResolvedDashboardInteractionAction {
  const configured = gesture === 'tap' ? binding.tapAction : binding.holdAction
  if (configured !== 'default') return configured

  if (gesture === 'hold') return 'more-info'
  return binding.domain === 'cover' || isPowerToggleDomain(binding.domain) ? 'toggle' : 'more-info'
}

export function isPowerToggleDomain(
  domain: string,
): domain is 'light' | 'switch' | 'input_boolean' | 'fan' {
  return domain === 'light' || domain === 'switch' || domain === 'input_boolean' || domain === 'fan'
}

export function homeAssistantPowerToggleService(state: string | undefined) {
  if (state === 'on') return 'turn_off'
  if (state === 'off') return 'turn_on'
  return undefined
}

export function entityDomain(entityId: string): string | null {
  const separator = entityId.indexOf('.')
  if (separator <= 0 || separator === entityId.length - 1) return null
  return entityId.slice(0, separator)
}

export function isMomentaryButtonDomain(
  domain: string | null,
): domain is 'button' | 'input_button' {
  return domain === 'button' || domain === 'input_button'
}

export function isSupportedHomeAssistantDomain(
  domain: string,
): domain is SupportedHomeAssistantDomain {
  return (SUPPORTED_DOMAINS as readonly string[]).includes(domain)
}

export function normalizeCoverMotionConfig(value: unknown): CoverMotionConfig {
  if (value === undefined) return { ...DEFAULT_COVER_MOTION }
  if (!value || typeof value !== 'object') {
    throw new Error('[ha3d] cover motion must be an object')
  }

  const record = value as Record<string, unknown>
  const axis = record.axis
  const openOffsetMeters = record.openOffsetMeters
  const durationMs = record.durationMs

  if (typeof axis !== 'string' || !(COVER_MOTION_AXES as readonly string[]).includes(axis)) {
    throw new Error('[ha3d] cover motion axis must be x, y, or z')
  }
  if (typeof openOffsetMeters !== 'number' || !Number.isFinite(openOffsetMeters)) {
    throw new Error('[ha3d] cover motion openOffsetMeters must be finite')
  }
  if (
    typeof durationMs !== 'number' ||
    !Number.isFinite(durationMs) ||
    durationMs < 0 ||
    durationMs > 60_000
  ) {
    throw new Error('[ha3d] cover motion durationMs must be between 0 and 60000')
  }

  return {
    axis: axis as CoverMotionAxis,
    openOffsetMeters,
    durationMs,
  }
}

export function createEntityBinding(input: CreateEntityBindingInput): EntityBinding {
  const nodeId = input.nodeId.trim()
  const entityId = input.entityId.trim()

  if (!nodeId) throw new Error('[ha3d] nodeId must be a non-empty string')

  const domain = entityDomain(entityId)
  if (!domain) {
    throw new Error(`[ha3d] invalid Home Assistant entity id: "${entityId}"`)
  }
  if (!isSupportedHomeAssistantDomain(domain)) {
    throw new Error(`[ha3d] unsupported Home Assistant domain: "${domain}"`)
  }
  if (domain !== 'cover' && input.coverMotion !== undefined) {
    throw new Error('[ha3d] cover motion is only valid for cover entities')
  }
  const windowOpenAngle = normalizeWindowOpenAngle(input.windowOpenAngle, domain)
  const windowOpenMode = normalizeWindowOpenMode(input.windowOpenMode, domain)
  const doorOpenAngle = normalizeDoorOpenAngle(input.doorOpenAngle, domain)
  const channel = normalizeSwitchChannel(input.channel, domain)
  const aquariumRole = normalizeAquariumRole(input.aquariumRole, domain, channel)

  const base = {
    nodeId,
    entityId,
    domain,
    enabled: input.enabled ?? true,
    tapAction: normalizeDashboardInteractionAction(input.tapAction),
    holdAction: normalizeDashboardInteractionAction(input.holdAction),
    ...(channel === undefined ? {} : { channel }),
    ...(aquariumRole === undefined ? {} : { aquariumRole }),
    ...(windowOpenAngle === undefined ? {} : { windowOpenAngle }),
    ...(windowOpenMode === undefined ? {} : { windowOpenMode }),
    ...(doorOpenAngle === undefined ? {} : { doorOpenAngle }),
  }

  return domain === 'cover'
    ? {
        ...base,
        coverMotion: normalizeCoverMotionConfig(input.coverMotion),
      }
    : base
}

export function normalizeWindowOpenAngle(
  value: unknown,
  domain: string | null,
): number | undefined {
  if (value === undefined) return undefined
  if (domain !== 'binary_sensor') {
    throw new Error('[ha3d] windowOpenAngle is only valid for binary_sensor bindings')
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 90) {
    throw new Error('[ha3d] windowOpenAngle must be an integer from 0 to 90')
  }
  return value
}

export function normalizeSwitchChannel(
  value: unknown,
  domain: string | null,
): SwitchChannel | undefined {
  if (value === undefined) return undefined
  if (
    (value === 'left' || value === 'right') &&
    (domain === 'light' || domain === 'switch' || domain === 'input_boolean')
  )
    return value
  throw new Error(
    '[ha3d] channel must be left or right on a switch, light, or input_boolean binding',
  )
}

export function normalizeAquariumRole(
  value: unknown,
  domain: string | null,
  channel?: SwitchChannel,
): AquariumRole | undefined {
  if (value === undefined) return undefined
  const power = domain === 'switch' || domain === 'input_boolean'
  if (
    !channel &&
    ((value === 'light' && (domain === 'light' || power)) || (value === 'pump' && power))
  )
    return value
  throw new Error('[ha3d] aquarium role requires a compatible light or power entity')
}

export function switchChannelLabel(channel: SwitchChannel): string {
  return channel === 'left' ? 'Left rocker' : 'Right rocker'
}

export const supportedHomeAssistantDomains: readonly SupportedHomeAssistantDomain[] =
  SUPPORTED_DOMAINS

export function normalizeWindowOpenMode(
  value: unknown,
  domain: string | null,
): 'turn' | 'tilt' | undefined {
  if (value === undefined) return undefined
  if (domain !== 'binary_sensor' || (value !== 'turn' && value !== 'tilt')) {
    throw new Error('[ha3d] windowOpenMode must be turn or tilt on a binary_sensor binding')
  }
  return value
}

export function normalizeDoorOpenAngle(value: unknown, domain: string | null): number | undefined {
  if (value === undefined) return undefined
  if (
    domain !== 'binary_sensor' ||
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 90
  ) {
    throw new Error(
      '[ha3d] doorOpenAngle must be an integer from 0 to 90 on a binary_sensor binding',
    )
  }
  return value
}
