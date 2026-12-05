import { type GraphicsQuality, isGraphicsQuality } from '@pascal-app/viewer'
import { useSyncExternalStore } from 'react'

export const GRAPHICS_PREFERENCE_KEY = 'ha3d-graphics-quality'
let current: GraphicsQuality = 'medium'
const listeners = new Set<() => void>()

export function readGraphicsPreference(): GraphicsQuality {
  try {
    const value = window.localStorage.getItem(GRAPHICS_PREFERENCE_KEY)
    if (isGraphicsQuality(value)) current = value
  } catch {}
  return current
}

export function setGraphicsPreference(value: GraphicsQuality) {
  current = value
  try {
    window.localStorage.setItem(GRAPHICS_PREFERENCE_KEY, value)
  } catch {}
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== GRAPHICS_PREFERENCE_KEY && event.key !== null) return
    current = isGraphicsQuality(event.newValue) ? event.newValue : 'medium'
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useHa3dGraphicsQuality() {
  return useSyncExternalStore(subscribe, readGraphicsPreference, () => 'medium' as const)
}
