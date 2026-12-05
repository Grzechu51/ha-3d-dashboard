import { expect, test } from 'bun:test'
import { sha256 } from '@noble/hashes/sha256'
import { bytesToHex } from '@noble/hashes/utils'
import type { Ha3dStoredProject } from '../project-api'
import {
  lightSourceCount,
  previewEmitters,
  SCENE_COMPILER_VERSION,
  validateGlb,
  validateManifest,
} from './artifact'
import { frameSummary } from './diagnostics'
import { normalizePreviewLight, previewLightStateSignature } from './light-input'

function fixture() {
  const project = {
    id: 'home',
    revision: 131,
    scene: { nodes: { lamp: { type: 'item' } } },
    haConfig: {
      bindings: [{ nodeId: 'lamp', entityId: 'light.shared', domain: 'light', enabled: true }],
    },
  } as unknown as Ha3dStoredProject
  const json = JSON.stringify({
    asset: { version: '2.0' },
    nodes: [{ name: 'lamp' }],
    buffers: [{ byteLength: 0 }],
  })
  const padded = json.padEnd(Math.ceil(json.length / 4) * 4, ' ')
  const buffer = new ArrayBuffer(20 + padded.length),
    view = new DataView(buffer)
  for (const [offset, value] of [
    [0, 0x46546c67],
    [4, 2],
    [8, buffer.byteLength],
    [12, padded.length],
    [16, 0x4e4f534a],
  ])
    view.setUint32(offset, value, true)
  new Uint8Array(buffer, 20).set(new TextEncoder().encode(padded))
  const manifest = {
    version: 1,
    compilerVersion: SCENE_COMPILER_VERSION,
    coordinateSystem: { up: 'Y', handedness: 'right', units: 'meters' },
    source: { id: 'home', revision: 131, sha256: 'a'.repeat(64) },
    glb: { bytes: buffer.byteLength, sha256: bytesToHex(sha256(new Uint8Array(buffer))) },
    bounds: { min: [0, 0, 0], max: [10, 3, 10] },
    objects: [{ id: 'lamp', type: 'item', authoredVisible: true }],
    rooms: [
      {
        polygon: [
          [0, 0],
          [4, 0],
          [4, 4],
          [0, 4],
        ],
        matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, -2, 1],
      },
    ],
    emitters: Array.from({ length: 6 }, (_, i) => ({
      id: `lamp:${i}`,
      objectId: 'lamp',
      entityId: 'light.shared',
      position: [2, 2, 2],
      rangeMeters: 8,
      intensityCandela: 50,
    })),
    warnings: [],
    lighting: { exposure: 1 },
  }
  return { project, manifest, buffer }
}

test('current project and embedded GLB retain identities and SHA-256 works without secure-context crypto', () => {
  const { project, manifest, buffer } = fixture()
  const valid = validateManifest(manifest, project)
  expect(validateGlb(buffer, valid).nodes[0].name).toBe('lamp')
  new Uint8Array(buffer)[buffer.byteLength - 1] ^= 1
  expect(() => validateGlb(buffer, valid)).toThrow('hash')
})
test('wrong project, stale revision, incomplete geometry and foreign HA bindings fail closed', () => {
  const { project, manifest } = fixture()
  expect(() => validateManifest(manifest, { ...project, id: 'other' })).toThrow('another project')
  expect(() => validateManifest(manifest, { ...project, revision: 132 })).toThrow('revision')
  expect(() =>
    validateManifest(manifest, {
      ...project,
      scene: { nodes: { lamp: { type: 'item' }, wall: { type: 'wall' } } },
    }),
  ).toThrow('missing')
  manifest.emitters[0].entityId = 'light.foreign'
  expect(() => validateManifest(manifest, project)).toThrow('binding')
})
test('cover semantics must match the saved asset so stale or foreign motion metadata is rejected', () => {
  const { project, manifest } = fixture()
  const coverProject = {
    ...project,
    scene: { nodes: { lamp: { type: 'item', asset: { id: 'ha3d-roller-blind' } } } },
  }
  expect(() => validateManifest(manifest, coverProject)).toThrow('objects')
  const roller = { ...manifest, objects: [{ ...manifest.objects[0], cover: 'roller' }] }
  expect(validateManifest(roller, coverProject).objects[0].cover).toBe('roller')
  expect(() =>
    validateManifest(
      { ...roller, objects: [{ ...roller.objects[0], cover: 'venetian' }] },
      coverProject,
    ),
  ).toThrow('objects')
  expect(() => validateManifest(roller, project)).toThrow('objects')
})
test('duplicate identities and nonfinite emitter/room data are rejected', () => {
  const { project, manifest } = fixture()
  manifest.objects.push(manifest.objects[0])
  expect(() => validateManifest(manifest, project)).toThrow('objects')
  manifest.objects.pop()
  manifest.emitters[0].position[0] = NaN
  expect(() => validateManifest(manifest, project)).toThrow('emitter')
  manifest.emitters[0].position[0] = 2
  manifest.rooms[0].matrix[0] = Infinity
  expect(() => validateManifest(manifest, project)).toThrow('room')
})

