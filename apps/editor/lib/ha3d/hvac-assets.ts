import type { AssetInput } from '@pascal-app/core'

export const AIR_CONDITIONER_ASSET: AssetInput = {
  id: 'ha3d-wall-air-conditioner',
  name: 'Wall Air Conditioner',
  category: 'appliance',
  src: '/ha3d-assets/v1/ha3d-wall-air-conditioner.glb',
  thumbnail: '/ha3d-assets/v1/ha3d-wall-air-conditioner.svg',
  attachTo: 'wall-side',
  dimensions: [0.9, 0.295, 0.225],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['ha3d', 'climate', 'appliance'],
  functionTags: ['appliance'],
}

export const HEAT_RECOVERY_ASSET: AssetInput = {
  id: 'ha3d-heat-recovery-ventilator',
  name: 'Heat Recovery Ventilator',
  category: 'appliance',
  src: '/ha3d-assets/v1/ha3d-heat-recovery-ventilator.glb',
  thumbnail: '/ha3d-assets/v1/ha3d-heat-recovery-ventilator.svg',
  attachTo: 'wall-side',
  dimensions: [0.64, 0.67, 0.315],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['ha3d', 'ventilation', 'appliance'],
  functionTags: ['appliance'],
}

export const AIR_CONDITIONER_INDICATOR = 'ha3d-ac-indicator'
export const AIR_CONDITIONER_LOUVER = 'ha3d-ac-louver'
export const HEAT_RECOVERY_INDICATOR = 'ha3d-hrv-indicator'
export const HEAT_RECOVERY_ROTOR = 'ha3d-hrv-rotor'
