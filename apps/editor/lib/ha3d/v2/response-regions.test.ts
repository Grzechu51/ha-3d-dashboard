import { expect, test } from 'bun:test'
import type { PreviewEmitter, PreviewManifest, Vec3Tuple } from './artifact'
import { StaticOcclusion, type SurfaceTriangle, subdivideFloor } from './occlusion'
import { partitionResponseFloors, regionSupportsSource, responseRegions } from './response-regions'
import { preparePatch, sampleSurface } from './response-sampling'

function floor(size = 4, y = 0, levelId = 'ground'): SurfaceTriangle[] {
  return [
    {
      a: [-size, y, -size],
      b: [-size, y, size],
      c: [size, y, -size],
      kind: 'slab',
      surfaceId: `floor-${levelId}`,
      levelId,
    },
    {
      a: [size, y, -size],
      b: [-size, y, size],
      c: [size, y, size],
      kind: 'slab',
      surfaceId: `floor-${levelId}`,
      levelId,
    },
  ]
}
const source = (position: Vec3Tuple, levelId = 'ground'): PreviewEmitter => ({
  id: 'lamp',
  entityId: 'light.test',
  position,
  levelId,
  rangeMeters: 6,
  intensityCandela: 50,
})
const manifest = (rooms: PreviewManifest['rooms'] = []) => ({ rooms }) as PreviewManifest

test('an authored slab receives light without room zones and retains wall occlusion', () => {
  const floors = floor(),
    rooms = responseRegions(manifest(), floors),
    lamp = source([-1, 2, 0])
  const grouped = partitionResponseFloors(floors, rooms, [lamp], [], 0.35)
  const sampling = sampleSurface(grouped[0])
  const occlusion = new StaticOcclusion([
    { a: [0, 0, -5], b: [0, 3, -5], c: [0, 3, 5], kind: 'wall' },
    { a: [0, 0, -5], b: [0, 3, 5], c: [0, 0, 5], kind: 'wall' },
  ])
  const patch = preparePatch(sampling, lamp.position, 6, occlusion)
  expect(regionSupportsSource(rooms[0], lamp)).toBe(true)
  expect(patch.values.some((v) => v > 0)).toBe(true)
  for (let vertex = 0; vertex < patch.values.length; vertex++) {
    const id = sampling.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]
    if (sampling.points[id][0] > 0) expect(patch.values[vertex]).toBe(0)
  }
})

test('a lamp outside existing zones still has bounded floor coverage without duplicating cells', () => {
  const zone = {
    polygon: [
      [-3, -3],
      [-1, -3],
      [-1, -1],
      [-3, -1],
    ] as [number, number][],
    matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    levelId: 'ground',
  }
  const floors = floor(),
    rooms = responseRegions(manifest([zone]), floors),
    lamp = source([2, 2, 2])
  const grouped = partitionResponseFloors(floors, rooms, [lamp], [], 0.35)
  expect(grouped[0].length).toBeGreaterThan(0)
  expect(grouped[1].length).toBeGreaterThan(0)
  const cells = grouped.flat().map((t) => JSON.stringify(t))
  expect(new Set(cells).size).toBe(cells.length)
  const patch = preparePatch(sampleSurface(grouped[1]), lamp.position, 6, new StaticOcclusion([]))
  expect(Math.max(...patch.values)).toBeGreaterThan(0.5)
})

test('large unlit grounds are pruned before refinement rather than generating every cell', () => {
  const floors = floor(20),
    rooms = responseRegions(manifest(), floors),
    lamp = source([0, 2, 0])
  const bounded = partitionResponseFloors(floors, rooms, [lamp], [], 0.35).flat()
  const full = floors.flatMap((t) => subdivideFloor(t, 0.35))
  expect(bounded.length).toBeGreaterThan(0)
  expect(bounded.length).toBeLessThan(full.length / 10)
})

test('fallback regions retain floor levels and do not give an upper light a lower floor', () => {
  const floors = [...floor(4, 0), ...floor(4, 3, 'upper')],
    rooms = responseRegions(manifest(), floors)
  const lamp = source([0, 4.5, 0], 'upper')
  expect(regionSupportsSource(rooms[0], lamp)).toBe(false)
  expect(regionSupportsSource(rooms[1], lamp)).toBe(true)
  const grouped = partitionResponseFloors(floors, rooms, [lamp], [], 0.35)
  expect(grouped[0]).toHaveLength(0)
  expect(grouped[1].length).toBeGreaterThan(0)
})

test('a line crossing a narrow room is supported even when its centre and endpoints are outside', () => {
  const room = {
    polygon: [
      [-2, 0, -1],
      [-1, 0, -1],
      [-1, 0, 1],
      [-2, 0, 1],
    ] as Vec3Tuple[],
    floorY: 0,
    area: 2,
    levelId: 'ground',
  }
  const lamp = {
    ...source([0, 2, 0]),
    path: [
      [-3, 2, 0],
      [3, 2, 0],
    ] as [Vec3Tuple, Vec3Tuple],
  }
  expect(regionSupportsSource(room, lamp)).toBe(true)
  expect(regionSupportsSource({ ...room, levelId: 'upper' }, lamp)).toBe(false)
  const floors = floor(12),
    regions = responseRegions(manifest(), floors)
  const long = {
    ...lamp,
    path: [
      [-9, 2, 0],
      [9, 2, 0],
    ] as [Vec3Tuple, Vec3Tuple],
  }
  const cells = partitionResponseFloors(floors, regions, [long], [], 0.35).flat()
  expect(cells.some((t) => t.a[0] < -8)).toBe(true)
  expect(cells.some((t) => t.a[0] > 8)).toBe(true)
})

test('a corner LED supports rooms on either arm without assigning a room on the diagonal', () => {
  const room = (x: number, z: number) => ({
    polygon: [
      [x - 0.1, 0, z - 0.1],
      [x + 0.1, 0, z - 0.1],
      [x + 0.1, 0, z + 0.1],
      [x - 0.1, 0, z + 0.1],
    ] as Vec3Tuple[],
    floorY: 0,
    area: 0.04,
    levelId: 'ground',
  })
  const lamp = {
    ...source([2, 2, -2]),
    path: [
      [-2, 2, -2],
      [2, 2, -2],
      [2, 2, 2],
    ] as Vec3Tuple[],
  }
  expect(regionSupportsSource(room(-1, -2), lamp)).toBe(true)
  expect(regionSupportsSource(room(2, 1), lamp)).toBe(true)
  expect(regionSupportsSource(room(0, 0), lamp)).toBe(false)
})
