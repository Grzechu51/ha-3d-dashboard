export const GRAPHICS_QUALITY_IDS = ['low', 'medium', 'high', 'ultra'] as const
export type GraphicsQuality = (typeof GRAPHICS_QUALITY_IDS)[number]

export type GraphicsQualitySettings = Readonly<{
  dpr: readonly [number, number]
  basicMaterials: boolean
  aoSamples: number
  aoScale: number
  aoRadius: number
  bloomStrength: number
  bloomScale: number
  localLights: number
  occludedLights: number
  localShadowSize: number
  sunShadowSize: number
  shadowRadius: number
  silhouetteMaxEdge: number
}>

export const GRAPHICS_PROFILES: Readonly<Record<GraphicsQuality, GraphicsQualitySettings>> = {
  low: {
    dpr: [0.65, 0.85],
    basicMaterials: true,
    aoSamples: 0,
    aoScale: 0.5,
    aoRadius: 0.5,
    bloomStrength: 0,
    bloomScale: 0.25,
    localLights: 8,
    occludedLights: 6,
    localShadowSize: 256,
    sunShadowSize: 2048,
    shadowRadius: 1,
    silhouetteMaxEdge: 1024,
  },
  medium: {
    dpr: [1.25, 1.25],
    basicMaterials: false,
    aoSamples: 12,
    aoScale: 0.5,
    aoRadius: 0.6,
    bloomStrength: 0.12,
    bloomScale: 0.25,
    localLights: 12,
    occludedLights: 6,
    localShadowSize: 256,
    sunShadowSize: 2048,
    shadowRadius: 2,
    silhouetteMaxEdge: 1536,
  },
  high: {
    dpr: [1.5, 1.5],
    basicMaterials: false,
    aoSamples: 24,
    aoScale: 0.75,
    aoRadius: 0.75,
    bloomStrength: 0.2,
    bloomScale: 0.5,
    localLights: 12,
    occludedLights: 6,
    localShadowSize: 512,
    sunShadowSize: 2048,
    shadowRadius: 3,
    silhouetteMaxEdge: 1536,
  },
  ultra: {
    dpr: [1.5, 1.5],
    basicMaterials: false,
    aoSamples: 24,
    aoScale: 0.75,
    aoRadius: 0.75,
    bloomStrength: 0.2,
    bloomScale: 0.5,
    localLights: 12,
    occludedLights: 8,
    localShadowSize: 512,
    sunShadowSize: 4096,
    shadowRadius: 4,
    silhouetteMaxEdge: 2048,
  },
}

export function isGraphicsQuality(value: unknown): value is GraphicsQuality {
  return GRAPHICS_QUALITY_IDS.some((id) => id === value)
}

export function supportsGraphicsPostProcessing(renderer: unknown): boolean {
  return (
    (renderer as { backend?: { isWebGPUBackend?: boolean } })?.backend?.isWebGPUBackend === true
  )
}
