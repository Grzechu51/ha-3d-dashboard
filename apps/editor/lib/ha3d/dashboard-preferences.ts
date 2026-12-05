import { useSyncExternalStore } from 'react'

export type DashboardPreference = Readonly<{ highlights: boolean; labels: boolean }>
export const DASHBOARD_PREFERENCE_KEY = 'ha3d-dashboard-display:v1'
const DEFAULT: DashboardPreference = { highlights: true, labels: true }
let current = DEFAULT
let lastRaw: string | null | undefined
const listeners = new Set<() => void>()

export function parseDashboardPreference(raw: string | null): DashboardPreference {
  try {
    const value = JSON.parse(raw ?? 'null')
    return {
      highlights: typeof value?.highlights === 'boolean' ? value.highlights : true,
      labels: typeof value?.labels === 'boolean' ? value.labels : true,
    }
  } catch {
    return DEFAULT
  }
}

export function readDashboardPreference(): DashboardPreference {
  try {
    const raw = window.localStorage.getItem(DASHBOARD_PREFERENCE_KEY)
    if (raw !== lastRaw) {
      lastRaw = raw
      current = parseDashboardPreference(raw)
    }
  } catch {}
  return current
}

export function setDashboardPreference(patch: Partial<DashboardPreference>) {
  current = parseDashboardPreference(JSON.stringify({ ...readDashboardPreference(), ...patch }))
  const raw = JSON.stringify(current)
  try {
    window.localStorage.setItem(DASHBOARD_PREFERENCE_KEY, raw)
    lastRaw = raw
  } catch {}
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const storage = (event: StorageEvent) => {
    if (event.key === DASHBOARD_PREFERENCE_KEY || event.key === null) {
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

export function useDashboardPreference() {
  return useSyncExternalStore(subscribe, readDashboardPreference, () => DEFAULT)
}
