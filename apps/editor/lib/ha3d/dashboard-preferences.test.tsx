import { afterEach, expect, test } from 'bun:test'
import { create } from '@react-three/test-renderer'
import {
  DASHBOARD_PREFERENCE_KEY,
  parseDashboardPreference,
  readDashboardPreference,
  setDashboardPreference,
  useDashboardPreference,
} from './dashboard-preferences'

const originalWindow = globalThis.window
afterEach(() => {
  globalThis.window = originalWindow
})

test('independent display flags survive remount and re-reading saved device state', async () => {
  const storage = new Map<string, string>([['unrelated', 'keep']])
  globalThis.window = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as Window & typeof globalThis
  let value: unknown
  function Probe() {
    value = useDashboardPreference()
    return null
  }
  let renderer = await create(<Probe />)
  setDashboardPreference({ highlights: false })
  expect(readDashboardPreference()).toEqual({ highlights: false, labels: true })
  setDashboardPreference({ labels: false })
  await renderer.unmount()
  renderer = await create(<Probe />)
  expect(value).toEqual({ highlights: false, labels: false })
  storage.set(DASHBOARD_PREFERENCE_KEY, '{"highlights":true,"labels":false}')
  expect(readDashboardPreference()).toEqual({ highlights: true, labels: false })
  expect(storage.get('unrelated')).toBe('keep')
  await renderer.unmount()
})

test('malformed data and denied persistence keep safe independent flags', () => {
  expect(parseDashboardPreference('garbage')).toEqual({ highlights: true, labels: true })
  expect(parseDashboardPreference('{"highlights":false,"labels":"false"}')).toEqual({
    highlights: false,
    labels: true,
  })
  globalThis.window = {
    get localStorage() {
      throw Error('disabled')
    },
  } as unknown as Window & typeof globalThis
  setDashboardPreference({ highlights: false, labels: true })
  expect(readDashboardPreference()).toEqual({ highlights: false, labels: true })
})
