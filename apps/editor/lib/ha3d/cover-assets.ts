import type { AssetInput } from '@pascal-app/core'

export type CoverAssetKind = 'roller' | 'venetian' | 'shutter' | 'facade' | 'curtain'

export function coverWindowId(node: { metadata?: unknown } | undefined): string | undefined {
  const metadata = node?.metadata
  if (!metadata || typeof metadata !== 'object' || !('ha3dCoverWindowId' in metadata)) return
  return typeof metadata.ha3dCoverWindowId === 'string' ? metadata.ha3dCoverWindowId : undefined
}

export const COVER_SLAT_LAYOUTS = {
  venetian: {
    count: 32,
    top: 1.47,
    pitch: 0.045,
    thickness: 0.004,
    depth: 0.052,
    stackPitch: 0.0045,
  },
  facade: { count: 20, top: 1.43, pitch: 0.07, thickness: 0.006, depth: 0.085, stackPitch: 0.007 },
} as const

export function coverAssetKind(id: string | undefined): CoverAssetKind | null {
  if (id === 'ha3d-roller-blind') return 'roller'
  if (id === 'ha3d-venetian-blind') return 'venetian'
  if (id === 'ha3d-roller-shutter') return 'shutter'
  if (id === 'ha3d-facade-blind') return 'facade'
  if (id === 'ha3d-curtain' || id === 'ha3d-sheer-curtain') return 'curtain'
  return null
}

export const HA3D_COVER_ASSETS: AssetInput[] = [
  { id: 'ha3d-roller-blind', name: 'Roller Blind', file: 'roller-blind', height: 1.6, depth: 0.1 },
  {
    id: 'ha3d-venetian-blind',
    name: 'Venetian Blind',
    file: 'venetian-blind',
    height: 1.6,
    depth: 0.1,
  },
  {
    id: 'ha3d-roller-shutter',
    name: 'Exterior Roller Shutter',
    file: 'roller-shutter',
    height: 1.7,
    depth: 0.2,
  },
  {
    id: 'ha3d-facade-blind',
    name: 'Facade Venetian Blind',
    file: 'facade-blind',
    height: 1.7,
    depth: 0.2,
  },
  {
    id: 'ha3d-curtain',
    name: 'Curtain',
    file: 'curtain-pleated',
    width: 2.4,
    height: 2.4,
    depth: 0.16,
  },
  {
    id: 'ha3d-sheer-curtain',
    name: 'Sheer Curtain',
    file: 'curtain-sheer',
    width: 2.4,
    height: 2.4,
    depth: 0.16,
  },
].map(({ id, name, file, width = 1.2, height, depth }) => ({
  id,
  name,
  category: 'furniture',
  src: `/ha3d-assets/v1/${file}.glb`,
  thumbnail: `/ha3d-assets/v1/${file}.svg`,
  dimensions: [width, height, depth],
  attachTo: 'wall-side',
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['covers', 'window', 'ha3d', 'soft-premium'],
  functionTags: ['covers', 'furniture'],
}))
