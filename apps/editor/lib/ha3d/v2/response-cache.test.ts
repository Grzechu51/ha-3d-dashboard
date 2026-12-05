import { expect, test } from 'bun:test'
import type { PreviewEmitter, PreviewManifest } from './artifact'
import type { SurfaceTriangle } from './occlusion'
import { prepareResponseCache, responseCacheTransfers } from './response-cache'

test('worker cache uses authored floor triangles and transfers shader data without loss', () => {
  const cache = prepareResponseCache({
    manifest: { rooms: [] } as unknown as PreviewManifest,
    floors: [
      {
        a: [-3, 0, -3],
        b: [-3, 0, 3],
        c: [3, 0, -3],
        kind: 'slab',
        surfaceId: 'floor',
        levelId: 'ground',
      },
      {
        a: [3, 0, -3],
        b: [-3, 0, 3],
        c: [3, 0, 3],
        kind: 'slab',
        surfaceId: 'floor',
        levelId: 'ground',
      },
    ],
    walls: [],
    occluders: [],
    windows: [],
    sources: [
      {
        id: 'lamp',
        entityId: 'light.test',
        position: [0, 2, 0],
        rangeMeters: 6,
        intensityCandela: 150,
        levelId: 'ground',
      },
    ],
    sourceLimit: 1,
    edgeMeters: 0.35,
  })
  expect(cache.support[0].assignedRoom).toBe(true)
  expect(cache.support[0].floorReceivers).toBe(1)
  expect(cache.visibilityRays).toBe(0)
  const bytes = cache.meshes[0].positions.byteLength
  expect(bytes).toBe(2 * 9 * 4)
  expect(cache.meshes[0].sourceIndices).toEqual([0])
  const data = cache.data.slice()
  const transferred = structuredClone(cache, { transfer: responseCacheTransfers(cache) })
  expect(cache.meshes[0].positions.byteLength).toBe(0)
  expect(cache.data.byteLength).toBe(0)
  expect(transferred.meshes[0].positions.byteLength).toBe(bytes)
  expect(transferred.data).toEqual(data)
  expect([...data.subarray(0, 8)]).toEqual([1, 1, 4, 3, 0, 2, 0, 0])
})

const wall = (z: number, surfaceId: string, reverse = false): SurfaceTriangle[] => {
  const triangles: SurfaceTriangle[] = [
    { a: [-2, 0, z], b: [2, 0, z], c: [-2, 3, z], kind: 'wall', levelId: 'ground', surfaceId },
    { a: [2, 0, z], b: [2, 3, z], c: [-2, 3, z], kind: 'wall', levelId: 'ground', surfaceId },
  ]
  return reverse ? triangles.map((t) => ({ ...t, b: t.c, c: t.b })) : triangles
}

test('wall receivers use their normal and level, while the shader receives solid blockers', () => {
  const front = wall(0, 'wall')
  const back = wall(-0.1, 'wall', true)
  const lamp: PreviewEmitter = {
    id: 'lamp',
    entityId: 'light.test',
    position: [0, 1.5, 1.1],
    rangeMeters: 4,
    intensityCandela: 80,
    levelId: 'ground',
  }
  const request = {
    manifest: { rooms: [] } as unknown as PreviewManifest,
    floors: [],
    walls: [...front, ...back],
    occluders: [...front, ...back],
    windows: [],
    sources: [lamp, { ...lamp, levelId: 'upper' }, { ...lamp, testOnly: true }],
    sourceLimit: 3,
    edgeMeters: 0.35,
  }
  const cache = prepareResponseCache(request)
  expect(cache.meshes).toHaveLength(1)
  const [mesh] = cache.meshes
  expect(mesh.surface).toBe('wall')
  expect(mesh.levelId).toBe('ground')
  expect(mesh.sourceIndices).toEqual([0])
  expect(
    mesh.positions.filter((_, i) => i % 3 === 2).every((z) => Math.abs(z - 0.008) < 1e-6),
  ).toBe(true)
  expect(cache.support[0].wallReceivers).toBe(1)
  const blocked = prepareResponseCache({
    ...request,
    occluders: [...request.occluders, ...wall(0.5, 'partition')],
  })
  expect(blocked.occluderEnd - cache.occluderEnd).toBe(6)
  expect(blocked.meshes[0].positions).toEqual(mesh.positions)
  expect(blocked.visibilityRays).toBe(0)
  const copy = structuredClone(cache, { transfer: responseCacheTransfers(cache) })
  expect(copy.data[copy.meshes[0].sourceStart * 4]).toBe(0)
})
