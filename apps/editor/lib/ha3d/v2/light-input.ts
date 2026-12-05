import type { HomeAssistantEntityState } from '../home-assistant-adapter'
import { resolveHomeAssistantLightVisualState } from '../light-state'

export function normalizePreviewLight(entity: HomeAssistantEntityState | undefined) {
  if (entity?.attributes.color_mode === 'color_temp') {
    return resolveHomeAssistantLightVisualState({
      ...entity,
      attributes: { ...entity.attributes, rgb_color: undefined },
    })
  }
  if (entity?.state !== 'on') return resolveHomeAssistantLightVisualState(entity)
  const rgbw = entity.attributes.rgbw_color
  if (
    (entity.attributes.color_mode && entity.attributes.color_mode !== 'rgbw') ||
    !(Array.isArray(rgbw) && rgbw.length === 4 && rgbw.every(Number.isFinite))
  ) {
    return resolveHomeAssistantLightVisualState(entity)
  }
  const channels = rgbw.map((v) => Math.max(0, Math.min(255, v)) / 255)
  const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
  const white = linear(channels[3]!)
  const sum = channels.slice(0, 3).map((v) => linear(v) + white)
  const energy = Math.max(...sum, 1e-9)
  const rgb = sum.map((v) => Math.round(srgb(v / energy) * 255))
  const visual = resolveHomeAssistantLightVisualState({
    ...entity,
    attributes: { ...entity.attributes, rgb_color: rgb },
  })
  return { ...visual, brightness: visual.brightness * energy }
}

export function previewLightStateSignature(entity: HomeAssistantEntityState | undefined) {
  const visual = normalizePreviewLight(entity)
  return JSON.stringify([
    entity?.state,
    visual.brightness,
    visual.color,
    entity?.attributes.friendly_name,
  ])
}
