import * as pc from 'playcanvas'
import type { PreviewEmitter, PreviewManifest, Vec3Tuple } from './artifact'
import {
  distance,
  polygonContains,
  StaticOcclusion,
  type SurfaceTriangle,
  subdivideFloor,
} from './occlusion'
import type { PreparedResponseCache, ResponseCacheRequest } from './response-cache'
import { type ResponseRegion, regionContains, responseRegions } from './response-regions'
import { type WindowPortal, windowHasSky } from './response-sampling'
import { responseDataTexture, surfaceResponseMaterial } from './response-shader'
import type { previewEnvironment } from './solar'
import { SCENE_LIGHTING, type SceneMood, sceneSemantics } from './stylized'

export type LampResponse = { energy: number; color: Vec3Tuple }
type ResponseMesh = PreparedResponseCache['meshes'][number] & {
  entity: pc.Entity
  active: boolean
}
const structural = new Set(['wall', 'slab', 'ceiling', 'roof', 'door', 'window'])
const axes = [0, 1, 2] as const
export type SurfaceRanges = ReadonlyMap<pc.MeshInstance, { start: number; count: number }>

export function extractSurfaces(
  root: pc.Entity,
  manifest: PreviewManifest,
  ranges?: SurfaceRanges,
  visibleOnly = false,
) {
  const occluders: SurfaceTriangle[] = [],
    floors: SurfaceTriangle[] = [],
    walls: SurfaceTriangle[] = []
  const point = new pc.Vec3()
  const glazing = new Map<string, WindowPortal>()
  const objects = new Map(manifest.objects.map((object) => [object.id, object]))
  for (const component of root.findComponents('render') as pc.RenderComponent[]) {
    if (visibleOnly && (!component.enabled || !component.entity.enabled)) continue
    const semantic = sceneSemantics(component.entity, manifest)
    if (!semantic || !structural.has(semantic.type)) continue
    let level = semantic
    while (level.parentId && level.type !== 'level')
      level = objects.get(level.parentId) ?? { ...level, parentId: null }
    for (const instance of component.meshInstances) {
      const material = instance.material as pc.StandardMaterial
      const glass =
        semantic.type === 'window' && (material.refraction >= 0.95 || material.opacity < 0.5)
      const mesh = instance.mesh
      if (!mesh) continue
      const primitive = mesh.primitive[pc.RENDERSTYLE_SOLID]
      if (primitive?.type !== pc.PRIMITIVE_TRIANGLES) continue
      const vertices: number[] = [],
        indices: number[] = []
      mesh.getPositions(vertices)
      mesh.getIndices(indices)
      const matrix = instance.node.getWorldTransform()
      const position = (index: number): Vec3Tuple =>
        matrix
          .transformPoint(
            point.set(vertices[index * 3]!, vertices[index * 3 + 1]!, vertices[index * 3 + 2]!),
          )
          .toArray() as Vec3Tuple
      const range = ranges?.get(instance) ?? { start: primitive.base, count: primitive.count }
      for (let i = range.start; i < range.start + range.count; i += 3) {
        const index = (at: number) => (primitive.indexed ? indices[at]! : at)
        const triangle: SurfaceTriangle = {
          a: position(index(i)),
          b: position(index(i + 1)),
          c: position(index(i + 2)),
          kind: semantic.type,
          surfaceId: semantic.id,
          levelId: level.type === 'level' ? level.id : null,
        }
        const [a, b, c] = [triangle.a, triangle.b, triangle.c]
        const x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
        const y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
        const z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if (glass) {
          const length = Math.hypot(x, y, z),
            area = length / 2
          if (area > (glazing.get(semantic.id)?.area ?? 0))
            glazing.set(semantic.id, {
              position: axes.map((axis) => (a[axis] + b[axis] + c[axis]) / 3) as Vec3Tuple,
              normal: [x / length, y / length, z / length],
              area,
            })
          continue
        }
        occluders.push(triangle)
        if (semantic.type === 'slab' && semantic.authoredVisible && y > 0.85 * Math.hypot(x, y, z))
          floors.push(triangle)
        if (semantic.type === 'wall' && semantic.authoredVisible) walls.push(triangle)
      }
    }
  }
  const occlusion = new StaticOcclusion(occluders)
  const windows = [...glazing.values()].filter((portal) =>
    windowHasSky(
      portal,
      occlusion,
      Math.max(8, distance(manifest.bounds.min, manifest.bounds.max) * 2),
    ),
  )
  return { occlusion, floors, walls, windows, glazingCount: glazing.size }
}

