import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  RingGeometry,
  Shape,
} from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  FLOOR_FAN_ASSET,
  FLOOR_FAN_INDICATOR,
  FLOOR_FAN_ROTOR,
} from '../apps/editor/lib/ha3d/floor-fan-asset'
import { DEVICE_POWER_COLORS } from '../apps/editor/lib/ha3d/powered-device'

// GLTFExporter packs the binary Blob through the browser FileReader API.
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

const model = new Group()
model.name = FLOOR_FAN_ASSET.name
model.userData.copyright = 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0'
const body = new MeshStandardMaterial({
  name: 'slot_body',
  color: '#3c5a63',
  roughness: 0.72,
  side: DoubleSide,
})
const panel = new MeshStandardMaterial({
  name: 'slot_panel',
  color: '#53676e',
  roughness: 0.66,
  side: DoubleSide,
})
const rubber = new MeshStandardMaterial({ name: 'rubber', color: '#202a2d', roughness: 0.9 })
const bladeMaterial = new MeshStandardMaterial({
  name: 'rotor',
  color: '#bac5c3',
  metalness: 0.34,
  roughness: 0.52,
})
const lens = new MeshStandardMaterial({
  name: 'status lens',
  color: DEVICE_POWER_COLORS.unavailable,
  roughness: 0.55,
})

function add(
  name: string,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  x: number,
  y: number,
  z = 0,
  parent = model,
) {
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

for (const z of [-0.192, 0.192]) {
  add('rubber foot', new BoxGeometry(0.365, 0.028, 0.11), rubber, 0, 0.014, z)
  add('stand', new BoxGeometry(0.23, 0.11, 0.023), body, 0, 0.074, z)
}
add('stabiliser', new BoxGeometry(0.245, 0.04, 0.395), body, 0, 0.034)
add('control plate', new BoxGeometry(0.09, 0.018, 0.075), panel, 0.126, 0.061)
add(FLOOR_FAN_INDICATOR, new CylinderGeometry(0.015, 0.015, 0.007, 16), lens, 0.132, 0.0735)

const center = 0.28
add(
  'drum',
  new CylinderGeometry(0.263, 0.263, 0.225, 48, 1, true).rotateZ(Math.PI / 2),
  body,
  0,
  center,
)
for (const x of [-0.117, 0.117]) {
  add('drum lip', new RingGeometry(0.242, 0.27, 48).rotateY(Math.PI / 2), panel, x, center)
}
add(
  'motor',
  new CylinderGeometry(0.071, 0.071, 0.095, 28).rotateZ(Math.PI / 2),
  rubber,
  -0.048,
  center,
)
for (const angle of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
  add('motor mount', new BoxGeometry(0.015, 0.48, 0.013), panel, -0.104, center).rotation.x = angle
}

const rotor = new Group()
rotor.name = FLOOR_FAN_ROTOR
rotor.position.set(0.026, center, 0)
model.add(rotor)
add(
  'hub',
  new CylinderGeometry(0.057, 0.057, 0.064, 28).rotateZ(Math.PI / 2),
  bladeMaterial,
  0,
  0,
  0,
  rotor,
)

const shape = new Shape()
shape.moveTo(-0.031, 0.038)
shape.quadraticCurveTo(-0.075, 0.13, -0.013, 0.222)
shape.quadraticCurveTo(0.045, 0.239, 0.069, 0.178)
shape.quadraticCurveTo(0.029, 0.144, 0.024, 0.041)
shape.closePath()
const blade = new ExtrudeGeometry(shape, {
  depth: 0.009,
  bevelEnabled: false,
  curveSegments: 8,
}).rotateY(Math.PI / 2)
for (let index = 0; index < 3; index++) {
  add('fan blade', blade, bladeMaterial, 0, 0, 0, rotor).rotation.x = (index * Math.PI * 2) / 3
}

for (const radius of [0.061, 0.102, 0.143, 0.184, 0.225]) {
  add(
    'grille ring',
    new RingGeometry(radius, radius + 0.004, 48).rotateY(Math.PI / 2),
    panel,
    0.121,
    center,
  )
}
for (const angle of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
  add('grille spoke', new BoxGeometry(0.005, 0.486, 0.004), panel, 0.121, center).rotation.x = angle
}

const binary = await new GLTFExporter().parseAsync(model, { binary: true })
if (!(binary instanceof ArrayBuffer)) throw new Error('Expected binary floor fan GLB')
const glb = Buffer.from(binary)
const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
const file = `${FLOOR_FAN_ASSET.id}.glb`
await writeFile(resolve(output, file), glb)
await writeFile(
  resolve(output, `${FLOOR_FAN_ASSET.id}.svg`),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path fill="#202a2d" d="M35 208h62v16H35zm124 0h62v16h-62z"/><path fill="#3c5a63" d="M49 171h14v41H49zm144 0h14v41h-14z"/><circle fill="#3c5a63" cx="128" cy="118" r="95"/><circle fill="#202a2d" cx="128" cy="118" r="82"/><g fill="#bac5c3"><path id="b" d="M119 109q-36-54 1-63 21-3 26 19-11 20-12 44z"/><use href="#b" transform="rotate(120 128 118)"/><use href="#b" transform="rotate(240 128 118)"/><circle cx="128" cy="118" r="19"/></g><g fill="none" stroke="#53676e" stroke-width="3"><circle cx="128" cy="118" r="34"/><circle cx="128" cy="118" r="49"/><circle cx="128" cy="118" r="65"/><path d="M46 118h164M128 36v164m-58-24L186 60M70 60l116 116"/></g><rect x="103" y="203" width="50" height="11" rx="4" fill="#53676e"/><circle cx="128" cy="208" r="4" fill="#52e1b4"/></svg>\n',
)
await writeFile(
  resolve(output, 'floor-fan-provenance.json'),
  `${JSON.stringify({ file, origin: 'Authored for HA3D by scripts/author-ha3d-floor-fan.ts', license: 'HA3D Beta Evaluation License 1.0', bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex') }, null, 2)}\n`,
)
