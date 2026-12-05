import { expect, test } from 'bun:test'
import {
  boundedResponse,
  polygonContains,
  responseWeight,
  StaticOcclusion,
  type SurfaceTriangle,
  subdivideFloor,
} from './occlusion'

function wall(z0 = -3, z1 = 3): SurfaceTriangle[] {
  return [
    { a: [0, 0, z0], b: [0, 3, z0], c: [0, 3, z1], kind: 'wall' },
    { a: [0, 0, z0], b: [0, 3, z1], c: [0, 0, z1], kind: 'wall' },
  ]
}
test('solid wall blocks both directions while same-room and above-wall paths remain clear', () => {
  const tree = new StaticOcclusion(wall())
  expect(tree.blocked([-1, 2, 0], [1, 0.01, 0])).toBe(true)
  expect(tree.blocked([1, 0.01, 0], [-1, 2, 0])).toBe(true)
  expect(tree.blocked([-1, 2, 0], [-2, 0.01, 0])).toBe(false)
  expect(tree.blocked([-1, 5, 0], [1, 4, 0])).toBe(false)
})
test('actual openings pass rays and closed structural geometry still blocks them', () => {
  const tree = new StaticOcclusion([...wall(-3, -0.6), ...wall(0.6, 3)])
  expect(tree.blocked([-1, 1, 0], [1, 1, 0])).toBe(false)
  expect(tree.blocked([-1, 1, 2], [1, 1, 2])).toBe(true)
  const many = Array.from({ length: 20 }, (_, i) =>
    wall().map((t) => ({
      ...t,
      a: [t.a[0] + i * 4, ...t.a.slice(1)] as [number, number, number],
      b: [t.b[0] + i * 4, ...t.b.slice(1)] as [number, number, number],
      c: [t.c[0] + i * 4, ...t.c.slice(1)] as [number, number, number],
    })),
  ).flat()
  expect(new StaticOcclusion(many).blocked([-1, 2, 0], [2, 1, 0])).toBe(true)
})
test('floor endpoint bias does not occlude its own response and cutaway applies only to label rays', () => {
  const floor: SurfaceTriangle = { a: [-4, 0, -4], b: [0, 0, 4], c: [4, 0, -4], kind: 'slab' }
  const tree = new StaticOcclusion([floor])
  expect(tree.blocked([0, 2, 0], [0, 0.008, 0])).toBe(false)
  expect(tree.blocked([0, 2, 0], [0, -0.1, 0])).toBe(true)
  const roof = new StaticOcclusion(wall().map((t) => ({ ...t, kind: 'roof' })))
  expect(roof.blocked([-1, 2, 0], [1, 1, 0])).toBe(true)
  expect(roof.blocked([-1, 2, 0], [1, 1, 0], true)).toBe(false)
})
test('concave room mask excludes its notch; floor refinement preserves area and input', () => {
  const polygon: [number, number, number][] = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 0, 1],
    [1, 0, 1],
    [1, 0, 4],
    [0, 0, 4],
  ]
  expect(polygonContains([0.5, 2, 3], polygon)).toBe(true)
  expect(polygonContains([3, 0, 3], polygon)).toBe(false)
  expect(polygonContains([1, 0, 2], polygon)).toBe(true)
  const original: SurfaceTriangle = { a: [0, 0, 0], b: [0, 0, 4], c: [4, 0, 0], kind: 'slab' },
    before = JSON.stringify(original)
  const triangles = subdivideFloor(original, 0.35)
  const area = triangles.reduce(
    (sum, t) =>
      sum +
      Math.abs((t.b[0] - t.a[0]) * (t.c[2] - t.a[2]) - (t.c[0] - t.a[0]) * (t.b[2] - t.a[2])) / 2,
    0,
  )
  expect(area).toBeCloseTo(8)
  expect(JSON.stringify(original)).toBe(before)
})
test('local response decays with distance and stays bounded when 100 emitters overlap', () => {
  expect(responseWeight([0, 2, 0], [0, 0, 0], 8)).toBeGreaterThan(
    responseWeight([0, 2, 0], [2, 0, 0], 8),
  )
  expect(responseWeight([0, 2, 0], [8, 0, 0], 8)).toBe(0)
  expect(boundedResponse(0, true)).toBe(0)
  expect(boundedResponse(100, true)).toBeLessThanOrEqual(0.5)
  expect(boundedResponse(100, false)).toBeLessThanOrEqual(0.32)
})
