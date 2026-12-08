import type { AssetInput } from '@pascal-app/core'
import { CATALOG_ITEMS } from '@pascal-app/editor/catalog'
import { AQUARIUM_ASSET } from './aquarium'
import { HA3D_COVER_ASSETS } from './cover-assets'
import { HA3D_DEVICE_ASSETS } from './device-assets'
import { FLOOR_FAN_ASSET } from './floor-fan-asset'
import { DRIVEWAY_GATE_ASSET, WICKET_GATE_ASSET } from './gate-asset'
import { AIR_CONDITIONER_ASSET, HEAT_RECOVERY_ASSET } from './hvac-assets'
import { IRRIGATION_PUMP_ASSET } from './irrigation-pump-asset'
import { IRRIGATION_VALVE_ASSET } from './irrigation-valve-asset'
import { HA3D_LIGHTING_ASSETS } from './lighting-assets'
import { SPRINKLER_ASSET } from './sprinkler-asset'

const curated = new Map(HA3D_LIGHTING_ASSETS.map((asset) => [asset.id, asset]))
const existing = new Set(CATALOG_ITEMS.map((asset) => asset.id))

// Catalog choices change; assets already embedded in saved nodes remain untouched.
export const HA3D_CATALOG_ITEMS: AssetInput[] = [
  ...HA3D_DEVICE_ASSETS,
  AQUARIUM_ASSET,
  FLOOR_FAN_ASSET,
  AIR_CONDITIONER_ASSET,
  HEAT_RECOVERY_ASSET,
  SPRINKLER_ASSET,
  IRRIGATION_VALVE_ASSET,
  IRRIGATION_PUMP_ASSET,
  WICKET_GATE_ASSET,
  DRIVEWAY_GATE_ASSET,
  ...HA3D_COVER_ASSETS,
  ...HA3D_LIGHTING_ASSETS.filter((asset) => !existing.has(asset.id)),
  ...CATALOG_ITEMS.map((asset) =>
    asset.id === 'cabinet'
      ? { ...asset, functionTags: ['kitchen', 'furniture'], thumbnail: '/icons/kitchen.webp' }
      : (curated.get(asset.id) ?? asset),
  ),
]

export const HA3D_ITEM_TREE = [
  { slug: 'lighting', name: 'Lighting', iconUrl: '/icons/ceiling.webp', children: [] },
  { slug: 'covers', name: 'Drives & Shades', iconUrl: '/icons/window.webp', children: [] },
  {
    slug: 'electrical',
    name: 'Electrical Controls',
    iconUrl: '/icons/appliance.webp',
    children: [],
  },
  { slug: 'sensors', name: 'Sensors', iconUrl: '/icons/appliance.webp', children: [] },
  { slug: 'climate', name: 'Climate & Air', iconUrl: '/icons/appliance.webp', children: [] },
  { slug: 'irrigation', name: 'Irrigation', iconUrl: '/icons/tree.webp', children: [] },
  { slug: 'furniture', name: 'Furniture', iconUrl: '/icons/couch.webp', children: [] },
  { slug: 'appliance', name: 'Appliance', iconUrl: '/icons/appliance.webp', children: [] },
  { slug: 'kitchen', name: 'Kitchen', iconUrl: '/icons/kitchen.webp', children: [] },
  { slug: 'bathroom', name: 'Bathroom', iconUrl: '/icons/bathroom.webp', children: [] },
  { slug: 'outdoor', name: 'Outdoor', iconUrl: '/icons/tree.webp', children: [] },
]
