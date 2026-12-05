export type SolarLocation = Readonly<{ latitude: number; longitude: number; timeZone: string }>
export type SolarClock = Readonly<{ epochMs: number; receivedAt: number }>
export const DEFAULT_SOLAR_LOCATION: SolarLocation = {
  latitude: 52.2297,
  longitude: 21.0122,
  timeZone: 'Europe/Warsaw',
}

export function solarLocation(config?: Readonly<Record<string, unknown>>): SolarLocation {
  const finite = (value: unknown, limit: number, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit
      ? value
      : fallback
  let timeZone = DEFAULT_SOLAR_LOCATION.timeZone
  if (typeof config?.time_zone === 'string') {
    try {
      new Intl.DateTimeFormat('en', { timeZone: config.time_zone }).format(0)
      timeZone = config.time_zone
    } catch {}
  }
  return {
    latitude: finite(config?.latitude, 90, DEFAULT_SOLAR_LOCATION.latitude),
    longitude: finite(config?.longitude, 180, DEFAULT_SOLAR_LOCATION.longitude),
    timeZone,
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>()
export function solarCivilTime(epochMs: number, timeZone: string) {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    formatters.set(timeZone, formatter)
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(epochMs).map((p) => [p.type, Number(p.value)]),
  )
  return {
    year: parts.year!,
    month: parts.month!,
    day: parts.day!,
    hour: parts.hour!,
    minute: parts.minute!,
    second: parts.second!,
  }
}

export function validSolarTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

export function manualSolarInstant(now: number, time: string, timeZone: string): number {
  const civil = solarCivilTime(now, timeZone)
  const [hour, minute] = (validSolarTime(time) ? time : '12:00').split(':').map(Number)
  const target = Date.UTC(civil.year, civil.month - 1, civil.day, hour, minute)
  const offsets = new Set<number>()
  for (const shift of [-86400000, 0, 86400000]) {
    const sample = target + shift
    const p = solarCivilTime(sample, timeZone)
    offsets.add(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - sample)
  }
  const candidates = [...offsets].map((offset) => target - offset).sort((a, b) => a - b)
  const exact = candidates.find((candidate) => {
    const p = solarCivilTime(candidate, timeZone)
    return (
      p.year === civil.year &&
      p.month === civil.month &&
      p.day === civil.day &&
      p.hour === hour &&
      p.minute === minute
    )
  })
  if (exact !== undefined) return exact
  // A skipped DST time moves forward by the gap; a repeated time uses its first occurrence.
  return (
    candidates.find((candidate) => {
      const p = solarCivilTime(candidate, timeZone)
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) >= target
    }) ?? candidates[0]!
  )
}

export function solarPosition(epochMs: number, latitude: number, longitude: number) {
  const date = new Date(epochMs)
  const year = date.getUTCFullYear()
  const start = Date.UTC(year, 0, 1)
  const days = (Date.UTC(year + 1, 0, 1) - start) / 86400000
  const gamma = ((2 * Math.PI) / days) * ((epochMs - start) / 86400000 - 0.5)
  const equation =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma))
  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma)
  const minutes =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60 +
    date.getUTCMilliseconds() / 60000
  const solarMinutes = (((minutes + equation + 4 * longitude) % 1440) + 1440) % 1440
  const hourAngle = ((solarMinutes / 4 - 180) * Math.PI) / 180
  const lat = (latitude * Math.PI) / 180
  const sinElevation =
    Math.sin(lat) * Math.sin(declination) +
    Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle)
  const elevation = (Math.asin(Math.max(-1, Math.min(1, sinElevation))) * 180) / Math.PI
  const azimuth =
    ((Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat),
    ) *
      180) /
      Math.PI +
      180) %
    360
  return { elevation, azimuth }
}

export function solarDirection(
  azimuthDeg: number,
  elevationDeg: number,
  northRotation = 0,
): [number, number, number] {
  const azimuth = (azimuthDeg * Math.PI) / 180 + northRotation
  const elevation = (elevationDeg * Math.PI) / 180
  const horizontal = Math.cos(elevation)
  return [Math.sin(azimuth) * horizontal, Math.sin(elevation), -Math.cos(azimuth) * horizontal]
}

function smooth(low: number, high: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)))
  return t * t * (3 - 2 * t)
}

export function solarIllumination(elevation: number) {
  const daylight = smooth(-9, 12, elevation)
  return {
    sunIntensity: 2.6 * smooth(-0.8, 18, elevation),
    skyIntensity: 0.65 * (1 - smooth(-9, 6, elevation)),
    warmth: smooth(0, 18, elevation),
    daylight,
  }
}
