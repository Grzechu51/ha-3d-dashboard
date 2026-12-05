import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { SPRINKLER_ASSET, SPRINKLER_HEAD } from '../apps/editor/lib/ha3d/sprinkler-asset'

// GLTFExporter packs its in-memory Blob through the browser FileReader API.
class BinaryFileReader {
  result: ArrayBuffer | null = null
  onloadend?: () => void
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = buffer
      this.onloadend?.()
    })
  }
}
Object.defineProperty(globalThis, 'FileReader', { value: BinaryFileReader, configurable: true })

const copyright = 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0'
const housing = new MeshStandardMaterial({ name: 'slot_body', color: '#404942', roughness: 0.84 })
const cap = new MeshStandardMaterial({ name: 'slot_panel', color: '#63705d', roughness: 0.77 })
const hardware = new MeshStandardMaterial({ name: 'hardware', color: '#20282a', roughness: 0.6 })
const model = new Group()
model.name = SPRINKLER_ASSET.name
model.userData.copyright = copyright

function cylinder(
  parent: Group,
  name: string,
  top: number,
  bottom: number,
  height: number,
  y: number,
  material: MeshStandardMaterial,
) {
  const geometry = new CylinderGeometry(top, bottom, height, 24)
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const uv = geometry.getAttribute('uv')
  for (let index = 0; index < uv.count; index++) {
    const x = position.getX(index)
    const z = position.getZ(index)
    if (Math.abs(normal.getY(index)) > 0.5) uv.setXY(index, x, z)
    else uv.setXY(index, Math.atan2(z, x) * top, position.getY(index))
  }
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.position.y = y
  parent.add(mesh)
}

cylinder(model, 'ground collar', 0.09, 0.08, 0.018, 0.009, housing)
cylinder(model, 'body', 0.075, 0.075, 0.033, 0.033, housing)
cylinder(model, 'protective rim', 0.08, 0.08, 0.009, 0.052, cap)
const head = new Group()
head.name = SPRINKLER_HEAD
head.position.y = 0.044
model.add(head)
cylinder(head, 'riser', 0.041, 0.041, 0.05, -0.017, hardware)
cylinder(head, 'rotary cap', 0.054, 0.055, 0.012, 0.011, cap)
cylinder(head, 'nozzle face', 0.03, 0.03, 0.004, 0.015, hardware)

const binary = await new GLTFExporter().parseAsync(model, { binary: true })
if (!(binary instanceof ArrayBuffer)) throw new Error('Expected binary sprinkler GLB')
const glb = Buffer.from(binary)
const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
const file = `${SPRINKLER_ASSET.id}.glb`
await writeFile(resolve(output, file), glb)
await writeFile(
  resolve(output, `${SPRINKLER_ASSET.id}.svg`),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="M108 133Q66 49 34 148M128 132Q147 19 222 114M145 138Q192 83 227 159" fill="none" stroke="#60cde9" stroke-width="7" stroke-linecap="round"/><path d="M47 178v14c0 24 162 24 162 0v-14" fill="#404942"/><ellipse cx="128" cy="178" rx="81" ry="27" fill="#63705d"/><path d="M102 149v27c0 10 52 10 52 0v-27" fill="#303935"/><ellipse cx="128" cy="149" rx="26" ry="9" fill="#283129"/><ellipse cx="128" cy="148" rx="13" ry="4" fill="#889883"/></svg>\n',
)
await writeFile(
  resolve(output, 'sprinkler-provenance.json'),
  `${JSON.stringify(
    {
      file,
      origin: 'Authored for HA3D by scripts/author-ha3d-sprinkler.ts',
      license: 'HA3D Beta Evaluation License 1.0',
      bytes: glb.length,
      sha256: createHash('sha256').update(glb).digest('hex'),
    },
    null,
    2,
  )}\n`,
)
