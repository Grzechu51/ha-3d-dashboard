import type { AssetInput } from '@pascal-app/core'

export const IRRIGATION_VALVE_ASSET: AssetInput = {
  id: 'ha3d-irrigation-solenoid-valve',
  name: 'Irrigation Solenoid Valve',
  category: 'outdoor',
  src: '/ha3d-assets/v1/ha3d-irrigation-solenoid-valve.glb',
  thumbnail: '/ha3d-assets/v1/ha3d-irrigation-solenoid-valve.svg',
  dimensions: [0.42, 0.277, 0.19],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['ha3d', 'outdoor', 'irrigation'],
  functionTags: ['irrigation', 'outdoor'],
}

export const IRRIGATION_VALVE_INDICATOR = 'ha3d-irrigation-valve-indicator'
