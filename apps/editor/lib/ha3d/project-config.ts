import type { ViewerPresentationConfiguration } from '@pascal-app/viewer'
import {
  buildAutomaticDashboardCard,
  cloneHa3dLovelaceCardConfig,
  DEFAULT_HA3D_DASHBOARD_MENU,
  dashboardMenuEqual,
  type Ha3dDashboardMenuConfig,
  type Ha3dLovelaceCardConfig,
  parseHa3dDashboardMenu,
  parseHa3dLovelaceCardConfig,
} from './dashboard-menu'
import {
  createEntityBinding,
  type EntityBinding,
  entityDomain,
  normalizeAquariumRole,
  normalizeCoverMotionConfig,
  normalizeDashboardInteractionAction,
  normalizeDoorOpenAngle,
  normalizeSwitchChannel,
  normalizeWindowOpenAngle,
  normalizeWindowOpenMode,
  type SupportedHomeAssistantDomain,
  type SwitchChannel,
} from './entity-binding'

export const HA3D_PROJECT_CONFIG_VERSION = 1 as const

export type Ha3dStructureMappings = Readonly<{
  floors: readonly Readonly<{ floorId: string; levelNodeId: string }>[]
  areas: readonly Readonly<{ areaId: string; zoneNodeId: string }>[]
}>

export type Ha3dProjectConfig = Readonly<{
  version: typeof HA3D_PROJECT_CONFIG_VERSION
  bindings: readonly EntityBinding[]
  structureMappings: Ha3dStructureMappings
  dashboardMenu: Ha3dDashboardMenuConfig
}>

const listeners = new Set<() => void>()

let snapshot: Ha3dProjectConfig = {
  version: HA3D_PROJECT_CONFIG_VERSION,
  bindings: [],
  structureMappings: { floors: [], areas: [] },
  dashboardMenu: DEFAULT_HA3D_DASHBOARD_MENU,
}

function bindingKey(
  binding: Pick<EntityBinding, 'nodeId' | 'domain' | 'channel' | 'aquariumRole'>,
): string {
  return `${binding.nodeId}\u0000${binding.channel ?? (binding.aquariumRole ? `aquarium:${binding.aquariumRole}` : binding.domain)}`
}

function coverMotionEqual(left: EntityBinding, right: EntityBinding): boolean {
  if (left.coverMotion === undefined || right.coverMotion === undefined) {
    return left.coverMotion === right.coverMotion
  }
  return (
    left.coverMotion.axis === right.coverMotion.axis &&
    left.coverMotion.openOffsetMeters === right.coverMotion.openOffsetMeters &&
    left.coverMotion.durationMs === right.coverMotion.durationMs
  )
}

function bindingsEqual(left: EntityBinding, right: EntityBinding): boolean {
  return (
    left.nodeId === right.nodeId &&
    left.entityId === right.entityId &&
    left.domain === right.domain &&
    left.channel === right.channel &&
    left.aquariumRole === right.aquariumRole &&
    left.enabled === right.enabled &&
    left.tapAction === right.tapAction &&
    left.holdAction === right.holdAction &&
    left.windowOpenAngle === right.windowOpenAngle &&
    left.windowOpenMode === right.windowOpenMode &&
    left.doorOpenAngle === right.doorOpenAngle &&
    coverMotionEqual(left, right)
  )
}

function cloneBinding(binding: EntityBinding): EntityBinding {
  return binding.coverMotion
    ? {
        ...binding,
        coverMotion: { ...binding.coverMotion },
      }
    : { ...binding }
}

function cloneDashboardMenu(menu: Ha3dDashboardMenuConfig): Ha3dDashboardMenuConfig {
  return {
    mode: menu.mode,
    lovelaceCard: cloneHa3dLovelaceCardConfig(menu.lovelaceCard),
  }
}

