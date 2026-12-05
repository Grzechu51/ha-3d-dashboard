import { resolveHomeAssistantLightVisualState } from '../../apps/editor/lib/ha3d/light-state'

export function normalizeLightInput(attributes: Record<string, unknown>) {
  const rgbw = attributes.rgbw_color
  if (Array.isArray(rgbw) && rgbw.length === 4 && rgbw.every((value) => typeof value === 'number' && Number.isFinite(value))) {
    const channels = rgbw.map((value) => Math.max(0, Math.min(255, value)) / 255)
    const linear = (value: number) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    const srgb = (value: number) => value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055
    const sum = channels.slice(0, 3).map((value) => linear(value) + linear(channels[3]))
    const energy = Math.max(...sum, 1e-9)
    const rgb = sum.map((value) => Math.round(srgb(value / energy) * 255))
    const visual = resolveHomeAssistantLightVisualState({ state: 'on', attributes: { ...attributes, rgb_color: rgb } } as any)
    return { ...visual, brightness: visual.brightness * energy }
  }
  return resolveHomeAssistantLightVisualState({ state: 'on', attributes } as any)
}
