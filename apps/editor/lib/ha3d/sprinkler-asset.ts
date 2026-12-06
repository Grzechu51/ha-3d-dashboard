import type { AssetInput } from '@pascal-app/core'

export const SPRINKLER_ASSET: AssetInput = {
  id: 'ha3d-pop-up-sprinkler',
  name: 'Pop-Up Rotary Sprinkler',
  category: 'outdoor',
  src: '/ha3d-assets/v1/ha3d-pop-up-sprinkler.glb',
  thumbnail: '/ha3d-assets/v1/ha3d-pop-up-sprinkler.svg',
  dimensions: [0.18, 0.061, 0.18],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['ha3d', 'outdoor', 'irrigation'],
  functionTags: ['irrigation', 'outdoor'],
}

export const SPRINKLER_HEAD = 'ha3d-sprinkler-head'
export const SPRINKLER_EXTENSION_METERS = 0.05
export const SPRINKLER_SETTINGS_KEY = 'ha3dSprinkler'
export const DEFAULT_SPRAY_DISTANCE_METERS = 1.7
export const SPRINKLER_SETTINGS_LIMITS = {
  sector: { min: 0, max: 360, step: 1 },
  speed: { min: 5, max: 120, step: 1 },
  distance: { min: 0.5, max: 20, step: 0.1 },
} as const
export type SprinklerSettings = Record<keyof typeof SPRINKLER_SETTINGS_LIMITS, number>

const defaultSettings: SprinklerSettings = {
  sector: 360,
  speed: 42,
  distance: DEFAULT_SPRAY_DISTANCE_METERS,
}

export function normalizeSprinklerSetting(field: keyof SprinklerSettings, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return defaultSettings[field]
  const { min, max, step } = SPRINKLER_SETTINGS_LIMITS[field]
  const units = 1 / step
  return Math.round(Math.max(min, Math.min(max, value)) * units) / units
}

export function sprinklerSettings(node: unknown): SprinklerSettings {
  const item = node as { metadata?: Record<string, unknown> } | undefined
  const settings = item?.metadata?.[SPRINKLER_SETTINGS_KEY] as
    | Partial<SprinklerSettings>
    | undefined
  return {
    sector: normalizeSprinklerSetting('sector', settings?.sector),
    speed: normalizeSprinklerSetting('speed', settings?.speed),
    distance: normalizeSprinklerSetting('distance', settings?.distance),
  }
}

export function isSprinkler(node?: { type: string; asset?: { id?: string } } | null) {
  return node?.type === 'item' && node.asset?.id === SPRINKLER_ASSET.id
}
