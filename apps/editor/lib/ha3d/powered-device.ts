import type { Airflow } from './airflow'
import { type ClimateAction, resolveHomeAssistantClimateState } from './climate-state'
import type { EntityBinding } from './entity-binding'
import { readFanPercentage } from './fan-state'
import { FLOOR_FAN_ASSET, FLOOR_FAN_INDICATOR, FLOOR_FAN_ROTOR } from './floor-fan-asset'
import type { HomeAssistantEntityState } from './home-assistant-adapter'
import {
  AIR_CONDITIONER_ASSET,
  AIR_CONDITIONER_INDICATOR,
  AIR_CONDITIONER_LOUVER,
  HEAT_RECOVERY_ASSET,
  HEAT_RECOVERY_INDICATOR,
  HEAT_RECOVERY_ROTOR,
} from './hvac-assets'
import { isIrrigationPowerDomain } from './irrigation'
import {
  IRRIGATION_PUMP_ASSET,
  IRRIGATION_PUMP_INDICATOR,
  IRRIGATION_PUMP_ROTOR,
  IRRIGATION_PUMP_ROTOR_RADIANS_PER_SECOND,
} from './irrigation-pump-asset'
import { IRRIGATION_VALVE_ASSET, IRRIGATION_VALVE_INDICATOR } from './irrigation-valve-asset'

export type PoweredDeviceKind = 'valve' | 'pump' | 'fan' | 'airConditioner' | 'ventilation'
export type DevicePowerState = 'on' | 'off' | 'unavailable'
export type DeviceIndicatorState = DevicePowerState | 'idle' | 'cooling' | 'heating'

export const POWERED_DEVICES: Record<
  PoweredDeviceKind,
  {
    name: string
    statusTitle: string
    indicator: string
    rotor?: string
    louver?: string
    labels: Record<DevicePowerState, string>
  }
> = {
  valve: {
    name: 'Irrigation valve',
    statusTitle: 'Valve status',
    indicator: IRRIGATION_VALVE_INDICATOR,
    labels: { on: 'Open', off: 'Closed', unavailable: 'Unavailable' },
  },
  pump: {
    name: 'Irrigation pump',
    statusTitle: 'Pump status',
    indicator: IRRIGATION_PUMP_INDICATOR,
    rotor: IRRIGATION_PUMP_ROTOR,
    labels: { on: 'Running', off: 'Stopped', unavailable: 'Unavailable' },
  },
  fan: {
    name: 'Floor fan',
    statusTitle: 'Fan status',
    indicator: FLOOR_FAN_INDICATOR,
    rotor: FLOOR_FAN_ROTOR,
    labels: { on: 'Running', off: 'Stopped', unavailable: 'Unavailable' },
  },
  airConditioner: {
    name: 'Wall air conditioner',
    statusTitle: 'Air conditioner status',
    indicator: AIR_CONDITIONER_INDICATOR,
    louver: AIR_CONDITIONER_LOUVER,
    labels: { on: 'Running', off: 'Off', unavailable: 'Unavailable' },
  },
  ventilation: {
    name: 'Heat recovery ventilator',
    statusTitle: 'Ventilation status',
    indicator: HEAT_RECOVERY_INDICATOR,
    rotor: HEAT_RECOVERY_ROTOR,
    labels: { on: 'Ventilating', off: 'Stopped', unavailable: 'Unavailable' },
  },
}

export const DEVICE_POWER_COLORS: Record<DeviceIndicatorState, string> = {
  on: '#52e1b4',
  off: '#f0716e',
  unavailable: '#eab257',
  idle: '#8ba5bb',
  cooling: '#65d9ff',
  heating: '#ffad87',
}

export function poweredDeviceKind(assetId: string | undefined): PoweredDeviceKind | undefined {
  if (assetId === IRRIGATION_VALVE_ASSET.id) return 'valve'
  if (assetId === IRRIGATION_PUMP_ASSET.id) return 'pump'
  if (assetId === FLOOR_FAN_ASSET.id) return 'fan'
  if (assetId === AIR_CONDITIONER_ASSET.id) return 'airConditioner'
  if (assetId === HEAT_RECOVERY_ASSET.id) return 'ventilation'
}

export function poweredDeviceKindForNode(node: unknown) {
  const item = node as { type?: string; asset?: { id?: string } } | undefined
  return item?.type === 'item' ? poweredDeviceKind(item.asset?.id) : undefined
}

export function isPoweredDeviceDomain(kind: PoweredDeviceKind, domain: string | null) {
  if (kind === 'airConditioner') return domain === 'climate'
  if (kind === 'fan' || kind === 'ventilation') return domain === 'fan'
  return isIrrigationPowerDomain(domain)
}

export function isPoweredDeviceBinding(kind: PoweredDeviceKind, binding: EntityBinding) {
  return binding.enabled && !binding.channel && isPoweredDeviceDomain(kind, binding.domain)
}

export function devicePowerState(states: readonly (string | undefined)[]): DevicePowerState {
  if (states.includes('on')) return 'on'
  if (states.length && states.every((state) => state === 'off')) return 'off'
  return 'unavailable'
}

type DeviceEntity = Pick<HomeAssistantEntityState, 'state' | 'attributes'>

const climateIndicator: Record<ClimateAction, DeviceIndicatorState> = {
  cooling: 'cooling',
  heating: 'heating',
  drying: 'on',
  fan: 'on',
  idle: 'idle',
  preheating: 'idle',
  defrosting: 'idle',
  off: 'off',
}

const climateAirflow: Partial<Record<ClimateAction, Airflow['tone']>> = {
  cooling: 'cool',
  heating: 'warm',
  drying: 'neutral',
  fan: 'neutral',
}

export function advanceLouverAngle(current: number, target: number, delta: number) {
  const maxStep = Math.min(0.1, delta) * 3.2
  return current + Math.max(-maxStep, Math.min(maxStep, target - current))
}

export function poweredDeviceStatus(
  kind: PoweredDeviceKind,
  entities: readonly (DeviceEntity | undefined)[],
) {
  if (kind === 'airConditioner') {
    const { available, action, label } = resolveHomeAssistantClimateState(entities[0])
    const state = !available ? 'unavailable' : action ? climateIndicator[action] : 'idle'
    const tone = action && climateAirflow[action]
    return {
      state,
      label,
      color: DEVICE_POWER_COLORS[state],
      radiansPerSecond: 0,
      louverRadians: tone ? -Math.PI / 4 : 0,
      airflow: tone ? { strength: 1, tone } : null,
    }
  }
  const state = devicePowerState(entities.map((entity) => entity?.state))
  const active = state === 'on'
  const fanDriven = kind === 'fan' || kind === 'ventilation'
  const percentage =
    active && fanDriven
      ? readFanPercentage(entities.find((entity) => entity?.state === 'on'))
      : null
  const label = POWERED_DEVICES[kind].labels[state]
  const airflowStrength = active && fanDriven ? (percentage ?? 45) / 100 : 0
  const airflow: Airflow | null =
    airflowStrength > 0 ? { strength: airflowStrength, tone: 'neutral' } : null
  const radiansPerSecond =
    active && kind === 'pump'
      ? IRRIGATION_PUMP_ROTOR_RADIANS_PER_SECOND
      : Math.PI * 10 * airflowStrength
  return {
    state,
    label: percentage === null ? label : `${label} · ${percentage}%`,
    color: DEVICE_POWER_COLORS[state],
    radiansPerSecond,
    louverRadians: 0,
    airflow,
  }
}
