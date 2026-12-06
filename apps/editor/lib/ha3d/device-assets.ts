import type { AssetInput } from '@pascal-app/core'
import { AQUARIUM_ASSET } from './aquarium'
import { entityDomain, isSupportedHomeAssistantDomain } from './entity-binding'
import { DRIVEWAY_GATE_ASSET } from './gate-asset'
import type { HomeAssistantEntityState } from './home-assistant-adapter'
import { isIrrigationPowerDomain } from './irrigation'
import { isPoweredDeviceDomain, poweredDeviceKind } from './powered-device'
import { SPRINKLER_ASSET } from './sprinkler-asset'

export const STANDARD_OUTLET_ASSET_ID = 'ha3d-standard-outlet'
export const DOUBLE_WALL_SWITCH_ASSET_ID = 'ha3d-double-wall-switch'
export const SOIL_MOISTURE_ASSET_ID = 'ha3d-soil-moisture-sensor'
export const RAIN_SENSOR_ASSET_ID = 'ha3d-rain-sensor'
const TOUCH_PANEL_ASSET_ID = 'ha3d-wall-touch-panel'

const devices: Record<
  string,
  {
    name: string
    dimensions: [number, number, number]
    attachTo?: 'wall-side' | 'ceiling'
    domains: readonly string[]
    deviceClasses?: readonly string[]
    outdoor?: true
  }
> = {
  'ha3d-knx-push-button': {
    name: 'KNX Push Button',
    dimensions: [0.086, 0.086, 0.023],
    attachTo: 'wall-side',
    domains: ['button', 'input_button'],
  },
  [TOUCH_PANEL_ASSET_ID]: {
    name: 'Wall Touch Panel',
    dimensions: [0.16, 0.095, 0.023],
    attachTo: 'wall-side',
    domains: [
      'light',
      'switch',
      'input_boolean',
      'climate',
      'sensor',
      'binary_sensor',
      'button',
      'input_button',
    ],
  },
  [STANDARD_OUTLET_ASSET_ID]: {
    name: 'Standard Outlet',
    dimensions: [0.09, 0.09, 0.024],
    attachTo: 'wall-side',
    domains: [],
  },
  [DOUBLE_WALL_SWITCH_ASSET_ID]: {
    name: 'Double Wall Switch',
    dimensions: [0.086, 0.086, 0.022],
    attachTo: 'wall-side',
    domains: ['switch', 'light', 'input_boolean'],
  },
  'ha3d-smart-outlet': {
    name: 'Smart Outlet',
    dimensions: [0.09, 0.09, 0.038],
    attachTo: 'wall-side',
    domains: ['switch', 'input_boolean'],
  },
  'ha3d-wall-switch': {
    name: 'Wall Switch',
    dimensions: [0.086, 0.086, 0.022],
    attachTo: 'wall-side',
    domains: ['switch', 'light', 'input_boolean'],
  },
  'ha3d-pir-sensor': {
    name: 'PIR Motion Sensor',
    dimensions: [0.064, 0.098, 0.045],
    attachTo: 'wall-side',
    domains: ['binary_sensor'],
    deviceClasses: ['motion', 'occupancy', 'presence'],
  },
  'ha3d-temperature-sensor': {
    name: 'Temperature Sensor',
    dimensions: [0.072, 0.063, 0.025],
    attachTo: 'wall-side',
    domains: ['sensor'],
    deviceClasses: ['temperature'],
  },
  'ha3d-leak-sensor': {
    name: 'Water Leak Sensor',
    dimensions: [0.065, 0.022, 0.065],
    domains: ['binary_sensor'],
    deviceClasses: ['moisture'],
  },
  'ha3d-contact-sensor': {
    name: 'Opening Contact Sensor',
    dimensions: [0.045, 0.064, 0.021],
    attachTo: 'wall-side',
    domains: ['binary_sensor'],
    deviceClasses: ['door', 'window', 'opening', 'garage_door'],
  },
  'ha3d-smoke-detector': {
    name: 'Smoke Detector',
    dimensions: [0.116, 0.038, 0.116],
    attachTo: 'ceiling',
    domains: ['binary_sensor'],
    deviceClasses: ['smoke'],
  },
  'ha3d-wall-thermostat': {
    name: 'Wall Thermostat',
    dimensions: [0.09, 0.09, 0.029],
    attachTo: 'wall-side',
    domains: ['climate'],
  },
  [SOIL_MOISTURE_ASSET_ID]: {
    name: 'Soil Moisture Sensor',
    dimensions: [0.092, 0.22, 0.062],
    domains: ['sensor'],
    deviceClasses: ['moisture'],
    outdoor: true,
  },
  [RAIN_SENSOR_ASSET_ID]: {
    name: 'Rain Sensor',
    dimensions: [0.17, 0.23, 0.145],
    domains: ['binary_sensor'],
    deviceClasses: ['moisture'],
    outdoor: true,
  },
}

export const HA3D_DEVICE_ASSETS: AssetInput[] = Object.entries(devices).map(
  ([id, { name, dimensions, attachTo, outdoor, domains }]) => ({
    id,
    name,
    category: outdoor ? 'outdoor' : 'appliance',
    src: `/ha3d-assets/v1/${id}.glb`,
    thumbnail: `/ha3d-assets/v1/${id}.svg`,
    dimensions,
    attachTo,
    offset: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    source: 'library',
    tags: ['ha3d', outdoor ? 'outdoor' : 'electrical'],
    functionTags: [
      domains.length && domains.every((domain) => domain === 'sensor' || domain === 'binary_sensor')
        ? 'sensors'
        : 'electrical',
      ...(outdoor ? ['outdoor'] : []),
    ],
  }),
)

export function isDeviceEntityCompatible(
  assetId: string | undefined,
  entity: HomeAssistantEntityState,
) {
  const domain = entityDomain(entity.entityId)
  if (assetId === AQUARIUM_ASSET.id)
    return domain === 'light' || domain === 'switch' || domain === 'input_boolean'
  if (assetId === DRIVEWAY_GATE_ASSET.id) {
    return (
      domain === 'cover' ||
      (domain === 'binary_sensor' &&
        ['door', 'garage_door', 'opening'].includes(String(entity.attributes.device_class)))
    )
  }
  if (assetId === SPRINKLER_ASSET.id) return isIrrigationPowerDomain(domain)
  const poweredKind = poweredDeviceKind(assetId)
  if (poweredKind) return isPoweredDeviceDomain(poweredKind, domain)
  if (!assetId || !Object.hasOwn(devices, assetId)) return true
  const { domains, deviceClasses } = devices[assetId]!
  if (!domain || !domains.includes(domain)) return false
  const deviceClass = entity.attributes.device_class
  return !deviceClasses || (typeof deviceClass === 'string' && deviceClasses.includes(deviceClass))
}

export function preferredDeviceEntityDomain(assetId: string | undefined) {
  const kind = poweredDeviceKind(assetId)
  const domain =
    kind === 'airConditioner'
      ? 'climate'
      : kind === 'fan' || kind === 'ventilation'
        ? 'fan'
        : kind || assetId === SPRINKLER_ASSET.id
          ? 'switch'
          : assetId
            ? devices[assetId]?.domains[0]
            : undefined
  return domain && isSupportedHomeAssistantDomain(domain) ? domain : ''
}

export function isTouchPanelNode(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false
  const item = node as { type?: unknown; asset?: { id?: unknown } }
  return item.type === 'item' && item.asset?.id === TOUCH_PANEL_ASSET_ID
}
