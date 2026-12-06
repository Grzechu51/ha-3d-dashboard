import type { AnyNode, AssetInput } from '@pascal-app/core'
import type { AquariumRole, EntityBinding } from './entity-binding'

const MODEL_REVISION = 'v=2'

export const AQUARIUM_ASSET: AssetInput = {
  id: 'ha3d-aquarium',
  name: 'Aquarium',
  category: 'furniture',
  src: `/ha3d-assets/v1/aquarium.glb?${MODEL_REVISION}`,
  thumbnail: `/ha3d-assets/v1/aquarium.svg?${MODEL_REVISION}`,
  dimensions: [1.04, 0.55, 0.48],
  offset: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  source: 'library',
  tags: ['aquarium', 'ha3d'],
  functionTags: ['furniture', 'appliance'],
  interactive: {
    controls: [{ kind: 'toggle', default: false }],
    effects: [
      {
        kind: 'light',
        color: '#b0e8ff',
        intensityRange: [0, 0.5],
        distance: 1.5,
        offset: [0, 0.49, 0],
      },
    ],
  },
}

export type AquariumState = { light: boolean; pump: boolean }
export const AQUARIUM_BUBBLES = 18
export const AQUARIUM_GLOW: readonly {
  size: readonly [number, number, number]
  position: readonly [number, number, number]
  color: string
  opacity: number
}[] = [
  { size: [0.89, 0.015, 0.025], position: [0, 0.493, 0.174], color: '#bdfcff', opacity: 1 },
  { size: [0.94, 0.003, 0.395], position: [0, 0.443, 0], color: '#36d8f1', opacity: 0.38 },
  { size: [1.01, 0.376, 0.001], position: [0, 0.273, 0.232], color: '#65e9ff', opacity: 0.22 },
  { size: [1.01, 0.376, 0.001], position: [0, 0.273, -0.232], color: '#65e9ff', opacity: 0.22 },
  { size: [0.001, 0.376, 0.46], position: [0.507, 0.273, 0], color: '#65e9ff', opacity: 0.22 },
  { size: [0.001, 0.376, 0.46], position: [-0.507, 0.273, 0], color: '#65e9ff', opacity: 0.22 },
]

export function aquariumBubblePose(time: number, index: number) {
  const column = index % 3
  const phase = (time * (0.5 + column * 0.07) + index * 0.371) % 1
  const spread = Math.sin(phase * 9 + index) * (0.021 + phase * 0.026)
  return {
    x: (column - 1) * 0.22 + spread,
    y: 0.13 + phase * 0.322,
    z: (column - 1) * 0.064 + Math.cos(index + phase * 6) * 0.022,
    diameter: (0.023 + (index % 4) * 0.006) * (0.7 + phase * 0.36),
  }
}

export function isAquarium(node: { asset?: { id?: string } } | undefined) {
  return node?.asset?.id === AQUARIUM_ASSET.id
}

export function withCurrentAquariumModels(nodes: Record<string, AnyNode>) {
  let updated = nodes
  for (const [id, node] of Object.entries(nodes)) {
    if (node.type !== 'item' || !isAquarium(node)) continue
    const { src, thumbnail } = node.asset
    const stockModel = /^(\/(?:ha3d_static\/)?ha3d-assets\/v1\/aquarium\.(?:glb|svg))(?:\?v=\d+)?$/
    const currentSrc = src.replace(stockModel, `$1?${MODEL_REVISION}`)
    const currentThumbnail = thumbnail?.replace(stockModel, `$1?${MODEL_REVISION}`)
    if (src === currentSrc && thumbnail === currentThumbnail) continue
    if (updated === nodes) updated = { ...nodes }
    updated[id] = {
      ...node,
      asset: { ...node.asset, src: currentSrc, thumbnail: currentThumbnail ?? thumbnail },
    }
  }
  return updated
}

export function aquariumSettings(node: { metadata?: unknown } | undefined): AquariumState {
  const metadata = node?.metadata as { ha3dAquarium?: Partial<AquariumState> } | undefined
  return {
    light: metadata?.ha3dAquarium?.light === true,
    pump: metadata?.ha3dAquarium?.pump === true,
  }
}

export function aquariumBinding(bindings: readonly EntityBinding[], role: AquariumRole) {
  return (
    bindings.find((binding) => binding.aquariumRole === role) ??
    bindings.find(
      ({ aquariumRole, domain, channel }) =>
        !aquariumRole &&
        !channel &&
        (role === 'light' ? domain === 'light' : domain === 'switch' || domain === 'input_boolean'),
    )
  )
}
