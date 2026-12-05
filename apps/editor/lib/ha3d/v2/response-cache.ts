import type { PreviewEmitter, PreviewManifest, Vec3Tuple } from './artifact'
import { StaticOcclusion, type SurfaceTriangle } from './occlusion'
import { partitionResponseFloors, regionSupportsSource, responseRegions } from './response-regions'
import { preparePatch, sampleSurface, type WindowPortal } from './response-sampling'
import { wallResponsePlanes } from './wall-response'

export type ResponseCacheRequest = {
  manifest: PreviewManifest
  floors: SurfaceTriangle[]
  walls: SurfaceTriangle[]
  occluders: SurfaceTriangle[]
  windows: WindowPortal[]
  sources: PreviewEmitter[]
  sourceLimit: number
  edgeMeters: number
}

type Receiver = {
  surface: 'floor' | 'wall'
  normal: Vec3Tuple
  positions: Float32Array
  levelId?: string | null
  sourceIndices: number[]
  sourceStart: number
  window?: { room: number; weights: Float32Array; samples: number; peak: number; probes: number }
}

const axes = [0, 1, 2] as const
function positions(triangles: SurfaceTriangle[], normal: Vec3Tuple) {
  const result = new Float32Array(triangles.length * 9)
  let offset = 0
  for (const { a, b, c } of triangles)
    for (const point of [a, b, c])
      for (const axis of axes) result[offset++] = point[axis] + normal[axis] * 0.008
  return result
}

export function prepareResponseCache(request: ResponseCacheRequest) {
  const start = performance.now()
  const { manifest, floors, windows, sources, sourceLimit, edgeMeters } = request
  const regions = responseRegions(manifest, floors)
  const occlusion = new StaticOcclusion(request.occluders)
  const data = occlusion.pack()
  const occluderEnd = data.length / 4
  const lights = sources.slice(0, sourceLimit).map((source, index) => {
    const points = source.path?.length ? source.path : [source.position]
    return {
      source,
      index,
      points,
      min: axes.map((axis) => Math.min(...points.map((p) => p[axis]))) as Vec3Tuple,
      max: axes.map((axis) => Math.max(...points.map((p) => p[axis]))) as Vec3Tuple,
      range: Math.min(4, source.rangeMeters),
    }
  })
  const emitterStart = data.length / 4
  data.length += lights.length * 4
  for (const { source, points, range, index } of lights) {
    const header = (emitterStart + index) * 4
    data[header] = data.length / 4
    data[header + 1] = points.length
    data[header + 2] = range
    data[header + 3] = source.intensityCandela / 50
    for (const point of points) data.push(...point, 0)
  }

  const sourceRooms = sources.map(
    (source) =>
      regions
        .map((room, index) => ({ room, index }))
        .filter(({ room }) => regionSupportsSource(room, source))
        .sort(
          (a, b) =>
            Number(!!a.room.surfaceId) - Number(!!b.room.surfaceId) ||
            b.room.floorY - a.room.floorY ||
            a.room.area - b.room.area,
        )[0]?.index ?? -1,
  )
  const support = lights.map(({ index }) => ({
    index,
    assignedRoom: (sourceRooms[index] ?? -1) >= 0,
    floorReceivers: 0,
    wallReceivers: 0,
  }))
  const meshes: Receiver[] = []
  let visibilityRays = 0
  const add = (
    surface: Receiver['surface'],
    triangles: SurfaceTriangle[],
    normal: Vec3Tuple,
    window?: Receiver['window'],
  ) => {
    const first = triangles[0]
    if (!first) return
    const { a, levelId } = first
    const min: Vec3Tuple = [...a],
      max: Vec3Tuple = [...a]
    for (const triangle of triangles)
      for (const point of [triangle.a, triangle.b, triangle.c])
        for (const axis of axes) {
          min[axis] = Math.min(min[axis], point[axis])
          max[axis] = Math.max(max[axis], point[axis])
        }
    const sourceIndices: number[] = []
    for (const light of lights) {
      const { source, index, range, points } = light
      if (!(range > 0) || (levelId && source.levelId && levelId !== source.levelId)) continue
      if (surface === 'wall' && source.testOnly) continue
      const distance = axes.reduce<number>(
        (sum, i) => sum + Math.max(min[i] - light.max[i], light.min[i] - max[i], 0) ** 2,
        0,
      )
      if (distance >= (range + 0.008) ** 2) continue
      if (
        !points.some(
          (p) => axes.reduce<number>((dot, i) => dot + (p[i] - a[i]) * normal[i], 0) > 0.008,
        )
      )
        continue
      sourceIndices.push(index)
      const counts = support[index]!
      if (surface === 'floor') counts.floorReceivers++
      else counts.wallReceivers++
    }
    if (!sourceIndices.length && !window?.samples) return
    const sourceStart = data.length / 4
    for (const index of sourceIndices) data.push(index, 0, 0, 0)
    meshes.push({
      surface,
      normal,
      levelId,
      sourceIndices,
      sourceStart,
      positions: positions(triangles, normal),
      window,
    })
  }

  if (windows.length) {
    partitionResponseFloors(
      floors,
      regions,
      lights.map(({ source }) => source),
      windows,
      edgeMeters,
    ).forEach((triangles, room) => {
      if (!triangles.length) return
      const region = regions[room]!
      const sampling = sampleSurface(triangles, region.surfaceId ? undefined : region.polygon)
      const weights = new Float32Array(triangles.length * 3)
      for (const window of windows) {
        const patch = preparePatch(
          sampling,
          window.position,
          4,
          occlusion,
          Math.min(1, window.area),
        )
        visibilityRays += patch.rays
        patch.values.forEach((value, i) => {
          weights[i] = weights[i]! + value
        })
      }
      let samples = 0,
        peak = 0
      for (const weight of weights)
        if (weight > 0) {
          samples++
          peak = Math.max(peak, weight)
        }
      add('floor', triangles, [0, 1, 0], {
        room,
        weights,
        samples,
        peak,
        probes: sampling.points.length,
      })
    })
  } else {
    const slabs = new Map<string, SurfaceTriangle[]>()
    for (const floor of floors) {
      const id = floor.surfaceId ?? `${floor.levelId ?? ''}:${floor.a[1]}`
      const slab = slabs.get(id) ?? []
      slab.push(floor)
      slabs.set(id, slab)
    }
    for (const triangles of slabs.values()) add('floor', triangles, [0, 1, 0])
  }
  for (const { normal, triangles } of wallResponsePlanes(request.walls))
    add('wall', triangles, normal)

  return {
    regions,
    sourceRooms,
    support,
    meshes,
    data: new Float32Array(data),
    occluderEnd,
    emitterStart,
    visibilityRays,
    preparedSources: sourceLimit,
    prepareMs: performance.now() - start,
  }
}
export type PreparedResponseCache = ReturnType<typeof prepareResponseCache>

export function responseCacheTransfers(cache: PreparedResponseCache) {
  return [
    cache.data.buffer,
    ...cache.meshes.flatMap(({ positions, window }) => [
      positions.buffer,
      ...(window ? [window.weights.buffer] : []),
    ]),
  ]
}
