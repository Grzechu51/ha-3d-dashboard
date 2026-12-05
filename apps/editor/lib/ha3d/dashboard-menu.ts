import type { EntityBinding } from './entity-binding'

export type Ha3dDashboardMenuMode = 'auto' | 'lovelace'

export function linkedDashboardEntityIds(bindings: readonly EntityBinding[]) {
  return Array.from(
    new Set(bindings.filter(({ enabled }) => enabled).map(({ entityId }) => entityId)),
  )
}

export interface Ha3dJsonObject {
  readonly [key: string]: Ha3dJsonValue
}

export type Ha3dJsonValue = null | boolean | number | string | Ha3dJsonValue[] | Ha3dJsonObject

export type Ha3dLovelaceCardConfig = Ha3dJsonObject

export type Ha3dDashboardMenuConfig = Readonly<{
  mode: Ha3dDashboardMenuMode
  lovelaceCard: Ha3dLovelaceCardConfig
}>

export const DEFAULT_HA3D_LOVELACE_CARD: Ha3dLovelaceCardConfig = {
  type: 'vertical-stack',
  cards: [],
}

export const DEFAULT_HA3D_DASHBOARD_MENU: Ha3dDashboardMenuConfig = {
  mode: 'auto',
  lovelaceCard: DEFAULT_HA3D_LOVELACE_CARD,
}

function parseEntityId(value: unknown): string {
  if (typeof value !== 'string') throw new Error('[ha3d] dashboard menu entityId must be a string')
  const entityId = value.trim()
  const separator = entityId.indexOf('.')
  if (separator <= 0 || separator === entityId.length - 1) {
    throw new Error('[ha3d] dashboard menu entityId is invalid')
  }
  return entityId
}

function parseLegacyItems(raw: unknown): string[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) throw new Error('[ha3d] dashboardMenu items must be an array')
  if (raw.length > 48) throw new Error('[ha3d] dashboardMenu supports at most 48 items')

  const seen = new Set<string>()
  const entityIds: string[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('[ha3d] dashboard menu item must be an object')
    }
    const entityId = parseEntityId((entry as Record<string, unknown>).entityId)
    if (seen.has(entityId)) throw new Error('[ha3d] dashboard menu entity ids must be unique')
    seen.add(entityId)
    entityIds.push(entityId)
  }
  return entityIds
}

function parseJsonValue(value: unknown, path: string): Ha3dJsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`[ha3d] ${path} contains a non-finite number`)
    return value
  }
  if (Array.isArray(value)) {
    return value.map((entry, index) => parseJsonValue(entry, `${path}[${index}]`))
  }
  if (!value || typeof value !== 'object') {
    throw new Error(`[ha3d] ${path} contains a value that cannot be persisted`)
  }

  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) {
    throw new Error(`[ha3d] ${path} must contain plain YAML/JSON values`)
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
      key,
      parseJsonValue(entry, `${path}.${key}`),
    ]),
  )
}

export function parseHa3dLovelaceCardConfig(raw: unknown): Ha3dLovelaceCardConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('[ha3d] dashboardMenu lovelaceCard must be an object')
  }

  const parsed = parseJsonValue(raw, 'dashboardMenu.lovelaceCard')
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('[ha3d] dashboardMenu lovelaceCard must be an object')
  }

  const type = parsed.type
  if (typeof type !== 'string' || !type.trim()) {
    throw new Error('[ha3d] dashboardMenu lovelaceCard requires a card type')
  }

  return parsed
}

export function cloneHa3dLovelaceCardConfig(
  config: Ha3dLovelaceCardConfig,
): Ha3dLovelaceCardConfig {
  return parseHa3dLovelaceCardConfig(config)
}

export function buildAutomaticDashboardCard(entityIds: readonly string[]): Ha3dLovelaceCardConfig {
  const seen = new Set<string>()
  const cards: Ha3dJsonObject[] = []

  for (const rawEntityId of entityIds) {
    const entityId = parseEntityId(rawEntityId)
    if (seen.has(entityId)) continue
    seen.add(entityId)
    cards.push({
      type: 'tile',
      entity: entityId,
    })
  }

  return {
    type: 'vertical-stack',
    cards,
  }
}

export function parseHa3dDashboardMenu(raw: unknown): Ha3dDashboardMenuConfig {
  if (raw === undefined) return DEFAULT_HA3D_DASHBOARD_MENU
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('[ha3d] dashboardMenu must be an object')
  }

  const value = raw as Record<string, unknown>
  const rawMode = value.mode
  if (rawMode !== 'auto' && rawMode !== 'custom' && rawMode !== 'lovelace') {
    throw new Error('[ha3d] dashboardMenu mode must be auto or lovelace')
  }

  const lovelaceCard =
    value.lovelaceCard === undefined
      ? cloneHa3dLovelaceCardConfig(DEFAULT_HA3D_LOVELACE_CARD)
      : parseHa3dLovelaceCardConfig(value.lovelaceCard)

  if (rawMode === 'custom') {
    return {
      mode: 'lovelace',
      lovelaceCard: buildAutomaticDashboardCard(parseLegacyItems(value.items)),
    }
  }

  return {
    mode: rawMode,
    lovelaceCard,
  }
}

function jsonValueEqual(left: Ha3dJsonValue, right: Ha3dJsonValue): boolean {
  if (left === right) return true
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!(Array.isArray(left) && Array.isArray(right)) || left.length !== right.length) return false
    return left.every((entry, index) => jsonValueEqual(entry, right[index]!))
  }
  if (left && right && typeof left === 'object' && typeof right === 'object') {
    const leftEntries = Object.entries(left)
    const rightEntries = Object.entries(right)
    if (leftEntries.length !== rightEntries.length) return false
    return leftEntries.every(
      ([key, value]) =>
        Object.hasOwn(right, key) &&
        jsonValueEqual(value, (right as Record<string, Ha3dJsonValue>)[key]!),
    )
  }
  return false
}

export function dashboardMenuEqual(
  left: Ha3dDashboardMenuConfig,
  right: Ha3dDashboardMenuConfig,
): boolean {
  return left.mode === right.mode && jsonValueEqual(left.lovelaceCard, right.lovelaceCard)
}
