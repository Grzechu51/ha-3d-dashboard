import type { AssetInput } from '@pascal-app/core'

export const IRRIGATION_PUMP_ASSET: AssetInput = {
  id: 'ha3d-irrigation-pump',
  name: 'Irrigation Pump',
  category: 'outdoor',
  src: '/ha3d-assets/v1/ha3d-irrigation-pump.glb',
  thumbnail: '/ha3d-assets/v1/ha3d-irrigation-pump.svg',
  dimensions: [0.5, 0.295, 0.23],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['ha3d', 'outdoor', 'irrigation'],
  functionTags: ['irrigation', 'outdoor'],
}

export const IRRIGATION_PUMP_INDICATOR = 'ha3d-irrigation-pump-indicator'
export const IRRIGATION_PUMP_ROTOR = 'ha3d-irrigation-pump-rotor'
export const IRRIGATION_PUMP_ROTOR_RADIANS_PER_SECOND = Math.PI * 2.4