test('nonfinite or incomplete LED paths cannot enter a prepared scene', () => {
  const { project, manifest } = fixture()
  for (const path of [
    [[0, 2, 0]],
    [
      [0, 2, 0],
      [NaN, 2, 0],
    ],
  ]) {
    const invalid = { ...manifest, emitters: [{ ...manifest.emitters[0], path }] }
    expect(() => validateManifest(invalid, project)).toThrow('emitter')
  }
})
test('external GLB resources are rejected even with a matching content hash', () => {
  const { project, manifest, buffer } = fixture()
  const json = JSON.stringify({
    nodes: [{ name: 'lamp' }],
    images: [{ uri: 'https://private.invalid/image' }],
  })
  const padded = json.padEnd(Math.ceil(json.length / 4) * 4, ' ')
  const external = new ArrayBuffer(20 + padded.length)
  new Uint8Array(external, 0, 20).set(new Uint8Array(buffer, 0, 20))
  const view = new DataView(external)
  view.setUint32(8, external.byteLength, true)
  view.setUint32(12, padded.length, true)
  new Uint8Array(external, 20).set(new TextEncoder().encode(padded))
  manifest.glb = {
    bytes: external.byteLength,
    sha256: bytesToHex(sha256(new Uint8Array(external))),
  }
  expect(() => validateGlb(external, validateManifest(manifest, project))).toThrow('external')
})
test('stress adds ten labelled world-space emitters without changing project sources', () => {
  const { project, manifest } = fixture(),
    before = JSON.stringify(manifest)
  const sources = previewEmitters(validateManifest(manifest, project))
  expect(sources).toHaveLength(16)
  expect(sources.filter((s) => s.testOnly)).toHaveLength(10)
  expect(sources[6].position[1]).toBe(2.1)
  expect(sources[6].position[2]).toBe(0)
  expect(JSON.stringify(manifest)).toBe(before)
  expect(sources.slice(0, 6).every((s) => s.entityId === 'light.shared')).toBe(true)
})
test('100 test sources are deterministic, transformed into rooms and cannot mutate physical emitters', () => {
  const { project, manifest } = fixture()
  const valid = validateManifest(manifest, project),
    before = JSON.stringify(manifest)
  const sources = previewEmitters(valid, 100)
  expect(sources).toHaveLength(100)
  expect(sources).toEqual(previewEmitters(valid, 100))
  expect(
    sources
      .slice(16)
      .every(
        (s) => s.position[0] > 5 && s.position[0] < 9 && s.position[2] > -2 && s.position[2] < 2,
      ),
  ).toBe(true)
  sources[0].position[0] = 500
  expect(JSON.stringify(manifest)).toBe(before)
  expect(sources.slice(6).every((s) => s.testOnly && !s.objectId)).toBe(true)
})

test('6/16/50/100 budgets keep every physical emitter even above a diagnostic limit', () => {
  expect(
    ['REAL', 'STRESS', 'STRESS50', 'STRESS100'].map((mode) =>
      lightSourceCount(mode as 'REAL' | 'STRESS' | 'STRESS50' | 'STRESS100', 6),
    ),
  ).toEqual([6, 16, 50, 100])
  expect(lightSourceCount('STRESS50', 80)).toBe(80)
  expect(lightSourceCount('STRESS', 100)).toBe(100)
})

test('live HA states preserve OFF/unavailable, RGBW energy, CCT and brightness', () => {
  const entity = {
    entityId: 'light.shared',
    state: 'on',
    attributes: { brightness: 255, rgb_color: [20, 80, 255] },
  }
  const rgb = normalizePreviewLight(entity)
  const rgbw = normalizePreviewLight({
    ...entity,
    attributes: { brightness: 255, rgbw_color: [20, 80, 255, 80] },
  })
  expect(rgbw.brightness).toBeGreaterThan(rgb.brightness)
  expect(rgbw.color).not.toBe(rgb.color)
  expect(normalizePreviewLight({ ...entity, state: 'off' }).brightness).toBe(0)
  expect(normalizePreviewLight({ ...entity, state: 'unavailable' }).brightness).toBe(0)
  expect(normalizePreviewLight(undefined).brightness).toBe(0)
  expect(normalizePreviewLight({ ...entity, attributes: { brightness: 64 } }).brightness).toBe(
    64 / 255,
  )
  expect(
    normalizePreviewLight({ ...entity, attributes: { color_temp_kelvin: 2700 } }).color,
  ).not.toBe(normalizePreviewLight({ ...entity, attributes: { color_temp_kelvin: 6500 } }).color)
})
test('unrelated HA attributes do not invalidate visuals while state, color, brightness and labels do', () => {
  const entity = {
    entityId: 'light.test',
    state: 'on',
    attributes: { brightness: 255, rgb_color: [20, 80, 255], friendly_name: 'Desk' },
  }
  const key = previewLightStateSignature(entity)
  expect(
    previewLightStateSignature({ ...entity, attributes: { ...entity.attributes, unrelated: 123 } }),
  ).toBe(key)
  expect(previewLightStateSignature({ ...entity, state: 'off' })).not.toBe(key)
  for (const changed of [
    { brightness: 64 },
    { rgb_color: [255, 80, 20] },
    { friendly_name: 'Dining' },
  ])
    expect(
      previewLightStateSignature({ ...entity, attributes: { ...entity.attributes, ...changed } }),
    ).not.toBe(key)
})

test('telemetry uses frame intervals and p95, retaining repeated render passes', () => {
  const frames = Array.from({ length: 20 }, (_, i) => ({
    frameMs: i + 1,
    cpuSubmitMs: 2,
    drawCalls: 322,
    renderedTriangles: 110841,
  }))
  const result = frameSummary(frames)
  expect(result.meanFrameMs).toBe(10.5)
  expect(result.p95FrameMs).toBe(19)
  expect(result.fps).toBeCloseTo(1000 / 10.5)
  expect(result.renderedTriangles).toBe(110841)
  expect(frameSummary([]).fps).toBeNull()
})
