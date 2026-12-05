import { afterEach, expect, test } from 'bun:test'
import {
  GRAPHICS_PREFERENCE_KEY,
  readGraphicsPreference,
  setGraphicsPreference,
} from './graphics-preferences'

const originalWindow = globalThis.window
afterEach(() => {
  globalThis.window = originalWindow
})

test('device quality survives blocked storage and recovers from valid saved preferences', () => {
  const storage = new Map<string, string>()
  globalThis.window = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value)
      },
    },
  } as unknown as Window & typeof globalThis
  expect(readGraphicsPreference()).toBe('medium')
  setGraphicsPreference('high')
  expect(storage.get(GRAPHICS_PREFERENCE_KEY)).toBe('high')
  storage.set(GRAPHICS_PREFERENCE_KEY, 'ultra')
  expect(readGraphicsPreference()).toBe('ultra')
  globalThis.window = {
    get localStorage() {
      throw new Error('storage disabled')
    },
  } as unknown as Window & typeof globalThis
  setGraphicsPreference('low')
  expect(readGraphicsPreference()).toBe('low')
  storage.set(GRAPHICS_PREFERENCE_KEY, 'medium')
})
