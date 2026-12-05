import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { BoxGeometry, Color } from 'three'

const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
await mkdir(output, { recursive: true })
const chunks: Buffer[] = [],
  views: object[] = [],
  accessors: object[] = [],
  meshes: object[] = []
const nodes: { name: string; mesh?: number; translation?: number[]; children?: number[] }[] = []
let length = 0
function accessor(array: Float32Array | Uint16Array, size: number, bounds = false) {
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
  views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length })
  chunks.push(bytes)
  length += bytes.length
  const components = Array.from({ length: size }, (_, component) =>
    Array.from(array).filter((_, index) => index % size === component),
  )
  accessors.push({
    bufferView: views.length - 1,
    componentType: array instanceof Float32Array ? 5126 : 5123,
    count: array.length / size,
    type: size === 3 ? 'VEC3' : size === 2 ? 'VEC2' : 'SCALAR',
    ...(bounds
      ? {
          min: components.map((values) => Math.min(...values)),
          max: components.map((values) => Math.max(...values)),
        }
      : {}),
  })
  return accessors.length - 1
}
function box(
  name: string,
  dimensions: [number, number, number],
  position: number[],
  material: number,
  parent?: number,
) {
  const geometry = new BoxGeometry(...dimensions)
  const uv = geometry.getAttribute('uv'),
    normal = geometry.getAttribute('normal'),
    pos = geometry.getAttribute('position')
  for (let index = 0; index < uv.count; index++) {
    const axes = [
      Math.abs(normal.getX(index)),
      Math.abs(normal.getY(index)),
      Math.abs(normal.getZ(index)),
    ]
    const dominant = axes.indexOf(Math.max(...axes))
    uv.setXY(
      index,
      dominant === 0 ? pos.getZ(index) : pos.getX(index),
      dominant === 1 ? pos.getZ(index) : pos.getY(index),
    )
  }
  meshes.push({
    primitives: [
      {
        attributes: {
          POSITION: accessor(pos.array as Float32Array, 3, true),
          NORMAL: accessor(normal.array as Float32Array, 3),
          TEXCOORD_0: accessor(uv.array as Float32Array, 2),
        },
        indices: accessor(new Uint16Array(geometry.index!.array), 1),
        material,
      },
    ],
  })
  const index = nodes.length
  nodes.push({ name, mesh: meshes.length - 1, translation: position })
  if (parent !== undefined) nodes[parent]!.children!.push(index)
  geometry.dispose()
}
for (const [side, x] of [
  ['left', -0.56],
  ['right', 0.56],
] as const) {
  box(`post-${side}`, [0.08, 1.6, 0.08], [x, 0.8, 0.08], 0)
  box(`foot-${side}`, [0.08, 0.02, 0.16], [x, 0.01, 0.08], 0)
  box(`cap-${side}`, [0.08, 0.025, 0.1], [x, 1.5875, 0.08], 0)
}
const leaf = nodes.length
nodes.push({ name: 'ha3d-wicket-leaf', translation: [-0.5, 0, 0.08], children: [] })
box('leaf-left', [0.04, 1.44, 0.045], [0.02, 0.82, 0], 1, leaf)
box('leaf-right', [0.04, 1.44, 0.045], [0.98, 0.82, 0], 1, leaf)
for (const [name, y] of [
  ['top', 1.52],
  ['bottom', 0.12],
] as const)
  box(`leaf-${name}`, [0.92, 0.04, 0.045], [0.5, y, 0], 1, leaf)
for (let index = 0; index < 11; index++)
  box(`picket-${index}`, [0.025, 1.36, 0.025], [0.09 + index * 0.082, 0.82, 0], 1, leaf)
box('handle', [0.09, 0.018, 0.025], [0.9, 0.92, 0.045], 2, leaf)
for (const y of [0.3, 1.3]) box(`hinge-${y}`, [0.035, 0.09, 0.08], [-0.505, y, 0.08], 2)
const json = {
  asset: {
    version: '2.0',
    generator: 'HA3D authored wicket gate v1',
    copyright: 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0',
  },
  scene: 0,
  scenes: [
    {
      nodes: nodes
        .map((_, index) => index)
        .filter((index) => !nodes.some((node) => node.children?.includes(index))),
    },
  ],
  nodes,
  meshes,
  materials: ['#3f484a', '#566361', '#20292a'].map((color, index) => ({
    name: ['slot_body', 'slot_panel', 'hardware'][index],
    pbrMetallicRoughness: {
      baseColorFactor: [...new Color(color).toArray(), 1],
      roughnessFactor: 0.68,
      metallicFactor: 0.1,
    },
  })),
  buffers: [{ byteLength: length }],
  bufferViews: views,
  accessors,
}
const encoded = Buffer.from(JSON.stringify(json))
const jsonChunk = Buffer.alloc(Math.ceil(encoded.length / 4) * 4, 32)
encoded.copy(jsonChunk)
const binary = Buffer.concat(chunks)
const header = Buffer.alloc(12)
header.writeUInt32LE(0x46546c67)
header.writeUInt32LE(2, 4)
header.writeUInt32LE(28 + jsonChunk.length + binary.length, 8)
function chunkHeader(size: number, type: number) {
  const bytes = Buffer.alloc(8)
  bytes.writeUInt32LE(size)
  bytes.writeUInt32LE(type, 4)
  return bytes
}
const glb = Buffer.concat([
  header,
  chunkHeader(jsonChunk.length, 0x4e4f534a),
  jsonChunk,
  chunkHeader(binary.length, 0x004e4942),
  binary,
])
await writeFile(resolve(output, 'wicket-gate.glb'), glb)
await writeFile(
  resolve(output, 'wicket-gate.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path fill="#3f484a" d="M30 28h14v204H30zM212 28h14v204h-14z"/><path fill="none" stroke="#566361" stroke-width="8" d="M50 42h156v178H50z"/><path fill="none" stroke="#566361" stroke-width="5" d="${Array.from({ length: 11 }, (_, index) => `M${62 + index * 13} 46v170`).join('')}"/><path stroke="#20292a" stroke-width="5" d="M183 133h14"/></svg>\n`,
)
await writeFile(
  resolve(output, 'gate-provenance.json'),
  `${JSON.stringify({ file: 'wicket-gate.glb', origin: 'Authored for HA3D by scripts/author-ha3d-gate.ts; no external model', license: 'HA3D Beta Evaluation License 1.0', sha256: createHash('sha256').update(glb).digest('hex'), bytes: glb.length, triangles: meshes.length * 12, materialSlots: ['body', 'panel'] }, null, 2)}\n`,
)
console.info(`Authored wicket gate: ${glb.length} bytes, ${meshes.length * 12} triangles`)
