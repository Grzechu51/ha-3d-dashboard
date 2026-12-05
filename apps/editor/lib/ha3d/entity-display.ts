import { resolveHomeAssistantClimateState } from './climate-state'
import { resolveHomeAssistantCoverState } from './cover-state'
import {
  type EntityBinding,
  isMomentaryButtonDomain,
  isPowerToggleDomain,
  switchChannelLabel,
} from './entity-binding'
import { readFanPercentage } from './fan-state'
import type { HomeAssistantEntityState } from './home-assistant-adapter'

function stringAttribute(entity: HomeAssistantEntityState, key: string): string | null {
  const value = entity.attributes[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

function unitForEntity(entity: HomeAssistantEntityState): string {
  return (
    stringAttribute(entity, 'unit_of_measurement') ??
    stringAttribute(entity, 'temperature_unit') ??
    ''
  )
}

function withUnit(value: string | number, unit: string): string {
  return unit ? `${value} ${unit}` : String(value)
}

function binarySensorLabel(entity: HomeAssistantEntityState): string {
  const isOn = entity.state === 'on'
  const deviceClass = stringAttribute(entity, 'device_class')

  if (deviceClass === 'motion' || deviceClass === 'occupancy' || deviceClass === 'presence') {
    return isOn ? 'Detected' : 'Clear'
  }
  if (
    deviceClass === 'door' ||
    deviceClass === 'window' ||
    deviceClass === 'opening' ||
    deviceClass === 'garage_door'
  ) {
    return isOn ? 'Open' : 'Closed'
  }
  if (deviceClass === 'moisture') return isOn ? 'Wet' : 'Dry'
  if (deviceClass === 'smoke') return isOn ? 'Smoke detected' : 'Clear'
  if (deviceClass === 'connectivity') return isOn ? 'Connected' : 'Disconnected'
  return isOn ? 'On' : 'Off'
}

export function entityFriendlyName(entity: HomeAssistantEntityState): string {
  const name = entity.attributes.friendly_name
  return typeof name === 'string' && name.trim() ? name : entity.entityId
}

export function numericEntityAttribute(
  entity: HomeAssistantEntityState | undefined,
  key: string,
): number | null {
  const value = entity?.attributes[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function stringListEntityAttribute(
  entity: HomeAssistantEntityState | undefined,
  key: string,
): readonly string[] {
  const value = entity?.attributes[key]
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

export function formatSwitchRockerState(state: string | undefined): string {
  if (state === 'on') return 'On'
  if (state === 'off') return 'Off'
  if (state === 'unavailable') return 'Unavailable'
  if (state === undefined) return 'Entity missing'
  return 'Unknown'
}

export function switchRockerStatuses(
  bindings: readonly EntityBinding[],
  getState: (entityId: string) => string | undefined,
) {
  return (['left', 'right'] as const).map((channel) => {
    const binding = bindings.find((candidate) => candidate.channel === channel && candidate.enabled)
    return {
      channel,
      label: switchChannelLabel(channel),
      value: binding ? formatSwitchRockerState(getState(binding.entityId)) : 'No active binding',
    }
  })
}

export function formatHomeAssistantEntityValue(entity: HomeAssistantEntityState): string {
  const domain = entity.entityId.split('.')[0] ?? ''

  if (domain === 'climate') {
    const status = resolveHomeAssistantClimateState(entity)
    const temperature = numericEntityAttribute(entity, 'current_temperature')
    return status.available && temperature !== null
      ? `${status.label} · ${withUnit(temperature, unitForEntity(entity))}`
      : status.label
  }
  if (entity.state === 'unavailable') return entity.state
  if (isMomentaryButtonDomain(domain)) {
    if (entity.state === 'unknown') return 'Never pressed'
    const lastPressed = new Date(entity.state)
    return Number.isFinite(lastPressed.getTime())
      ? `Last press ${lastPressed.toLocaleTimeString()}`
      : entity.state
  }
  if (entity.state === 'unknown') return entity.state
  if (domain === 'cover') {
    const cover = resolveHomeAssistantCoverState(entity)
    return [
      cover.state,
      ...(cover.position === null ? [] : [`${Math.round(cover.position * 100)}%`]),
      ...(cover.tilt === null ? [] : [`tilt ${Math.round(cover.tilt * 100)}%`]),
    ].join(' · ')
  }
  if (domain === 'binary_sensor') {
    return entity.state === 'on' || entity.state === 'off' ? binarySensorLabel(entity) : 'unknown'
  }
  if (isPowerToggleDomain(domain)) {
    if (domain === 'fan' && entity.state === 'on') {
      const percentage = readFanPercentage(entity)
      if (percentage !== null) return `On · ${percentage}%`
    }
    if (entity.state === 'on') return 'On'
    if (entity.state === 'off') return 'Off'
  }
  return withUnit(entity.state, unitForEntity(entity))
}

export function formatHomeAssistantEntityDetail(entity: HomeAssistantEntityState): string | null {
  const domain = entity.entityId.split('.')[0] ?? ''
  if (domain !== 'climate' || !resolveHomeAssistantClimateState(entity).available) {
    return null
  }

  const targetTemperature = numericEntityAttribute(entity, 'temperature')
  if (targetTemperature === null) return entity.state

  return `Target ${withUnit(targetTemperature, unitForEntity(entity))} · ${entity.state}`
}
