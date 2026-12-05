import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const output = resolve(import.meta.dirname, '../../dist/ha3d-v2-poc')
const manifest = JSON.parse(await readFile(resolve(output, 'manifest.json'), 'utf8'))
const document = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(resolve(output, 'scene.glb'))
const kinds = new Map(manifest.objects.map((object) => [object.id, object.type]))
const opaque = [], ceilings = [], glass = []
for (const node of document.getRoot().listNodes()) {
  const source = node.getMesh()
  if (!source) continue
  let owner = node
  while (owner && !kinds.has(owner.getExtras().pascalId ?? owner.getName())) owner = owner.getParentNode()
  const kind = kinds.get(owner?.getExtras().pascalId ?? owner?.getName())
  if (!['wall', 'slab', 'ceiling', 'roof', 'door', 'window'].includes(kind)) continue
  for (const primitive of source.listPrimitives()) {
    if (primitive.getMode() !== 4) continue
    const position = primitive.getAttribute('POSITION'), index = primitive.getIndices()
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(position.getArray(), 3))
    if (index) geometry.setIndex(new BufferAttribute(index.getArray(), 1))
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
    mesh.userData.kind = kind
    mesh.userData.material = primitive.getMaterial()?.getName() ?? null
    mesh.userData.part = node.getName()
    mesh.matrixAutoUpdate = false; mesh.matrix.fromArray(node.getWorldMatrix()); mesh.updateMatrixWorld(true)
    const transmissive = primitive.getMaterial()?.getExtension('KHR_materials_transmission')?.getTransmissionFactor() >= 0.95
    if (kind === 'window' && transmissive) glass.push(mesh)
    else opaque.push(mesh)
    if (kind === 'ceiling' || kind === 'roof') ceilings.push(mesh)
  }
}
const ray = new Raycaster()
const blockedUp = manifest.emitters.map((source) => {
  ray.set(new Vector3().fromArray(source.position), new Vector3(0, 1, 0)); ray.near = 0.001; ray.far = 10
  return ray.intersectObjects(ceilings, false).length > 0
})
let clearWindowPanes = 0
const windowProbes = []
for (const pane of glass) {
  const geometry = pane.geometry, position = geometry.getAttribute('position'), index = geometry.index
  let points, largestArea = 0
  for (let offset = 0; offset < (index?.count ?? position.count); offset += 3) {
    const triangle = [0, 1, 2].map((i) => new Vector3().fromBufferAttribute(position, index ? index.getX(offset + i) : offset + i).applyMatrix4(pane.matrixWorld))
    const area = triangle[1].clone().sub(triangle[0]).cross(triangle[2].clone().sub(triangle[0])).length()
    if (area > largestArea) { largestArea = area; points = triangle }
  }
  if (!points) throw new Error('Window pane has no nondegenerate triangles')
  const normal = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize()
  const center = points.reduce((sum, point) => sum.addScaledVector(point, 1 / 3), new Vector3())
  ray.set(center.clone().addScaledVector(normal, -0.3), normal); ray.near = 0.001; ray.far = 0.6
  const hits = ray.intersectObjects(opaque, false)
  if (!hits.length) clearWindowPanes++
  windowProbes.push({ probe: 'largest pane triangle centroid, 0.3 m each side', clear: hits.length === 0, firstBlockerKind: hits[0]?.object.userData.kind ?? null, firstBlockerMaterial: hits[0]?.object.userData.material ?? null, firstBlockerPart: hits[0]?.object.userData.part ?? null, blockerDistanceMeters: hits[0]?.distance ?? null })
}
let blockedEmitterPairs = 0, emitterPairs = 0
for (let a = 0; a < manifest.emitters.length; a++) for (let b = a + 1; b < manifest.emitters.length; b++) {
  const from = new Vector3().fromArray(manifest.emitters[a].position), to = new Vector3().fromArray(manifest.emitters[b].position)
  ray.set(from, to.clone().sub(from).normalize()); ray.near = 0.001; ray.far = from.distanceTo(to) - 0.001
  emitterPairs++; if (ray.intersectObjects(opaque, false).length) blockedEmitterPairs++
}
const audit = { sceneHash: manifest.glb.sha256, upwardRays: blockedUp.length, ceilingsBlockUpwardRays: blockedUp.filter(Boolean).length, windowPanes: glass.length, clearWindowPanes, windowProbes, emitterPairs, blockedEmitterPairs, scope: 'Shared GLB geometry only. Transmissive panes excluded from ray occlusion. This does not verify GPU shadow transmission or all room-to-room leaks.' }
await writeFile(resolve(output, 'occluder-audit.json'), JSON.stringify(audit, null, 2))
console.info(audit)
