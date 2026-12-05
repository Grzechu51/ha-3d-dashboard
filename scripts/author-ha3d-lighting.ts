import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { BufferGeometry } from 'three'
import { BoxGeometry, Color, CylinderGeometry, Matrix4, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
await mkdir(output, { recursive: true })
const shapes = new Map<string, BufferGeometry[]>()
function part(slot: string, geometry: BufferGeometry, x: number, y: number, z: number) {
  geometry.translate(x, y, z)
  const uv = geometry.getAttribute('uv')
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  // Planar projection in metres keeps tiled body finishes at the scene's world scale.
  for (let i = 0; i < uv.count; i++) {
    const n = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))]
    const axis = n.indexOf(Math.max(...n))
    uv.setXY(
      i,
      axis === 0 ? position.getZ(i) : position.getX(i),
      axis === 1 ? position.getZ(i) : position.getY(i),
    )
  }
  shapes.set(slot, [...(shapes.get(slot) ?? []), geometry])
}
const box = (slot: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
  part(slot, new BoxGeometry(w, h, d), x, y, z)
const cylinder = (slot: string, r: number, h: number, x: number, y: number, z: number, top = r) =>
  part(slot, new CylinderGeometry(top, r, h, 24), x, y, z)
const definitions = {
  'led-strip': () => {
    box('body', 1.2, 0.022, 0.045, 0, 0.014, 0)
    box('emitter', 1.18, 0.004, 0.029, 0, 0.002, 0)
  },
  'wall-sconce': () => {
    box('body', 0.18, 0.28, 0.026, 0, 0.14, 0.013)
    cylinder('body', 0.05, 0.24, 0, 0.14, 0.07)
    box('emitter', 0.06, 0.21, 0.014, 0, 0.14, 0.113)
  },
  'wall-up-down': () => {
    box('body', 0.09, 0.14, 0.025, 0, 0.13, 0.0125)
    cylinder('body', 0.06, 0.25, 0, 0.13, 0.07)
    cylinder('emitter', 0.047, 0.005, 0, 0.0025, 0.07)
    cylinder('emitter', 0.047, 0.005, 0, 0.2575, 0.07)
  },
  downlight: () => {
    cylinder('body', 0.09, 0.01, 0, -0.005, 0)
    cylinder('body', 0.07, 0.047, 0, 0.0235, 0)
    cylinder('emitter', 0.069, 0.003, 0, -0.0115, 0)
  },
  'ceiling-flush': () => {
    cylinder('body', 0.2, 0.035, 0, 0.0475, 0)
    cylinder('body', 0.2, 0.015, 0, 0.0225, 0, 0.19)
    cylinder('emitter', 0.183, 0.016, 0, 0.008, 0, 0.19)
  },
  pendant: () => {
    cylinder('body', 0.055, 0.025, 0, 0.7375, 0)
    cylinder('body', 0.004, 0.535, 0, 0.4575, 0)
    cylinder('body', 0.15, 0.19, 0, 0.095, 0, 0.045)
    cylinder('emitter', 0.137, 0.004, 0, 0.002, 0)
  },
  'ceiling-spot': () => {
    cylinder('body', 0.065, 0.025, 0, 0.2275, 0)
    cylinder('body', 0.08, 0.21, 0, 0.11, 0)
    cylinder('emitter', 0.065, 0.006, 0, 0.003, 0)
  },
  'floor-lamp': () => {
    cylinder('body', 0.15, 0.025, 0, 0.0125, 0)
    cylinder('body', 0.012, 1.3, 0, 0.675, 0)
    cylinder('body', 0.18, 0.25, 0, 1.425, 0, 0.12)
    cylinder('emitter', 0.163, 0.005, 0, 1.3025, 0)
  },
  'led-corner': () => {
    box('body', 1.2, 0.022, 0.045, 0, 0.014, -0.5775)
    box('body', 0.045, 0.022, 1.2, 0.5775, 0.014, 0)
    box('emitter', 1.18, 0.004, 0.029, 0, 0.002, -0.5775)
    box('emitter', 0.029, 0.004, 1.18, 0.5775, 0.002, 0)
  },
  'led-recessed': () => {
    box('body', 1.2, 0.01, 0.06, 0, -0.005, 0)
    box('body', 1.18, 0.047, 0.04, 0, 0.0235, 0)
    box('emitter', 1.17, 0.003, 0.027, 0, -0.0115, 0)
  },
  'outdoor-bollard': () => {
    box('body', 0.18, 0.025, 0.18, 0, 0.0125, 0)
    box('body', 0.12, 0.58, 0.12, 0, 0.315, 0)
    box('emitter', 0.12, 0.16, 0.12, 0, 0.685, 0)
    box('body', 0.16, 0.035, 0.16, 0, 0.7825, 0)
  },
  'outdoor-wall': () => {
    box('body', 0.2, 0.3, 0.025, 0, 0.15, 0.0125)
    box('body', 0.2, 0.035, 0.1, 0, 0.0175, 0.05)
    box('body', 0.2, 0.035, 0.1, 0, 0.2825, 0.05)
    box('body', 0.02, 0.23, 0.1, -0.09, 0.15, 0.05)
    box('body', 0.02, 0.23, 0.1, 0.09, 0.15, 0.05)
    box('emitter', 0.16, 0.23, 0.065, 0, 0.15, 0.0575)
  },
  'led-under-cabinet': () => {
    box('body', 0.5, 0.012, 0.025, 0, 0.009, 0)
    box('emitter', 0.48, 0.003, 0.017, 0, 0.0015, 0)
  },
}
const provenance: object[] = []
for (const [name, build] of Object.entries(definitions)) {
  shapes.clear()
  build()
  const geometries = [...shapes].map(([slot, parts]) => ({
    slot,
    geometry: mergeGeometries(parts)!,
  }))
  const chunks: Buffer[] = [],
    views: object[] = [],
    accessors: object[] = [],
    meshes: object[] = []
  let length = 0
  function accessor(array: Float32Array | Uint16Array, type: string, bounds = false) {
    const padding = (4 - (length % 4)) % 4
    if (padding) {
      chunks.push(Buffer.alloc(padding))
      length += padding
    }
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
    views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length })
    chunks.push(bytes)
    length += bytes.length
    const size = type === 'VEC3' ? 3 : type === 'VEC2' ? 2 : 1
    const range = bounds
      ? {
          min: Array.from({ length: size }, (_, k) => {
            let v = Infinity
            for (let i = k; i < array.length; i += size) v = Math.min(v, array[i])
            return v
          }),
          max: Array.from({ length: size }, (_, k) => {
            let v = -Infinity
            for (let i = k; i < array.length; i += size) v = Math.max(v, array[i])
            return v
          }),
        }
      : {}
    accessors.push({
      bufferView: views.length - 1,
      componentType: array instanceof Float32Array ? 5126 : 5123,
      count: array.length / size,
      type,
      ...range,
    })
    return accessors.length - 1
  }
  for (const { geometry, slot } of geometries) {
    meshes.push({
      name: slot === 'body' ? 'Housing' : 'Diffuser',
      primitives: [
        {
          attributes: {
            POSITION: accessor(
              geometry.getAttribute('position').array as Float32Array,
              'VEC3',
              true,
            ),
            NORMAL: accessor(geometry.getAttribute('normal').array as Float32Array, 'VEC3'),
            TEXCOORD_0: accessor(geometry.getAttribute('uv').array as Float32Array, 'VEC2'),
          },
          indices: accessor(new Uint16Array(geometry.index!.array), 'SCALAR'),
          material: slot === 'body' ? 0 : 1,
        },
      ],
    })
  }
  const body = new Color('#403e39'),
    diffuser = new Color('#f5edda')
  const json = {
    asset: {
      version: '2.0',
      generator: 'HA3D authored lighting v1',
      copyright: 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0',
    },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { name: 'Housing', mesh: 0 },
      { name: 'Diffuser', mesh: 1 },
    ],
    meshes,
    materials: [
      {
        name: 'slot_body',
        pbrMetallicRoughness: {
          baseColorFactor: [...body.toArray(), 1],
          roughnessFactor: 0.72,
          metallicFactor: 0.12,
        },
      },
      {
        name: 'ha3d_emitter',
        pbrMetallicRoughness: {
          baseColorFactor: [...diffuser.toArray(), 1],
          roughnessFactor: 0.85,
          metallicFactor: 0,
        },
      },
    ],
    buffers: [{ byteLength: length }],
    bufferViews: views,
    accessors,
  }
  const text = Buffer.from(JSON.stringify(json))
  const jsonChunk = Buffer.alloc(Math.ceil(text.length / 4) * 4, 32)
  text.copy(jsonChunk)
  const binary = Buffer.concat(chunks)
  const binChunk = Buffer.alloc(Math.ceil(binary.length / 4) * 4)
  binary.copy(binChunk)
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(28 + jsonChunk.length + binChunk.length, 8)
  const chunkHeader = (size: number, kind: number) => {
    const h = Buffer.alloc(8)
    h.writeUInt32LE(size)
    h.writeUInt32LE(kind, 4)
    return h
  }
  const glb = Buffer.concat([
    header,
    chunkHeader(jsonChunk.length, 0x4e4f534a),
    jsonChunk,
    chunkHeader(binChunk.length, 0x004e4942),
    binChunk,
  ])
  await writeFile(resolve(output, `${name}.glb`), glb)
  const projection = new Matrix4()
    .makeRotationY(-0.65)
    .premultiply(new Matrix4().makeRotationX(0.5))
  const triangles: { points: Vector3[]; color: string; z: number }[] = []
  for (const { geometry, slot } of geometries) {
    const pos = geometry.getAttribute('position'),
      index = geometry.index!
    for (let i = 0; i < index.count; i += 3) {
      const p = [0, 1, 2].map((k) =>
        new Vector3().fromBufferAttribute(pos, index.getX(i + k)).applyMatrix4(projection),
      )
      const normal = new Vector3()
        .subVectors(p[1], p[0])
        .cross(new Vector3().subVectors(p[2], p[0]))
        .normalize()
      if (normal.z <= 0) continue
      const c = (slot === 'body' ? new Color('#625d51') : new Color('#fff1d0')).multiplyScalar(
        0.65 + 0.35 * Math.max(0, normal.dot(new Vector3(-0.3, 0.6, 0.74))),
      )
      triangles.push({
        points: p,
        color: `#${c.getHexString()}`,
        z: p.reduce((sum, v) => sum + v.z, 0),
      })
    }
  }
  const all = triangles.flatMap((t) => t.points),
    xs = all.map((p) => p.x),
    ys = all.map((p) => p.y)
  const minX = Math.min(...xs),
    minY = Math.min(...ys),
    w = Math.max(...xs) - minX,
    h = Math.max(...ys) - minY,
    scale = 180 / Math.max(w, h)
  const polygons = triangles
    .sort((a, b) => a.z - b.z)
    .map(
      (t) =>
        `<polygon fill="${t.color}" stroke="${t.color}" stroke-width=".4" stroke-linejoin="round" points="${t.points.map((p) => `${(128 + (p.x - minX - w / 2) * scale).toFixed(2)},${(126 - (p.y - minY - h / 2) * scale).toFixed(2)}`).join(' ')}"/>`,
    )
    .join('')
  await writeFile(
    resolve(output, `${name}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${polygons}</svg>\n`,
  )
  provenance.push({
    file: `${name}.glb`,
    origin: 'Authored for HA3D by scripts/author-ha3d-lighting.ts; no external model',
    license: 'HA3D Beta Evaluation License 1.0',
    sha256: createHash('sha256').update(glb).digest('hex'),
    bytes: glb.length,
    triangles: geometries.reduce((sum, g) => sum + g.geometry.index!.count / 3, 0),
    materialSlots: ['body'],
    emitterMaterial: 'ha3d_emitter',
  })
  for (const { geometry } of geometries) geometry.dispose()
  for (const parts of shapes.values()) for (const geometry of parts) geometry.dispose()
}
await writeFile(resolve(output, 'provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`)
console.info(JSON.stringify(provenance, null, 2))