function sortBindings(bindings: readonly EntityBinding[]): EntityBinding[] {
  return [...bindings].sort(
    (left, right) =>
      left.nodeId.localeCompare(right.nodeId) ||
      (left.channel ?? '').localeCompare(right.channel ?? '') ||
      (left.aquariumRole ?? '').localeCompare(right.aquariumRole ?? '') ||
      left.domain.localeCompare(right.domain) ||
      left.entityId.localeCompare(right.entityId),
  )
}

function parseStructureMappings(raw: unknown): Ha3dStructureMappings {
  if (raw === undefined) return { floors: [], areas: [] }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('[ha3d] structureMappings must be an object')
  }
  const value = raw as Record<string, unknown>
  if (!Array.isArray(value.floors) || !Array.isArray(value.areas)) {
    throw new Error('[ha3d] structureMappings floors and areas must be arrays')
  }

  const floors = value.floors.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('[ha3d] floor mapping must be an object')
    }
    const mapping = entry as Record<string, unknown>
    if (
      typeof mapping.floorId !== 'string' ||
      !mapping.floorId.trim() ||
      typeof mapping.levelNodeId !== 'string' ||
      !mapping.levelNodeId.trim()
    ) {
      throw new Error('[ha3d] floor mapping ids must be strings')
    }
    return { floorId: mapping.floorId, levelNodeId: mapping.levelNodeId }
  })
  const areas = value.areas.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('[ha3d] area mapping must be an object')
    }
    const mapping = entry as Record<string, unknown>
    if (
      typeof mapping.areaId !== 'string' ||
      !mapping.areaId.trim() ||
      typeof mapping.zoneNodeId !== 'string' ||
      !mapping.zoneNodeId.trim()
    ) {
      throw new Error('[ha3d] area mapping ids must be strings')
    }
    return { areaId: mapping.areaId, zoneNodeId: mapping.zoneNodeId }
  })

  const floorIds = new Set<string>()
  const levelNodeIds = new Set<string>()
  for (const mapping of floors) {
    if (floorIds.has(mapping.floorId) || levelNodeIds.has(mapping.levelNodeId)) {
      throw new Error('[ha3d] floor mappings must be one-to-one')
    }
    floorIds.add(mapping.floorId)
    levelNodeIds.add(mapping.levelNodeId)
  }

  const areaIds = new Set<string>()
  const zoneNodeIds = new Set<string>()
  for (const mapping of areas) {
    if (areaIds.has(mapping.areaId) || zoneNodeIds.has(mapping.zoneNodeId)) {
      throw new Error('[ha3d] area mappings must be one-to-one')
    }
    areaIds.add(mapping.areaId)
    zoneNodeIds.add(mapping.zoneNodeId)
  }

  return { floors, areas }
}

function publish(
  bindings: readonly EntityBinding[],
  structureMappings: Ha3dStructureMappings = snapshot.structureMappings,
  dashboardMenu: Ha3dDashboardMenuConfig = snapshot.dashboardMenu,
): void {
  snapshot = {
    version: HA3D_PROJECT_CONFIG_VERSION,
    bindings: sortBindings(bindings).map(cloneBinding),
    structureMappings,
    dashboardMenu: cloneDashboardMenu(dashboardMenu),
  }
  for (const listener of listeners) listener()
}

