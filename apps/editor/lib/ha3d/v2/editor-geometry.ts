import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute, Mesh } from 'three'

type Attribute = BufferAttribute | InterleavedBufferAttribute
const identities = new WeakMap<object, number>()
let nextIdentity = 0

function identity(value: object) {
  let id = identities.get(value)
  if (id === undefined) {
    id = ++nextIdentity
    identities.set(value, id)
  }
  return id
}

export function attributeValues(attribute: Attribute, size = attribute.itemSize) {
  const result = new Float32Array(attribute.count * size)
  for (let i = 0; i < attribute.count; i++) {
    result[i * size] = attribute.getX(i)
    if (size > 1) result[i * size + 1] = attribute.getY(i)
    if (size > 2) result[i * size + 2] = attribute.getZ(i)
    if (size > 3) result[i * size + 3] = attribute.getW(i)
  }
  return result
}

export function geometryVersion(geometry: BufferGeometry) {
  return JSON.stringify([
    ...Object.entries(geometry.attributes).map(([name, attribute]) => [
      name,
      identity(attribute),
      attribute.count,
      'data' in attribute ? attribute.data.version : attribute.version,
    ]),
    geometry.index ? [identity(geometry.index), geometry.index.version] : null,
    geometry.groups,
    geometry.drawRange,
  ])
}

export function geometryParts(geometry: BufferGeometry, grouped: boolean) {
  const total = geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0
  const first = Math.max(0, geometry.drawRange.start)
  const end = Math.min(total, first + geometry.drawRange.count)
  const groups = grouped ? geometry.groups : [{ start: 0, count: total, materialIndex: 0 }]
  return groups.flatMap((group) => {
    const start = Math.max(first, group.start)
    const count = Math.min(end, group.start + group.count) - start
    return count > 0 ? [{ start, count, material: group.materialIndex ?? 0 }] : []
  })
}

export function geometryIndices(geometry: BufferGeometry) {
  // WebGL multi-draw uses index-byte offsets; give non-indexed CSG groups the same path.
  return geometry.index
    ? Array.from(geometry.index.array)
    : Array.from({ length: geometry.getAttribute('position').count }, (_, index) => index)
}

export function posedPositions(mesh: Mesh) {
  const attribute = mesh.geometry.getAttribute('position')
  const positions = new Float32Array(attribute.count * 3)
  const point = mesh.position.clone()
  for (let i = 0; i < attribute.count; i++) {
    mesh.getVertexPosition(i, point)
    point.toArray(positions, i * 3)
  }
  return positions
}
