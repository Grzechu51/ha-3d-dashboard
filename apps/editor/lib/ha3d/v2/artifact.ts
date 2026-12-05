import { sha256 } from '@noble/hashes/sha256'
import { bytesToHex } from '@noble/hashes/utils'
import { type CoverAssetKind, coverAssetKind } from '../cover-assets'
import {
  type ContactOpeningKind,
  contactOpeningKind,
  contactOpeningRestPose,
} from '../opening-contact'
import { type PoweredDeviceKind, poweredDeviceKindForNode } from '../powered-device'
import type { Ha3dStoredProject } from '../project-api'
import { isSprinkler } from '../sprinkler-asset'

export const SCENE_COMPILER_VERSION = 18
export type Vec3Tuple = [number, number, number]
export type PreviewEmitter = {
  id: string
  objectId?: string
  entityId: string
  position: Vec3Tuple
  path?: Vec3Tuple[]
  rangeMeters: number
  intensityCandela: number
  levelId?: string | null
  testOnly?: boolean
}
export type PreviewManifest = {
  version: 1
  compilerVersion: number
  coordinateSystem: { up: 'Y'; handedness: 'right'; units: 'meters' }
  source: { id: string; revision: number; sha256: string }
  glb: { bytes: number; sha256: string }
  bounds: { min: Vec3Tuple; max: Vec3Tuple }
  objects: {
    id: string
    type: string
    parentId?: string | null
    authoredVisible: boolean
    cover?: CoverAssetKind
    sprinkler?: true
    poweredDevice?: PoweredDeviceKind
    contactOpeningRestPose?: number
    contactOpeningKind?: ContactOpeningKind
  }[]
  rooms: { polygon: [number, number][]; matrix: number[]; levelId?: string | null }[]
  emitters: PreviewEmitter[]
  warnings: string[]
  lighting: { exposure: number }
}

const tuple = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) && value.length === length && value.every(Number.isFinite)

export function validateManifest(raw: unknown, project: Ha3dStoredProject): PreviewManifest {
  const m = raw as PreviewManifest
  if (
    m?.version !== 1 ||
    m.coordinateSystem?.up !== 'Y' ||
    m.coordinateSystem.handedness !== 'right' ||
    m.coordinateSystem.units !== 'meters'
  ) {
    throw new Error('Unsupported V2 scene manifest')
  }
  if (m.source?.id !== project.id || m.source.revision !== project.revision) {
    throw new Error('Preview is for another project or revision. Recompile the current HA export.')
  }
  if (m.compilerVersion !== SCENE_COMPILER_VERSION)
    throw new Error('The scene was prepared by another compiler version. Recompile it.')
  if (
    !/^[a-f0-9]{64}$/.test(m.glb?.sha256) ||
    !Number.isInteger(m.glb.bytes) ||
    m.glb.bytes < 20 ||
    m.glb.bytes > 128 * 1024 * 1024
  )
    throw new Error('Invalid GLB identity')
  if (
    !tuple(m.bounds?.min, 3) ||
    !tuple(m.bounds?.max, 3) ||
    ([0, 1, 2] as const).some((i) => m.bounds.min[i] > m.bounds.max[i])
  )
    throw new Error('Invalid scene bounds')
  if (
    !Array.isArray(m.objects) ||
    !m.objects.length ||
    !Array.isArray(m.emitters) ||
    m.emitters.length > 100 ||
    !Array.isArray(m.rooms) ||
    !Array.isArray(m.warnings) ||
    !m.warnings.every((w) => typeof w === 'string') ||
    !Number.isFinite(m.lighting?.exposure) ||
    m.lighting.exposure <= 0
  )
    throw new Error('Invalid scene semantics')
  const nodes = project.scene?.nodes as
    | Record<
        string,
        {
          type: string
          asset?: { id: string }
          doorType?: unknown
          windowType?: unknown
          casementStyle?: unknown
        }
      >
    | undefined
  if (!nodes) throw new Error('Selected HA project has no scene')
  const ids = new Set<string>()
  for (const object of m.objects) {
    const node = object && nodes[object.id]
    const restPose = contactOpeningRestPose(node)
    const kind =
      restPose !== undefined && node ? contactOpeningKind({ ...node, type: node.type }) : undefined
    if (
      !object ||
      typeof object.id !== 'string' ||
      ids.has(object.id) ||
      nodes[object.id]?.type !== object.type ||
      (object.cover ?? null) !== coverAssetKind(nodes[object.id]?.asset?.id) ||
      object.sprinkler !== (isSprinkler(node) ? true : undefined) ||
      object.poweredDevice !== poweredDeviceKindForNode(node) ||
      object.contactOpeningRestPose !== restPose ||
      object.contactOpeningKind !== kind
    )
      throw new Error('Manifest objects do not match the HA scene')
    ids.add(object.id)
  }
  const excluded = new Set(['guide', 'scan', 'measurement', 'construction-dimension'])
  if (Object.entries(nodes).some(([id, node]) => !excluded.has(node.type) && !ids.has(id))) {
    throw new Error('Manifest is missing HA scene objects')
  }
  const emitterIds = new Set<string>()
  for (const source of m.emitters) {
    if (
      !source ||
      typeof source.id !== 'string' ||
      emitterIds.has(source.id) ||
      !ids.has(source.objectId ?? '') ||
      !tuple(source.position, 3) ||
      (source.path !== undefined &&
        (!Array.isArray(source.path) ||
          source.path.length < 2 ||
          source.path.length > 3 ||
          !source.path.every((point) => tuple(point, 3)))) ||
      !Number.isFinite(source.rangeMeters) ||
      source.rangeMeters <= 0 ||
      !Number.isFinite(source.intensityCandela) ||
      source.intensityCandela < 0 ||
      !project.haConfig.bindings.some(
        (b) =>
          b.enabled &&
          b.domain === 'light' &&
          b.nodeId === source.objectId &&
          b.entityId === source.entityId,
      )
    ) {
      throw new Error('Invalid emitter or HA binding')
    }
    emitterIds.add(source.id)
  }
  for (const room of m.rooms) {
    if (
      !tuple(room.matrix, 16) ||
      !Array.isArray(room.polygon) ||
      room.polygon.length < 3 ||
      !room.polygon.every((point) => tuple(point, 2))
    )
      throw new Error('Invalid room transform')
  }
  return m
}

