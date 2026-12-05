import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute } from 'three'
import {
  COVER_SLAT_LAYOUTS,
  coverAssetKind,
  HA3D_COVER_ASSETS,
} from '../apps/editor/lib/ha3d/cover-assets'

const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
await mkdir(output, { recursive: true })
const provenance = []
for (const asset of HA3D_COVER_ASSETS) {
  const kind = coverAssetKind(asset.id)!
  const sheer = asset.id === 'ha3d-sheer-curtain'
  const exterior = kind === 'shutter' || kind === 'facade'
  const slatted = kind === 'venetian' || kind === 'facade'
  const depth = asset.dimensions![2]
  const z = depth / 2
  const chunks: Buffer[] = []
  const views: object[] = []
  const accessors: object[] = []
  const meshes: object[] = []
  const nodes: object[] = []
  const meshTriangles: number[] = []
  let length = 0
  function accessor(array: Float32Array | Uint16Array, size: number, bounds = false) {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
    views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length })
    chunks.push(bytes)
    length += bytes.length
    const range = bounds
      ? {
          min: Array.from({ length: size }, (_, k) =>
            Math.min(...Array.from(array).filter((_, i) => i % size === k)),
          ),
          max: Array.from({ length: size }, (_, k) =>
            Math.max(...Array.from(array).filter((_, i) => i % size === k)),
          ),
        }
      : {}
    accessors.push({
      bufferView: views.length - 1,
      componentType: array instanceof Float32Array ? 5126 : 5123,
      count: array.length / size,
      type: size === 3 ? 'VEC3' : size === 2 ? 'VEC2' : 'SCALAR',
      ...range,
    })
    return accessors.length - 1
  }
  function mesh(w: number, h: number, d: number, material: number, topPivot = false) {
    const geometry = new BoxGeometry(w, h, d)
    if (topPivot) geometry.translate(0, -h / 2, 0)
    const uv = geometry.getAttribute('uv'),
      pos = geometry.getAttribute('position'),
      normal = geometry.getAttribute('normal')
    for (let i = 0; i < uv.count; i++) {
      const axis = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))]
      const dominant = axis.indexOf(Math.max(...axis))
      uv.setXY(
        i,
        dominant === 0 ? pos.getZ(i) : pos.getX(i),
        dominant === 1 ? pos.getZ(i) : pos.getY(i),
      )
    }
    return geometryMesh(geometry, material)
  }
  function geometryMesh(geometry: BufferGeometry, material: number) {
    const pos = geometry.getAttribute('position'),
      normal = geometry.getAttribute('normal'),
      uv = geometry.getAttribute('uv')
    meshTriangles.push(geometry.index!.count / 3)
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
    geometry.dispose()
    return meshes.length - 1
  }
  nodes.push({
    name: 'CoverHousing',
    mesh: mesh(asset.dimensions![0], kind === 'curtain' ? 0.08 : exterior ? 0.2 : 0.1, depth, 0),
    translation: [0, kind === 'curtain' ? 2.36 : exterior ? 1.6 : 1.55, z],
  })
  if (kind !== 'curtain')
    nodes.push({
      name: 'CoverBottom',
      mesh: mesh(exterior ? 1.1 : 1.16, 0.04, 0.04, 0),
      translation: [0, 0.02, z],
    })
  if (kind === 'curtain') {
    for (const [side, direction] of [
      ['Left', 1],
      ['Right', -1],
    ] as const) {
      const geometry = new BufferGeometry()
      const positions: number[] = [],
        uvs: number[] = [],
        indices: number[] = []
      let distance = 0,
        previousX = 0,
        previousZ = 0.13
      for (let i = 0; i <= 96; i++) {
        const x = (i / 96) * 1.16,
          foldZ = z + (sheer ? 0.03 : 0.05) * Math.cos((i / 96) * (sheer ? 32 : 24) * Math.PI)
        distance += Math.hypot(x - previousX, foldZ - previousZ)
        previousX = x
        previousZ = foldZ
        // Closed fabric also accepts the catalog's single-sided Painting materials.
        for (const faceZ of [foldZ + 0.001, foldZ - 0.001])
          for (const y of [0, 2.32]) {
            positions.push(direction * x, y, faceZ)
            uvs.push(distance, y)
          }
        if (i < 96) {
          const a = i * 4
          indices.push(
            a,
            a + 4,
            a + 1,
            a + 1,
            a + 4,
            a + 5,
            a + 2,
            a + 3,
            a + 6,
            a + 3,
            a + 7,
            a + 6,
            a + 1,
            a + 5,
            a + 3,
            a + 3,
            a + 5,
            a + 7,
            a,
            a + 2,
            a + 4,
            a + 2,
            a + 6,
            a + 4,
          )
        }
      }
      const end = 96 * 4
      indices.push(0, 1, 2, 1, 3, 2, end, end + 2, end + 1, end + 1, end + 2, end + 3)
      if (direction < 0)
        for (let i = 0; i < indices.length; i += 3)
          [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]]
      geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
      geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
      geometry.setIndex(indices)
      geometry.computeVertexNormals()
      nodes.push({
        name: `CoverCurtainSpan${side}`,
        translation: [-direction * 1.16, 0, 0],
        children: [nodes.length + 1],
      })
      nodes.push({ name: `CoverCurtain${side}`, mesh: geometryMesh(geometry, 1) })
    }
  } else if (kind === 'roller') {
    nodes.push({
      name: 'CoverFabric',
      mesh: mesh(1.14, 1.46, 0.006, 1, true),
      translation: [0, 1.5, 0.05],
    })
  } else if (slatted) {
    const layout = COVER_SLAT_LAYOUTS[kind]
    const slat = mesh(exterior ? 1.1 : 1.16, layout.thickness, layout.depth, 1)
    const halfAngle = (40 * Math.PI) / 180
    for (let i = 0; i < layout.count; i++)
      nodes.push({
        name: `CoverSlat_${String(i).padStart(2, '0')}`,
        mesh: slat,
        translation: [0, layout.top - i * layout.pitch, z],
        rotation: [Math.sin(halfAngle), 0, 0, Math.cos(halfAngle)],
      })
  } else {
    const panel = mesh(1.1, 0.045, 0.012, 1)
    for (let i = 0; i < 32; i++)
      nodes.push({
        name: `CoverShutter_${String(i).padStart(2, '0')}`,
        mesh: panel,
        translation: [0, 1.4575 - i * 0.045, z],
      })
  }
  if (exterior) {
    const guide = mesh(0.05, 1.5, 0.08, 0)
    for (const [side, x] of [
      ['Left', -0.575],
      ['Right', 0.575],
    ] as const)
      nodes.push({
        name: `CoverGuide${side}`,
        mesh: guide,
        translation: [x, 0.75, z],
      })
  }
  const json = {
    asset: {
      version: '2.0',
      generator: 'HA3D authored covers v1',
      copyright: 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0',
    },
    scene: 0,
    scenes: [
      {
        nodes: nodes
          .map((_, i) => i)
          .filter(
            (i) =>
              !nodes.some((node) => 'children' in node && (node.children as number[]).includes(i)),
          ),
      },
    ],
    nodes,
    meshes,
    materials: [
      exterior ? '#42494c' : '#56564f',
      kind === 'curtain'
        ? sheer
          ? '#f4f0e5'
          : '#c2b195'
        : kind === 'roller'
          ? '#d7c9ad'
          : exterior
            ? '#abb4b8'
            : '#c4c9c6',
    ].map((color, i) => ({
      name:
        i === 0
          ? 'slot_body'
          : kind === 'roller' || kind === 'curtain'
            ? 'slot_fabric'
            : 'slot_slats',
      pbrMetallicRoughness: {
        baseColorFactor: [...new Color(color).toArray(), sheer && i === 1 ? 0.3 : 1],
        roughnessFactor: i === 1 && (kind === 'roller' || kind === 'curtain') ? 0.95 : 0.7,
        metallicFactor: 0,
      },
      ...(sheer && i === 1 ? { alphaMode: 'BLEND' } : {}),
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
  const chunkHeader = (size: number, type: number) => {
    const buffer = Buffer.alloc(8)
    buffer.writeUInt32LE(size)
    buffer.writeUInt32LE(type, 4)
    return buffer
  }
  const glb = Buffer.concat([
    header,
    chunkHeader(jsonChunk.length, 0x4e4f534a),
    jsonChunk,
    chunkHeader(binary.length, 0x004e4942),
    binary,
  ])
  const file = asset.src!.split('/').pop()!.replace('.glb', '')
  await writeFile(resolve(output, `${file}.glb`), glb)
  const fill = kind === 'roller' ? '#d7c9ad' : exterior ? '#abb4b8' : '#c4c9c6'
  const slats =
    kind !== 'roller'
      ? Array.from(
          { length: 24 },
          (_, i) => `<path d="M61 ${60 + i * 6}h134" stroke="#777e78" stroke-width="1.5"/>`,
        ).join('')
      : ''
  await writeFile(
    resolve(output, `${file}.svg`),
    kind === 'curtain'
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="M38 36h180v10H38z" fill="#56564f"/><path d="M43 46h75l-12 170H43zM138 46h75v170h-63z" fill="${sheer ? '#f4f0e5' : '#c2b195'}"${sheer ? ' fill-opacity="0.6"' : ''}/><g fill="none" stroke="${sheer ? '#c2c3bd' : '#9c886e'}" stroke-width="${sheer ? 2 : 4}"><path d="M53 47v167M69 47l-2 167M85 47l-4 167M101 47l-6 167M155 47l6 167M171 47l4 167M187 47l2 167M203 47v167"/></g></svg>\n`
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="M61 51h134v158H61z" fill="${fill}"/>${slats}${exterior ? '<path d="M55 58h6v151h-6zM195 58h6v151h-6z" fill="#42494c"/>' : ''}<path d="M54 40h148v18H54zM59 206h138v7H59z" fill="#56564f"/><path d="M54 40h148v5H54z" fill="#78786e"/></svg>\n`,
  )
  provenance.push({
    file: `${file}.glb`,
    origin: 'Authored for HA3D by scripts/author-ha3d-covers.ts; no external model',
    license: 'HA3D Beta Evaluation License 1.0',
    sha256: createHash('sha256').update(glb).digest('hex'),
    bytes: glb.length,
    triangles: nodes.reduce(
      (sum, node) => sum + ('mesh' in node ? meshTriangles[node.mesh as number] : 0),
      0,
    ),
    materialSlots: ['body', kind === 'roller' || kind === 'curtain' ? 'fabric' : 'slats'],
  })
}
await writeFile(
  resolve(output, 'cover-provenance.json'),
  `${JSON.stringify(provenance, null, 2)}\n`,
)
console.info(JSON.stringify(provenance, null, 2))
