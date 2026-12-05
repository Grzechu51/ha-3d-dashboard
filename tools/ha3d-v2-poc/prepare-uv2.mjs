import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { unwrapPrimitives } from '@gltf-transform/functions'
import * as watlas from 'watlas'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const output = resolve(import.meta.dirname, '../../dist/ha3d-v2-poc')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const document = await io.read(resolve(output, 'scene.glb'))
function inspect(primaryUvFlags) {
  let triangles = 0, vertices = 0, uv2Primitives = 0
  const geometry = [], uv0Flags = []
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMode() !== 4) continue
      const positions = primitive.getAttribute('POSITION'), normals = primitive.getAttribute('NORMAL'), uv = primitive.getAttribute('TEXCOORD_0')
      const compareUv = primaryUvFlags ? primaryUvFlags[geometry.length] : !!uv
      uv0Flags.push(!!uv)
      const indices = primitive.getIndices(), count = indices?.getCount() ?? positions.getCount()
      triangles += count / 3; vertices += positions.getCount()
      if (primitive.getAttribute('TEXCOORD_1')) uv2Primitives++
      const fingerprint = []
      for (let i = 0; i < count; i += 3) {
        const triangle = []
        for (let j = 0; j < 3; j++) {
          const vertex = indices ? indices.getScalar(i + j) : i + j
          triangle.push(JSON.stringify([positions.getElement(vertex, []), normals?.getElement(vertex, []), compareUv ? uv?.getElement(vertex, []) : null]))
        }
        fingerprint.push([0, 1, 2].map((offset) => [...triangle.slice(offset), ...triangle.slice(0, offset)].join('|')).sort()[0])
      }
      geometry.push(createHash('sha256').update(fingerprint.sort().join('\n')).digest('hex'))
    }
  }
  return { triangles, vertices, uv2Primitives, uv0Flags, primitiveHashes: geometry, geometryHash: createHash('sha256').update(geometry.join('|')).digest('hex') }
}
const before = inspect(), start = performance.now()
await watlas.Initialize()
for (const mesh of document.getRoot().listMeshes()) {
  const primitives = mesh.listPrimitives().filter((primitive) => primitive.getMode() === 4)
  if (primitives.length) unwrapPrimitives(primitives, { watlas, texcoord: 1, overwrite: true })
}
const after = inspect(before.uv0Flags)
if (before.geometryHash !== after.geometryHash || before.triangles !== after.triangles) {
  console.error({ beforeTriangles: before.triangles, afterTriangles: after.triangles, changedPrimitives: before.primitiveHashes.flatMap((hash, index) => hash !== after.primitiveHashes[index] ? [index] : []) })
  throw new Error('UV2 preparation changed primary geometry, normals or material UVs')
}
const glb = await io.writeBinary(document)
const manifest = JSON.parse(await readFile(resolve(output, 'manifest.json'), 'utf8'))
manifest.glb = { file: 'scene-uv2.glb', bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex') }
const compact = ({ primitiveHashes, uv0Flags, ...summary }) => summary
manifest.preparation = { tool: 'glTF-Transform 4.5.1 / watlas 1.0.1', before: compact(before), after: compact(after), preparationMs: performance.now() - start, texcoord: 1, groupBy: 'mesh', scope: 'UV2 preparation only; no GI or HA state baked' }
await writeFile(resolve(output, 'scene-uv2.glb'), glb)
await writeFile(resolve(output, 'manifest-uv2.json'), JSON.stringify(manifest, null, 2))
console.info(JSON.stringify(manifest.preparation, null, 2))
