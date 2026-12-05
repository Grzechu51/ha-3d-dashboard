import type { SolarPreference } from '../solar-preferences'
import {
  manualSolarInstant,
  type SolarClock,
  solarDirection,
  solarIllumination,
  solarLocation,
  solarPosition,
} from '../solar-time'
import type { Vec3Tuple } from './artifact'
import { SCENE_LIGHTING } from './stylized'

export type PreviewSolarContext = { config?: Readonly<Record<string, unknown>>; clock?: SolarClock }
export type PreviewSun = { daylight: number; direction: Vec3Tuple }

export function previewSolar(
  context: PreviewSolarContext | undefined,
  preference: SolarPreference,
  browserNow: number,
  northRotation = 0,
) {
  const location = solarLocation(context?.config)
  const now = context?.clock
    ? context.clock.epochMs + browserNow - context.clock.receivedAt
    : browserNow
  const instant =
    preference.mode === 'manual'
      ? manualSolarInstant(now, preference.manualTime, location.timeZone)
      : now
  const position = solarPosition(instant, location.latitude, location.longitude)
  const fallback =
    !context?.config ||
    location.latitude !== context.config.latitude ||
    location.longitude !== context.config.longitude ||
    location.timeZone !== context.config.time_zone
  return {
    daylight: solarIllumination(position.elevation).daylight,
    direction: solarDirection(position.azimuth, Math.max(8, position.elevation), northRotation),
    elevation: position.elevation,
    azimuth: position.azimuth,
    instant,
    location,
    fallback,
    clockSource: context?.clock ? 'HA' : 'browser',
  }
}

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as Vec3Tuple
export function previewEnvironment(daylight: number) {
  const t = Math.max(0, Math.min(1, daylight))
  const mix = (night: number, day: number) => night + (day - night) * t
  const vector = (night: Readonly<Vec3Tuple>, day: Readonly<Vec3Tuple>): Vec3Tuple => [
    mix(night[0], day[0]),
    mix(night[1], day[1]),
    mix(night[2], day[2]),
  ]
  return {
    daylight: t,
    ambient: vector(SCENE_LIGHTING.Night.ambient, SCENE_LIGHTING.Day.ambient),
    key: mix(SCENE_LIGHTING.Night.key, SCENE_LIGHTING.Day.key),
    background: vector(rgb(SCENE_LIGHTING.Night.background), rgb(SCENE_LIGHTING.Day.background)),
    keyColor: vector(rgb('#cedde4'), rgb('#fff5e6')),
    windowAlpha: mix(SCENE_LIGHTING.Night.windowAlpha, SCENE_LIGHTING.Day.windowAlpha),
    windowColor: vector(SCENE_LIGHTING.Night.windowColor, SCENE_LIGHTING.Day.windowColor),
  }
}
