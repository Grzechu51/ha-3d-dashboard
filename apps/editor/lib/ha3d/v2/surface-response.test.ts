import { expect, test } from 'bun:test'
import { previewEnvironment } from './solar'
import { type LampResponse, SurfaceResponse } from './surface-response'

const off: LampResponse = { energy: 0, color: [1, 1, 1] }
const on: LampResponse = { energy: 1, color: [1, 1, 1] }
const red: LampResponse = { energy: 1, color: [1, 0, 0] }

function mesh(lamp: number, samples = 0, levelId = 'ground') {
  return {
    sourceIndices: [lamp],
    window: samples ? { samples } : undefined,
    levelId,
    entity: { enabled: false },
    active: false,
  }
}

function response(...meshes: ReturnType<typeof mesh>[]) {
  const parameters = new Map<string, number | Float32Array>()
  const buffer = new Float32Array(8)
  let uploads = 0
  const surface: SurfaceResponse = Object.assign(Object.create(SurfaceResponse.prototype), {
    meshes,
    material: { setParameter: parameters.set.bind(parameters) },
    lampData: {
      lock: () => buffer,
      unlock() {
        uploads++
      },
    },
    lampDataUploads: 0,
  })
  return { surface, parameters, buffer, uploads: () => uploads }
}

test('lamp states upload once for shared receivers and repeated states do not upload', () => {
  const floor = mesh(0)
  const wall = mesh(0)
  const otherLevel = mesh(1, 0, 'upper')
  const { surface, buffer, uploads } = response(floor, wall, otherLevel)
  surface.update([on, on], 'Day', false)
  expect(uploads()).toBe(1)
  expect([floor.entity.enabled, wall.entity.enabled, otherLevel.entity.enabled]).toEqual([
    true,
    true,
    true,
  ])
  surface.update([on, on], 'Day', false)
  expect(uploads()).toBe(1)
  surface.update([red, on], 'Day', false)
  expect(uploads()).toBe(2)
  expect([...buffer]).toEqual([1, 0, 0, 1, 1, 1, 1, 1])

  surface.update([off, on], 'Day', false)
  expect(uploads()).toBe(3)
  expect([floor.entity.enabled, wall.entity.enabled, otherLevel.entity.enabled]).toEqual([
    false,
    false,
    true,
  ])
  expect(buffer[3]).toBe(0)
})

test('sun settings update uniforms without uploading lamp state or changing a receiver with daylight', () => {
  const dryFloor = mesh(0)
  const windowFloor = mesh(0, 1)
  const wall = mesh(1)
  const { surface, parameters, uploads } = response(dryFloor, windowFloor, wall)
  const night = previewEnvironment(0)
  const day = previewEnvironment(1)
  surface.update([off, on], 'Night', true, night)
  expect(uploads()).toBe(1)
  expect(parameters.get('uLampAlpha')).toBeCloseTo(0.5)
  expect((parameters.get('uWindow') as Float32Array)[3]).toBeCloseTo(night.windowAlpha)
  expect([dryFloor.entity.enabled, windowFloor.entity.enabled, wall.entity.enabled]).toEqual([
    false,
    true,
    true,
  ])

  surface.update([off, on], 'Day', true, day)
  expect(uploads()).toBe(1)
  expect(parameters.get('uLampAlpha')).toBeCloseTo(0.32)
  expect((parameters.get('uWindow') as Float32Array)[3]).toBeCloseTo(day.windowAlpha)
  surface.update([off, on], 'Day', false, day)
  expect(uploads()).toBe(1)
  expect(windowFloor.entity.enabled).toBe(false)
  expect((parameters.get('uWindow') as Float32Array)[3]).toBe(0)
})
