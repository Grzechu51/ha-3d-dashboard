import type { AssetInput } from '@pascal-app/core'

export const FLOOR_FAN_ASSET: AssetInput = {
  id: 'ha3d-floor-fan',
  name: 'Floor Fan',
  category: 'appliance',
  src: '/ha3d-assets/v1/ha3d-floor-fan.glb',
  thumbnail: '/ha3d-assets/v1/ha3d-floor-fan.svg',
  dimensions: [0.365, 0.55, 0.54],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['ha3d', 'fan', 'appliance'],
  functionTags: ['appliance'],
}

export const FLOOR_FAN_INDICATOR = 'ha3d-floor-fan-indicator'
export const FLOOR_FAN_ROTOR = 'ha3d-floor-fan-rotor'
