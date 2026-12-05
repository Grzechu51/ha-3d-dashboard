import { expect, test } from 'bun:test'
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshBasicMaterial,
} from 'three'
import { buildManifest, validatePreparedGeometry } from './compiler-scene'

function interleavedModel() {
  const bytes = new ArrayBuffer(3 * 16)
  const values = new Float32Array(bytes)
  const colors = new Uint32Array(bytes)
  for (let vertex = 0; vertex < 3; vertex++) {
    values.set([vertex === 1 ? 1 : 0, vertex === 2 ? 1 : 0, 0], vertex * 4)
    colors[vertex * 4 + 3] = 0xffffffff
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new InterleavedBufferAttribute(new InterleavedBuffer(values, 4), 3, 0),
  )
  geometry.setAttribute(
    'normal',
    new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3),
  )
  const mesh = new Mesh(geometry, new MeshBasicMaterial())
  mesh.name = 'geometry_0'
  const owner = new Group()
  owner.userData = { pascalId: 'item_test', kind: 'item', label: 'Test item' }
  owner.add(mesh)
  return { owner, mesh }
}

test('validates interleaved positions without treating packed RGBA bytes as floats', () => {
  const { owner, mesh } = interleavedModel()
  const before = mesh.geometry.getAttribute('position').array.slice()
  const bytesBefore = new Uint8Array(before.buffer).slice()
  expect(Number.isNaN(before[3])).toBe(true)
  expect(validatePreparedGeometry(owner)).toEqual({
    meshes: 1,
    triangles: 1,
    texturedMaterials: 0,
    uv2Meshes: 0,
  })
  expect(new Uint8Array(mesh.geometry.getAttribute('position').array.buffer)).toEqual(bytesBefore)
})

test.each([
  'position',
  'normal',
  'uv',
  'uv1',
])('rejects a non-finite %s component and identifies its scene item', (name) => {
  const { owner, mesh } = interleavedModel()
  if (name.startsWith('uv'))
    mesh.geometry.setAttribute(name, new BufferAttribute(new Float32Array(6), 2))
  mesh.geometry.getAttribute(name).setX(1, Number.NaN)
  expect(() => validatePreparedGeometry(owner)).toThrow(
    `Non-finite ${name}: geometry_0 (item: Test item, item_test)`,
  )
})

test('LED strip calibration strengthens the common light response without changing legacy fixtures', () => {
  const intensities = ['ha3d-led-strip', 'ceiling-lamp'].map((assetId) => {
    const root = new Group()
    root.userData = { pascalId: 'lamp', kind: 'item' }
    const project = {
      graph: {
        nodes: {
          lamp: {
            id: 'lamp',
            type: 'item',
            parentId: null,
            asset: {
              id: assetId,
              dimensions: [1.2, 0.025, 0.045],
              interactive: { effects: [{ kind: 'light', offset: [0, 1, 0] }] },
            },
          },
        },
      },
      config: {
        bindings: [{ enabled: true, domain: 'light', nodeId: 'lamp', entityId: 'light.test' }],
      },
      identity: { id: 'test', revision: 1 },
      warnings: [],
      missingBindings: [],
    } as unknown as Parameters<typeof buildManifest>[1]
    const exported = buildManifest(root, project, '')
    const live = buildManifest(root, project, '', new Map([['lamp', root]]))
    expect(exported.emitters).toEqual(live.emitters)
    return exported.emitters[0].intensityCandela
  })
  expect(intensities).toEqual([300, 50])
})

test('a scaled and rotated LED exports its full emitting path identically for Edit and Dashboard', () => {
  const root = new Group()
  root.userData = { pascalId: 'strip', kind: 'item' }
  root.position.set(2, 3, 4)
  root.rotation.y = Math.PI / 2
  const project = {
    graph: {
      nodes: {
        strip: {
          id: 'strip',
          type: 'item',
          scale: [5, 1, 1],
          asset: {
            id: 'ha3d-led-strip',
            dimensions: [1.2, 0.025, 0.045],
            interactive: { effects: [{ kind: 'light', offset: [0, 0.002, 0] }] },
          },
        },
      },
    },
    config: {
      bindings: [{ enabled: true, domain: 'light', nodeId: 'strip', entityId: 'light.test' }],
    },
    identity: { id: 'test', revision: 1 },
    warnings: [],
    missingBindings: [],
  } as unknown as Parameters<typeof buildManifest>[1]
  const exported = buildManifest(root, project, '')
  expect(exported.emitters).toEqual(
    buildManifest(root, project, '', new Map([['strip', root]])).emitters,
  )
  const source = exported.emitters[0]
  expect(source.kind).toBe('line')
  expect(source.path[0][0]).toBeCloseTo(2)
  expect(source.path[1][0]).toBeCloseTo(2)
  expect(source.path[0][1]).toBeCloseTo(3.002)
  expect(Math.abs(source.path[0][2] - source.path[1][2])).toBeCloseTo(5.88)
})