function parsePersistedBinding(raw: unknown): EntityBinding {
  if (!raw || typeof raw !== 'object') throw new Error('[ha3d] binding must be an object')
  const record = raw as Record<string, unknown>
  if (typeof record.nodeId !== 'string' || typeof record.entityId !== 'string') {
    throw new Error('[ha3d] binding nodeId and entityId must be strings')
  }
  if (record.enabled !== undefined && typeof record.enabled !== 'boolean') {
    throw new Error('[ha3d] binding enabled must be a boolean')
  }

  const domain = entityDomain(record.entityId.trim())
  if (domain !== 'cover' && record.coverMotion !== undefined) {
    throw new Error('[ha3d] persisted cover motion belongs to a non-cover entity')
  }

  const binding = createEntityBinding({
    nodeId: record.nodeId,
    entityId: record.entityId,
    enabled: record.enabled as boolean | undefined,
    tapAction: normalizeDashboardInteractionAction(record.tapAction),
    holdAction: normalizeDashboardInteractionAction(record.holdAction),
    channel: normalizeSwitchChannel(record.channel, domain),
    aquariumRole: normalizeAquariumRole(
      record.aquariumRole,
      domain,
      normalizeSwitchChannel(record.channel, domain),
    ),
    coverMotion: domain === 'cover' ? normalizeCoverMotionConfig(record.coverMotion) : undefined,
    windowOpenAngle: normalizeWindowOpenAngle(record.windowOpenAngle, domain),
    windowOpenMode: normalizeWindowOpenMode(record.windowOpenMode, domain),
    doorOpenAngle: normalizeDoorOpenAngle(record.doorOpenAngle, domain),
  })
  if (record.domain !== undefined && record.domain !== binding.domain) {
    throw new Error('[ha3d] persisted binding domain does not match entity id')
  }
  return binding
}

export function parseHa3dProjectConfig(raw: unknown): Ha3dProjectConfig {
  if (!raw || typeof raw !== 'object') throw new Error('[ha3d] project config must be an object')
  const record = raw as Record<string, unknown>
  if (record.version !== HA3D_PROJECT_CONFIG_VERSION) {
    throw new Error('[ha3d] unsupported project config version')
  }
  if (!Array.isArray(record.bindings)) throw new Error('[ha3d] project bindings must be an array')

  const byKey = new Map<string, EntityBinding>()
  for (const value of record.bindings) {
    const binding = parsePersistedBinding(value)
    byKey.set(bindingKey(binding), binding)
  }
  return {
    version: HA3D_PROJECT_CONFIG_VERSION,
    bindings: sortBindings(Array.from(byKey.values())),
    structureMappings: parseStructureMappings(record.structureMappings),
    dashboardMenu: parseHa3dDashboardMenu(record.dashboardMenu),
  }
}

export function getHa3dProjectConfigSnapshot(): Ha3dProjectConfig {
  return snapshot
}

