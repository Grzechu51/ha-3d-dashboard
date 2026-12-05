import { COVER_SLAT_LAYOUTS, type CoverAssetKind } from './cover-assets'
import {
  resolveHomeAssistantCoverOpenFraction,
  resolveHomeAssistantCoverState,
  stepCoverOffset,
} from './cover-state'
import type { HomeAssistantEntityState } from './home-assistant-adapter'

export type CoverPartPose = { y: number; scaleY: number; angleX: number; scaleX?: number }

export function coverPartPose(
  kind: CoverAssetKind,
  name: string,
  open: number,
  tilt: number | null,
): CoverPartPose | null {
  if (kind === 'curtain')
    return /^CoverCurtain(Left|Right)$/.test(name)
      ? { y: 0, scaleY: 1, angleX: 0, scaleX: 1 - 0.84 * open }
      : null
  if (kind === 'roller' && name === 'CoverFabric')
    return { y: 1.5, scaleY: Math.max(0.012, 1 - open), angleX: 0 }
  if (kind === 'roller' || kind === 'shutter') {
    if (name === 'CoverBottom') return { y: 0.02 + open * 1.46, scaleY: 1, angleX: 0 }
    const panel = /^CoverShutter_(\d{2})$/.exec(name)
    if (kind !== 'shutter' || !panel || Number(panel[1]) >= 32) return null
    const liftedY = 1.4575 - Number(panel[1]) * 0.045 + open * 1.46
    // The cassette masks each panel as it enters; exposed panels retain their full pitch.
    const height = Math.min(0.045, Math.max(0, 1.5 - (liftedY - 0.0225)))
    return {
      y: Math.min(liftedY, 1.5 - height / 2),
      scaleY: Math.max(0.001, height / 0.045),
      angleX: 0,
    }
  }
  const layout = COVER_SLAT_LAYOUTS[kind]
  const railToSlat = 0.02 + layout.thickness / 2
  const travel = layout.top - (layout.count - 1) * layout.stackPitch - railToSlat - 0.02
  if (name === 'CoverBottom') return { y: 0.02 + open * travel, scaleY: 1, angleX: 0 }
  const slat = /^CoverSlat_(\d{2})$/.exec(name)
  if (!slat) return null
  const index = Number(slat[1])
  if (index >= layout.count) return null
  const authoredY = layout.top - index * layout.pitch
  const collectedY =
    0.02 + open * travel + railToSlat + (layout.count - 1 - index) * layout.stackPitch
  // Only slats reached by the rising bottom rail fold flat into its packet.
  const collected = Math.min(1, Math.max(0, (collectedY - authoredY + 0.02) / 0.02))
  return {
    y: Math.max(authoredY, collectedY),
    scaleY: 1,
    angleX: 80 * (1 - (tilt ?? 0)) * (1 - collected),
  }
}

export class CoverAnimation {
  open = 0
  tilt: number | null = null
  private hasPosition = false
  private hasTilt = false

  step(entity: HomeAssistantEntityState | undefined, delta: number, durationMs: number) {
    const state = resolveHomeAssistantCoverState(entity)
    if (!state.available) return
    const target = resolveHomeAssistantCoverOpenFraction(entity)
    if (target !== null) {
      this.open = this.hasPosition ? stepCoverOffset(this.open, target, delta, durationMs) : target
      this.hasPosition = true
    }
    if (state.tilt !== null) {
      this.tilt = this.hasTilt
        ? stepCoverOffset(this.tilt!, state.tilt, delta, durationMs)
        : state.tilt
      this.hasTilt = true
    }
  }
}