export function validateGlb(buffer: ArrayBuffer, manifest: PreviewManifest) {
  if (
    buffer.byteLength !== manifest.glb.bytes ||
    bytesToHex(sha256(new Uint8Array(buffer))) !== manifest.glb.sha256
  )
    throw new Error('GLB hash or size mismatch')
  const view = new DataView(buffer)
  if (
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== buffer.byteLength ||
    view.getUint32(16, true) !== 0x4e4f534a
  ) {
    throw new Error('Invalid GLB header')
  }
  const length = view.getUint32(12, true)
  if (20 + length > buffer.byteLength) throw new Error('Invalid GLB JSON chunk')
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)))
  if ([...(json.buffers ?? []), ...(json.images ?? [])].some((asset) => asset.uri)) {
    throw new Error('Preview requires embedded GLB resources; external asset URLs are rejected')
  }
  const names = new Set((json.nodes ?? []).map((node: { name?: string }) => node.name))
  if (manifest.objects.some((object) => !names.has(object.id)))
    throw new Error('GLB is missing semantic object IDs')
  return json
}

export function previewEmitters(manifest: PreviewManifest, total = 16): PreviewEmitter[] {
  const sources = manifest.emitters.map((source) => ({
    ...source,
    position: [...source.position] as Vec3Tuple,
    testOnly: false,
  }))
  if (!manifest.rooms.length) return sources
  for (let index = sources.length; index < total; index++) {
    const room = manifest.rooms[(index - manifest.emitters.length) % manifest.rooms.length]!
    const center = room.polygon.reduce<[number, number]>(
      (sum, p) => [sum[0] + p[0] / room.polygon.length, sum[1] + p[1] / room.polygon.length],
      [0, 0],
    )
    let x = center[0] + 0.12 * Math.floor(index / manifest.rooms.length),
      z = center[1]
    if (index >= 16) {
      const minX = Math.min(...room.polygon.map((p) => p[0])),
        maxX = Math.max(...room.polygon.map((p) => p[0]))
      const minZ = Math.min(...room.polygon.map((p) => p[1])),
        maxZ = Math.max(...room.polygon.map((p) => p[1]))
      const contains = (px: number, pz: number) => {
        let inside = false
        for (let a = 0, b = room.polygon.length - 1; a < room.polygon.length; b = a++) {
          const p = room.polygon[a]!,
            q = room.polygon[b]!
          if (p[1] > pz !== q[1] > pz && px < ((q[0] - p[0]) * (pz - p[1])) / (q[1] - p[1]) + p[0])
            inside = !inside
        }
        return inside
      }
      for (let attempt = 0; attempt < 128; attempt++) {
        const seed = index + attempt * 101
        const candidateX = minX + (maxX - minX) * (0.1 + 0.8 * ((seed * 0.61803398875) % 1))
        const candidateZ = minZ + (maxZ - minZ) * (0.1 + 0.8 * ((seed * 0.41421356237) % 1))
        if (contains(candidateX, candidateZ)) {
          x = candidateX
          z = candidateZ
          break
        }
      }
    }
    const y = 2.1
    const m = room.matrix
    sources.push({
      id: `stress:${index}`,
      entityId: `test.stress_${index}`,
      testOnly: true,
      levelId: room.levelId,
      position: [
        m[0]! * x + m[4]! * y + m[8]! * z + m[12]!,
        m[1]! * x + m[5]! * y + m[9]! * z + m[13]!,
        m[2]! * x + m[6]! * y + m[10]! * z + m[14]!,
      ],
      rangeMeters: 8,
      intensityCandela: 50,
    })
  }
  return sources
}

export const QUALITY_PROFILES = {
  Low: { dpr: 0.75, responseCellMeters: 0.6 },
  Medium: { dpr: 1, responseCellMeters: 0.35 },
  High: { dpr: 1.5, responseCellMeters: 0.25 },
  Ultra: { dpr: 2, responseCellMeters: 0.18 },
} as const
export type PreviewQuality = keyof typeof QUALITY_PROFILES

const STRESS_SOURCE_COUNTS = { STRESS: 16, STRESS50: 50, STRESS100: 100 } as const
export type LightMode = 'REAL' | keyof typeof STRESS_SOURCE_COUNTS
export function lightSourceCount(mode: LightMode, physical: number) {
  return mode === 'REAL' ? physical : Math.max(physical, STRESS_SOURCE_COUNTS[mode])
}
