import type { AssetInput } from '@pascal-app/core'
import type { Object3D } from 'three'

export const WICKET_GATE_ASSET: AssetInput = {
  id: 'ha3d-wicket-gate',
  name: 'Wicket Gate',
  category: 'outdoor',
  src: '/ha3d-assets/v1/wicket-gate.glb',
  thumbnail: '/ha3d-assets/v1/wicket-gate.svg',
  dimensions: [1.2, 1.6, 0.16],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['gate', 'outdoor', 'ha3d', 'soft-premium'],
  functionTags: ['outdoor'],
}

export function isWicketGate(node: { type: string; asset?: { id?: string } } | undefined) {
  return node?.type === 'item' && node.asset?.id === WICKET_GATE_ASSET.id
}

export function poseWicketGate(root: Object3D | undefined, fraction: number) {
  const leaf = root?.getObjectByName('ha3d-wicket-leaf')
  if (leaf) leaf.rotation.y = (-fraction * Math.PI) / 2
  return leaf
}

export const DRIVEWAY_GATE_ASSET: AssetInput = {
  id: 'ha3d-sliding-driveway-gate',
  name: 'Sliding Driveway Gate',
  category: 'outdoor',
  src: '/ha3d-assets/v1/ha3d-sliding-driveway-gate.glb',
  thumbnail: '/ha3d-assets/v1/ha3d-sliding-driveway-gate.svg',
  dimensions: [7.6, 1.68, 0.32],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['gate', 'driveway', 'outdoor', 'ha3d'],
  functionTags: ['outdoor'],
}

export const DRIVEWAY_GATE_LEAF = 'ha3d-driveway-gate-leaf'
export const DRIVEWAY_GATE_TRAVEL = 3.65

export function isDrivewayGate(node: Parameters<typeof isWicketGate>[0]) {
  return node?.type === 'item' && node.asset?.id === DRIVEWAY_GATE_ASSET.id
}

export function poseDrivewayGate(root: Object3D | undefined, fraction: number) {
  const leaf = root?.getObjectByName(DRIVEWAY_GATE_LEAF)
  if (leaf) leaf.position.x = fraction * DRIVEWAY_GATE_TRAVEL
  return leaf
}
