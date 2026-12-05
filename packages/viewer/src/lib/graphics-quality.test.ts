import { expect, test } from 'bun:test'
import {
  GRAPHICS_PROFILES,
  isGraphicsQuality,
  supportsGraphicsPostProcessing,
} from './graphics-quality'

test('profiles bound GPU cost and retain structural shadow slots even in LOW', () => {
  const values = Object.values(GRAPHICS_PROFILES)
  expect(values.map((p) => p.dpr[1])).toEqual([0.85, 1.25, 1.5, 1.5])
  expect(values.map((p) => p.aoSamples)).toEqual([0, 12, 24, 24])
  expect(values.map((p) => p.basicMaterials)).toEqual([true, false, false, false])
  expect(values.every((p) => p.localLights >= p.occludedLights && p.localLights <= 12)).toBe(true)
  expect(values.map((p) => p.occludedLights)).toEqual([6, 6, 6, 8])
  expect(values.map((p) => p.occludedLights * p.localShadowSize ** 2)).toEqual([
    6 * 256 ** 2,
    6 * 256 ** 2,
    6 * 512 ** 2,
    2 * 1024 ** 2,
  ])
  expect(values.slice(1).every((p) => p.dpr[0] === p.dpr[1])).toBe(true)
  expect(isGraphicsQuality('ultra')).toBe(true)
  expect(isGraphicsQuality('auto')).toBe(false)
  expect(isGraphicsQuality(null)).toBe(false)
})

test('WebGPU availability follows the initialized backend, including adapter failure fallback', () => {
  expect(supportsGraphicsPostProcessing({ backend: { isWebGPUBackend: true } })).toBe(true)
  expect(supportsGraphicsPostProcessing({ backend: { isWebGLBackend: true } })).toBe(false)
  expect(supportsGraphicsPostProcessing({ isWebGPURenderer: true })).toBe(false)
  expect(supportsGraphicsPostProcessing(null)).toBe(false)
})