export class SurfaceResponse {
  private rooms: ResponseRegion[]
  private meshes: ResponseMesh[] = []
  private material = surfaceResponseMaterial()
  private staticData?: pc.Texture
  private lampData?: pc.Texture
  private surfaces: ReturnType<typeof extractSurfaces>
  private sourceRooms: number[] = []
  private edgeMeters = 0.35
  private preparedSources = 0
  private sourceLimit: number
  private levelId: string | null = null
  private labelOcclusion: StaticOcclusion | null = null
  private support: PreparedResponseCache['support'] = []
  private worker = new Worker(new URL('./ha3d-response-worker.js', import.meta.url), {
    type: 'module',
  })
  private queued?: { id: number; request: ResponseCacheRequest }
  private requestId = 0
  private busy = false
  private pending = false
  private disposed = false
  private cacheError: string | null = null
  private installMs = 0
  private lampDataUploads = 0
  private latestUpdate?: {
    lamps: LampResponse[]
    mood: SceneMood
    windowLight: boolean
    environment?: ReturnType<typeof previewEnvironment>
  }
  generation = 0
  prepareMs = 0
  testRelocations = 0
  visibilityRays = 0
  testPlacementMs = 0
  constructor(
    private app: pc.Application,
    private root: pc.Entity,
    private manifest: PreviewManifest,
    readonly sources: PreviewEmitter[],
    private ranges?: SurfaceRanges,
  ) {
    this.sourceLimit = sources.filter((s) => !s.testOnly).length
    this.surfaces = extractSurfaces(root, manifest, this.ranges)
    this.rooms = responseRegions(manifest, this.surfaces.floors)
    const placementStart = performance.now()
    this.prepareTestPositions()
    this.testPlacementMs = performance.now() - placementStart
    this.worker.onmessage = (
      event: MessageEvent<{ id: number; cache?: PreparedResponseCache; error?: string }>,
    ) => {
      if (this.disposed) return
      this.busy = false
      if (this.queued?.id !== event.data.id) {
        this.dispatch()
        return
      }
      this.queued = undefined
      this.pending = false
      if (event.data.error || !event.data.cache) {
        this.cacheError = event.data.error ?? 'Missing light response cache'
        return
      }
      try {
        this.install(event.data.cache)
      } catch (cause) {
        this.cacheError = cause instanceof Error ? cause.message : String(cause)
      }
    }
    this.worker.onerror = (event) => {
      this.cacheError = event.message
      this.busy = this.pending = false
      this.queued = undefined
    }
  }
  rebuild(edgeMeters = this.edgeMeters, geometryChanged = false) {
    this.edgeMeters = edgeMeters
    if (geometryChanged) this.surfaces = extractSurfaces(this.root, this.manifest, this.ranges)
    this.queueCache()
  }
  private queueCache() {
    this.pending = true
    this.cacheError = null
    this.queued = {
      id: ++this.requestId,
      request: {
        manifest: this.manifest,
        floors: this.surfaces.floors,
        walls: this.surfaces.walls,
        occluders: this.surfaces.occlusion.triangles,
        windows: this.surfaces.windows,
        sources: this.sources,
        sourceLimit: this.sourceLimit,
        edgeMeters: this.edgeMeters,
      },
    }
    this.dispatch()
  }
  private dispatch() {
    if (this.busy || !this.queued || this.disposed) return
    this.busy = true
    this.worker.postMessage(this.queued)
  }
  private install(cache: PreparedResponseCache) {
    const start = performance.now()
    const device = this.app.graphicsDevice
    const initializeLampData = !this.lampData
    this.lampData ??= responseDataTexture(
      device,
      'HA3D lamp states',
      new Float32Array(this.sources.length * 4),
    )
    const staticData = responseDataTexture(device, 'HA3D geometry and light paths', cache.data)
    this.staticData?.destroy()
    this.staticData = staticData
    this.material.setParameter('uResponseData', staticData)
    this.material.setParameter('uResponseLamps', this.lampData)
    this.material.setParameter('uOccluderEnd', cache.occluderEnd)
    this.material.setParameter('uEmitterStart', cache.emitterStart)
    this.clearMeshes()
    this.rooms = cache.regions
    this.sourceRooms = cache.sourceRooms
    this.support = cache.support
    this.visibilityRays = cache.visibilityRays
    this.preparedSources = cache.preparedSources
    this.prepareMs = cache.prepareMs
    for (const response of cache.meshes) {
      const mesh = new pc.Mesh(device)
      mesh.setPositions(response.positions)
      mesh.setUvs(
        0,
        response.window?.weights.map((weight) => -Math.expm1(-weight)) ??
          new Float32Array(response.positions.length / 3),
        1,
      )
      mesh.update(pc.PRIMITIVE_TRIANGLES)
      const entity = new pc.Entity(`V2 local ${response.surface} response`)
      const instance = new pc.MeshInstance(mesh, this.material, entity)
      instance.castShadow = false
      instance.pick = false
      instance.setParameter('uSourceStart', response.sourceStart)
      instance.setParameter('uSourceCount', response.sourceIndices.length)
      instance.setParameter('uReceiverNormal', new Float32Array(response.normal))
      entity.addComponent('render', { meshInstances: [instance], castShadows: false })
      this.app.root.addChild(entity)
      entity.enabled = false
      this.meshes.push({ ...response, entity, active: false })
    }
    if (this.latestUpdate) {
      const { lamps, mood, windowLight, environment } = this.latestUpdate
      this.update(lamps, mood, windowLight, environment, initializeLampData)
    }
    this.installMs = performance.now() - start
    this.generation++
  }
  ensureSources(limit: number) {
    const next = Math.min(limit, this.sources.length)
    const changed = next !== this.sourceLimit
    this.sourceLimit = next
    if (next > this.preparedSources && (!this.pending || changed)) this.queueCache()
  }
  private prepareTestPositions() {
    const candidates = new Map<string, Vec3Tuple[]>()
    const testRooms = this.rooms.slice(0, this.manifest.rooms.length)
    const floorAt = (position: Vec3Tuple, room: ResponseRegion) => {
      let best: Vec3Tuple | undefined
      for (const t of this.surfaces.floors) {
        if (!polygonContains(position, [t.a, t.b, t.c])) continue
        const a = axes.map((i) => t.b[i] - t.a[i]) as Vec3Tuple,
          b = axes.map((i) => t.c[i] - t.a[i]) as Vec3Tuple
        const nx = a[1] * b[2] - a[2] * b[1],
          ny = a[2] * b[0] - a[0] * b[2],
          nz = a[0] * b[1] - a[1] * b[0]
        const y = t.a[1] - (nx * (position[0] - t.a[0]) + nz * (position[2] - t.a[2])) / ny
        if (Math.abs(y - room.floorY) > 0.6 || y >= position[1] - 0.15) continue
        if (!best || y + 0.008 > best[1]) best = [position[0], y + 0.008, position[2]]
      }
      return best
    }
    const safe = (position: Vec3Tuple, room: ResponseRegion) => {
      if (!regionContains(room, position)) return false
      for (const axis of [0, 2] as const) {
        const a = [...position] as Vec3Tuple,
          b = [...position] as Vec3Tuple
        a[axis] -= 0.15
        b[axis] += 0.15
        if (this.surfaces.occlusion.blocked(a, b)) return false
      }
      for (const [dx, dz] of [
        [0, 0],
        [-0.35, -0.35],
        [0.35, -0.35],
        [0.35, 0.35],
        [-0.35, 0.35],
      ] as const) {
        const floor = floorAt([position[0] + dx, position[1], position[2] + dz], room)
        if (
          !floor ||
          !regionContains(room, floor, true) ||
          this.surfaces.occlusion.blocked(position, floor)
        )
          return false
      }
      return true
    }
    this.sources.forEach((source, index) => {
      if (!source.testOnly || !testRooms.length) return
      const roomIndex = (index - this.manifest.emitters.length) % testRooms.length,
        room = testRooms[roomIndex]!
      if (safe(source.position, room)) return
      const key = `${roomIndex}:${source.position[1]}`
      let available = candidates.get(key)
      if (!available) {
        available = []
        for (const floor of this.surfaces.floors)
          for (const t of subdivideFloor(floor, 0.6)) {
            const candidate: Vec3Tuple = [
              (t.a[0] + t.b[0] + t.c[0]) / 3,
              source.position[1],
              (t.a[2] + t.b[2] + t.c[2]) / 3,
            ]
            if (safe(candidate, room)) available.push(candidate)
          }
        candidates.set(key, available)
      }
      if (available.length) {
        source.position = [...available[(index * 37) % available.length]!]
        this.testRelocations++
      }
    })
  }
  update(
    lamps: LampResponse[],
    mood: SceneMood,
    windowLight: boolean,
    environment?: ReturnType<typeof previewEnvironment>,
    force = false,
  ) {
    const previous = this.latestUpdate
    this.latestUpdate = { lamps, mood, windowLight, environment }
    const base = environment ?? SCENE_LIGHTING[mood]
    const previousBase = previous?.environment ?? SCENE_LIGHTING[previous?.mood ?? mood]
    const daylight = environment?.daylight ?? (mood === 'Day' ? 1 : 0)
    if (
      force ||
      !previous ||
      daylight !== (previous.environment?.daylight ?? (previous.mood === 'Day' ? 1 : 0))
    )
      this.material.setParameter('uLampAlpha', 0.5 + (0.32 - 0.5) * daylight)
    if (
      force ||
      windowLight !== previous?.windowLight ||
      (windowLight &&
        (base.windowAlpha !== previousBase.windowAlpha ||
          base.windowColor.some((channel, i) => channel !== previousBase.windowColor[i])))
    )
      this.material.setParameter(
        'uWindow',
        Float32Array.of(...base.windowColor, windowLight ? base.windowAlpha : 0),
      )
    const lampsChanged = lamps.some(({ energy, color }, index) => {
      const old = previous?.lamps[index]
      return (
        energy !== old?.energy ||
        (energy > 0 && color.some((channel, i) => channel !== old?.color[i]))
      )
    })
    if (this.lampData && (force || lampsChanged)) {
      const pixels = this.lampData.lock() as Float32Array
      for (const [i, { energy, color }] of lamps.entries()) {
        pixels.set(color, i * 4)
        pixels[i * 4 + 3] = energy
      }
      this.lampData.unlock()
      this.lampDataUploads++
    }
    for (const response of this.meshes) {
      response.active =
        (windowLight && !!response.window?.samples) ||
        response.sourceIndices.some((i) => (lamps[i]?.energy ?? 0) > 0)
      response.entity.enabled = response.active && this.levelVisible(response.levelId)
    }
  }
  blocks(start: Vec3Tuple, end: Vec3Tuple, ignoreCutaway = false) {
    return (this.labelOcclusion ?? this.surfaces.occlusion).blocked(start, end, ignoreCutaway)
  }
  private levelVisible(levelId: string | null | undefined) {
    return !this.levelId || !levelId || levelId === this.levelId
  }
  level(id: string | null) {
    this.levelId = id
    for (const response of this.meshes)
      response.entity.enabled = response.active && this.levelVisible(response.levelId)
    // Isolation hides floors for viewing; the physical building still occludes its lamps and daylight.
    this.labelOcclusion = id
      ? extractSurfaces(this.root, this.manifest, this.ranges, true).occlusion
      : null
  }
  evidence() {
    return this.support.map((s) => ({ ...s }))
  }
  regions() {
    return { polygons: this.rooms.map((r) => r.polygon), sourceRooms: [...this.sourceRooms] }
  }
  snapshot() {
    return {
      meshes: this.meshes.length,
      visibleMeshes: this.meshes.filter((m) => m.entity.enabled).length,
      vertices: this.meshes.reduce((n, m) => n + m.positions.length / 3, 0),
      cellMeters: this.edgeMeters,
      cached: !this.pending,
      pending: this.pending,
      cacheError: this.cacheError,
      mainThreadInstallMs: this.installMs,
      generation: this.generation,
      prepareMs: this.prepareMs,
      structuralTriangles: this.surfaces.occlusion.triangles.length,
      floorTriangles: this.surfaces.floors.length,
      wallMeshes: this.meshes.filter((m) => m.surface === 'wall').length,
      visibleWallMeshes: this.meshes.filter((m) => m.surface === 'wall' && m.entity.enabled).length,
      lampDataUploads: this.lampDataUploads,
      windowPortals: this.surfaces.glazingCount,
      exposedWindows: this.surfaces.windows.length,
      windowSupport: this.meshes.flatMap(({ window }) =>
        window
          ? [
              {
                room: window.room,
                litSamples: window.samples,
                maximum: window.peak,
              },
            ]
          : [],
      ),
      visibilityRays: this.visibilityRays,
      uniqueProbes: this.meshes.reduce((n, m) => n + (m.window?.probes ?? 0), 0),
      testRelocations: this.testRelocations,
      testPlacementMs: this.testPlacementMs,
      preparedSources: this.preparedSources,
      unsupportedSources: this.support
        .slice(0, this.sourceLimit)
        .filter((s) => !s.floorReceivers && !s.wallReceivers).length,
    }
  }
  private clearMeshes() {
    for (const response of this.meshes) response.entity.destroy()
    this.meshes = []
  }
  dispose() {
    this.disposed = true
    this.worker.terminate()
    this.clearMeshes()
    this.staticData?.destroy()
    this.lampData?.destroy()
    this.material.destroy()
  }
}
