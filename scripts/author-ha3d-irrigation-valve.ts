import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  RingGeometry,
} from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  IRRIGATION_VALVE_ASSET,
  IRRIGATION_VALVE_INDICATOR,
} from '../apps/editor/lib/ha3d/irrigation-valve-asset'
import { DEVICE_POWER_COLORS } from '../apps/editor/lib/ha3d/powered-device'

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

const model = new Group()
model.name = IRRIGATION_VALVE_ASSET.name
model.userData.copyright = 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0'
const body = new MeshStandardMaterial({ name: 'slot_body', color: '#344549', roughness: 0.8 })
const coil = new MeshStandardMaterial({ name: 'slot_panel', color: '#2e5773', roughness: 0.69 })
const brass = new MeshStandardMaterial({ name: 'brass', color: '#a89a66', roughness: 0.66 })
const trim = new MeshStandardMaterial({ name: 'trim', color: '#242c2e', roughness: 0.82 })
const lens = new MeshStandardMaterial({
  name: 'status lens',
  color: DEVICE_POWER_COLORS.unavailable,
  roughness: 0.48,
})

function add(
  name: string,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  x: number,
  y: number,
  z = 0,
) {
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.position.set(x, y, z)
  model.add(mesh)
}

function round(radius: number, length: number, sides = 24) {
  return new CylinderGeometry(radius, radius, length, sides)
}

add('base', new BoxGeometry(0.21, 0.028, 0.145), body, 0, 0.014)
add('pipe barrel', round(0.056, 0.365).rotateZ(Math.PI / 2), body, 0, 0.083)
add('diaphragm housing', round(0.095, 0.095), body, 0, 0.104)
add('bonnet', round(0.086, 0.017), body, 0, 0.157)
for (const sign of [-1, 1]) {
  add('union nut', round(0.07, 0.056, 6).rotateZ(Math.PI / 2), brass, sign * 0.179, 0.083)
  add(
    'pipe lip',
    new RingGeometry(0.035, 0.053, 24).rotateY((sign * Math.PI) / 2),
    brass,
    sign * 0.21,
    0.083,
  )
  add('port recess', round(0.038, 0.002).rotateZ(Math.PI / 2), trim, sign * 0.208, 0.083)
}
for (let index = 0; index < 4; index++) {
  const angle = (index * Math.PI) / 2 + Math.PI / 4
  add(
    'bonnet bolt',
    round(0.008, 0.01, 6),
    brass,
    0.073 * Math.cos(angle),
    0.168,
    0.073 * Math.sin(angle),
  )
}
add('solenoid coil', round(0.043, 0.087), coil, 0, 0.2085)
add('coil cap', round(0.044, 0.018), trim, 0, 0.261)
add('cable gland', new BoxGeometry(0.043, 0.032, 0.048), trim, 0, 0.217, 0.045)
add(IRRIGATION_VALVE_INDICATOR, round(0.027, 0.007), lens, 0, 0.2735)

const binary = await new GLTFExporter().parseAsync(model, { binary: true })
if (!(binary instanceof ArrayBuffer)) throw new Error('Expected binary irrigation valve GLB')
const glb = Buffer.from(binary)
const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
const file = `${IRRIGATION_VALVE_ASSET.id}.glb`
await writeFile(resolve(output, file), glb)
await writeFile(
  resolve(output, `${IRRIGATION_VALVE_ASSET.id}.svg`),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="M40 196h178l-19 16H59Z" fill="#25343a"/><rect x="38" y="128" width="180" height="59" rx="27" fill="#42595e"/><path d="M21 132l16-10h38l12 15v41l-13 15H36l-15-11zm148 5 13-15h37l16 10v50l-15 11h-37l-14-15z" fill="#a89a66"/><path d="M24 142h53v30H24zm156 0h52v30h-52z" fill="#c4b781"/><path d="M74 129q0-21 54-21t54 21v30q0 23-54 23t-54-23z" fill="#344549"/><ellipse cx="128" cy="126" rx="54" ry="19" fill="#51696c"/><path d="M100 66h56v53c0 19-56 19-56 0z" fill="#2e5773"/><path d="M152 89h20v17h-20z" fill="#242c2e"/><ellipse cx="128" cy="64" rx="30" ry="14" fill="#242c2e"/><ellipse cx="128" cy="62" rx="13" ry="7" fill="#52e1b4"/></svg>\n',
)
await writeFile(
  resolve(output, 'irrigation-valve-provenance.json'),
  `${JSON.stringify(
    {
      file,
      origin: 'Authored for HA3D by scripts/author-ha3d-irrigation-valve.ts',
      license: 'HA3D Beta Evaluation License 1.0',
      bytes: glb.length,
      sha256: createHash('sha256').update(glb).digest('hex'),
    },
    null,
    2,
  )}\n`,
)