export function subscribeHa3dProjectConfig(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function upsertEntityBinding(binding: EntityBinding, replace?: EntityBinding): void {
  const key = bindingKey(binding)
  const displaced = snapshot.bindings.filter(
    (candidate) =>
      bindingKey(candidate) === key ||
      (replace !== undefined &&
        candidate.nodeId === binding.nodeId &&
        bindingKey(candidate) === bindingKey(replace)),
  )
  if (displaced.length === 1 && bindingsEqual(displaced[0]!, binding)) return

  publish([...snapshot.bindings.filter((candidate) => !displaced.includes(candidate)), binding])
}

export function copyEntityBindings(copies: ReadonlyMap<string, string>) {
  const additions = snapshot.bindings.flatMap((binding) => {
    const nodeId = copies.get(binding.nodeId)
    if (!nodeId) return []
    const copy = { ...binding, nodeId }
    return snapshot.bindings.some((binding) => bindingKey(binding) === bindingKey(copy))
      ? []
      : [copy]
  })
  if (additions.length) publish([...snapshot.bindings, ...additions])
}

export function removeEntityBinding(
  nodeId: string,
  domain: SupportedHomeAssistantDomain,
  channel?: SwitchChannel,
  aquariumRole?: EntityBinding['aquariumRole'],
): void {
  const key = bindingKey({ nodeId, domain, channel, aquariumRole })
  const next = snapshot.bindings.filter((binding) => bindingKey(binding) !== key)
  if (next.length === snapshot.bindings.length) return
  publish(next)
}

export function setDashboardMenuMode(mode: Ha3dDashboardMenuConfig['mode']): void {
  if (snapshot.dashboardMenu.mode === mode) return

  const cards = snapshot.dashboardMenu.lovelaceCard.cards
  const shouldSeedEditableCards =
    mode === 'lovelace' &&
    snapshot.dashboardMenu.lovelaceCard.type === 'vertical-stack' &&
    Array.isArray(cards) &&
    cards.length === 0

  publish(snapshot.bindings, snapshot.structureMappings, {
    ...snapshot.dashboardMenu,
    mode,
    lovelaceCard: shouldSeedEditableCards
      ? buildAutomaticDashboardCard(
          snapshot.bindings.filter((binding) => binding.enabled).map((binding) => binding.entityId),
        )
      : snapshot.dashboardMenu.lovelaceCard,
  })
}

export function setDashboardLovelaceCard(config: Ha3dLovelaceCardConfig): void {
  const lovelaceCard = parseHa3dLovelaceCardConfig(config)
  const next: Ha3dDashboardMenuConfig = {
    ...snapshot.dashboardMenu,
    mode: 'lovelace',
    lovelaceCard,
  }
  if (dashboardMenuEqual(snapshot.dashboardMenu, next)) return
  publish(snapshot.bindings, snapshot.structureMappings, next)
}

export function upsertFloorStructureMapping(floorId: string, levelNodeId: string): void {
  if (!floorId || !levelNodeId) throw new Error('[ha3d] floor mapping ids must not be empty')
  const current = snapshot.structureMappings.floors.find((mapping) => mapping.floorId === floorId)
  if (current?.levelNodeId === levelNodeId) return
  const floors = [
    ...snapshot.structureMappings.floors.filter(
      (mapping) => mapping.floorId !== floorId && mapping.levelNodeId !== levelNodeId,
    ),
    { floorId, levelNodeId },
  ]
  publish(snapshot.bindings, { ...snapshot.structureMappings, floors })
}

export function upsertAreaStructureMapping(areaId: string, zoneNodeId: string): void {
  if (!areaId || !zoneNodeId) throw new Error('[ha3d] area mapping ids must not be empty')
  const current = snapshot.structureMappings.areas.find((mapping) => mapping.areaId === areaId)
  if (current?.zoneNodeId === zoneNodeId) return
  const areas = [
    ...snapshot.structureMappings.areas.filter(
      (mapping) => mapping.areaId !== areaId && mapping.zoneNodeId !== zoneNodeId,
    ),
    { areaId, zoneNodeId },
  ]
  publish(snapshot.bindings, { ...snapshot.structureMappings, areas })
}

export function removeFloorStructureMapping(floorId: string): void {
  const floors = snapshot.structureMappings.floors.filter((mapping) => mapping.floorId !== floorId)
  if (floors.length === snapshot.structureMappings.floors.length) return
  publish(snapshot.bindings, { ...snapshot.structureMappings, floors })
}

export function removeAreaStructureMapping(areaId: string): void {
  const areas = snapshot.structureMappings.areas.filter((mapping) => mapping.areaId !== areaId)
  if (areas.length === snapshot.structureMappings.areas.length) return
  publish(snapshot.bindings, { ...snapshot.structureMappings, areas })
}

export function resetHa3dProjectConfig(): void {
  if (
    snapshot.bindings.length === 0 &&
    snapshot.structureMappings.floors.length === 0 &&
    snapshot.structureMappings.areas.length === 0 &&
    dashboardMenuEqual(snapshot.dashboardMenu, DEFAULT_HA3D_DASHBOARD_MENU)
  ) {
    return
  }
  publish([], { floors: [], areas: [] }, DEFAULT_HA3D_DASHBOARD_MENU)
}

export const ha3dProjectConfiguration: ViewerPresentationConfiguration = {
  getSnapshot: () => ({
    version: HA3D_PROJECT_CONFIG_VERSION,
    bindings: snapshot.bindings.map(cloneBinding),
    structureMappings: snapshot.structureMappings,
    dashboardMenu: cloneDashboardMenu(snapshot.dashboardMenu),
  }),
  restore: (raw) => {
    const restored = parseHa3dProjectConfig(raw)
    publish(restored.bindings, restored.structureMappings, restored.dashboardMenu)
  },
  reset: resetHa3dProjectConfig,
  subscribe: subscribeHa3dProjectConfig,
}
