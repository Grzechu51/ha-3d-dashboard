import { expect, test } from 'bun:test'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshBasicMaterial,
} from 'three'
import {
  attributeValues,
  geometryIndices,
  geometryParts,
  geometryVersion,
  posedPositions,
} from './editor-geometry'

test('interleaved and normalized vertex data keep their numeric meaning in PlayCanvas', () => {
  const buffer = new InterleavedBuffer(new Float32Array([99, 1, 2, 3, 88, 4, 5, 6]), 4)
  expect([...attributeValues(new InterleavedBufferAttribute(buffer, 3, 1))]).toEqual([
    1, 2, 3, 4, 5, 6,
  ])
  expect([...attributeValues(new BufferAttribute(new Uint8Array([255, 0, 255]), 3, true))]).toEqual(
    [1, 0, 1],
  )
})

test('material slots intersect the authored draw range without duplicating all faces', () => {
  const geometry = new BoxGeometry()
  geometry.setDrawRange(9, 9)
  expect(geometryParts(geometry, true)).toEqual([
    { start: 9, count: 3, material: 1 },
    { start: 12, count: 6, material: 2 },
  ])
  expect(geometryParts(geometry, false)).toEqual([{ start: 9, count: 9, material: 0 }])
  geometry.setDrawRange(100, 10)
  expect(geometryParts(geometry, true)).toEqual([])
})

test('in-place geometry edits and changing slot allocation invalidate GPU geometry', () => {
  const geometry = new BoxGeometry()
  const previous = geometryVersion(geometry)
  geometry.attributes.position.needsUpdate = true
  expect(geometryVersion(geometry)).not.toBe(previous)
  const next = geometryVersion(geometry)
  geometry.groups[0].count = 3
  expect(geometryVersion(geometry)).not.toBe(next)
  const slotVersion = geometryVersion(geometry)
  geometry.setAttribute('position', geometry.attributes.position.clone())
  expect(geometryVersion(geometry)).not.toBe(slotVersion)
})

test('non-indexed CSG material groups address their own faces through indexed draw commands', () => {
  const geometry = new BoxGeometry().toNonIndexed()
  const indices = geometryIndices(geometry)
  const parts = geometryParts(geometry, true)
  expect(parts.map((part) => indices.slice(part.start, part.start + part.count))).toEqual([
    [0, 1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10, 11],
    [12, 13, 14, 15, 16, 17],
    [18, 19, 20, 21, 22, 23],
    [24, 25, 26, 27, 28, 29],
    [30, 31, 32, 33, 34, 35],
  ])
  expect(geometry.index).toBeNull()
  const indexed = new BoxGeometry()
  expect(geometryIndices(indexed)).toEqual(Array.from(indexed.index!.array))
})

test('morph previews deform owned output without changing the source mesh', () => {
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3),
  )
  geometry.morphAttributes.position = [
    new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2, 0, 0, 2]), 3),
  ]
  geometry.morphTargetsRelative = true
  const mesh = new Mesh(geometry, new MeshBasicMaterial())
  mesh.morphTargetInfluences![0] = 0.5
  expect([...posedPositions(mesh)]).toEqual([0, 0, 1, 1, 0, 1, 0, 1, 1])
  expect(geometry.attributes.position.getZ(0)).toBe(0)
})
