import { useSyncExternalStore } from 'react'
import { validSolarTime } from './solar-time'

export type Ha3dEnvironmentMode = 'auto' | 'manual'
export type SolarPreference = Readonly<{ mode: Ha3dEnvironmentMode; manualTime: string }>
export const SOLAR_PREFERENCE_KEY = 'ha3d-solar-time:v1'
const DEFAULT: SolarPreference = { mode: 'auto', manualTime: '12:00' }
let current = DEFAULT
let lastRaw: string | null | undefined
const listeners = new Set<() => void>()

export function parseSolarPreference(raw: string | null): SolarPreference {
  try {
    const parsed = JSON.parse(raw ?? 'null')
    const mode = parsed?.mode ?? parsed
    const legacy =
      mode === 'day'
        ? '12:00'
        : mode === 'twilight'
          ? '18:00'
          : mode === 'night'
            ? '00:00'
            : undefined
    return {
      mode: mode === 'manual' || legacy ? 'manual' : 'auto',
      manualTime: validSolarTime(parsed?.manualTime) ? parsed.manualTime : (legacy ?? '12:00'),
    }
  } catch {
    return DEFAULT
  }
}

export function getSolarPreference(): SolarPreference {
  try {
    const raw = window.localStorage.getItem(SOLAR_PREFERENCE_KEY)
    if (raw !== lastRaw) {
      lastRaw = raw
      current = parseSolarPreference(raw)
    }
  } catch {}
  return current
}

export function setSolarPreference(patch: Partial<SolarPreference>) {
  current = parseSolarPreference(JSON.stringify({ ...getSolarPreference(), ...patch }))
  const raw = JSON.stringify(current)
  try {
    window.localStorage.setItem(SOLAR_PREFERENCE_KEY, raw)
    lastRaw = raw
  } catch {}
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const storage = (event: StorageEvent) => {
    if (event.key === SOLAR_PREFERENCE_KEY || event.key === null) {
      lastRaw = undefined
      listener()
    }
  }
  window.addEventListener('storage', storage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', storage)
  }
}

export function useSolarPreference() {
  return useSyncExternalStore(subscribe, getSolarPreference, () => DEFAULT)
}

export function useHa3dEnvironmentMode(): [
  Ha3dEnvironmentMode,
  (mode: Ha3dEnvironmentMode) => void,
] {
  return [useSolarPreference().mode, (mode) => setSolarPreference({ mode })]
}
