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
  IRRIGATION_PUMP_ASSET,
  IRRIGATION_PUMP_INDICATOR,
  IRRIGATION_PUMP_ROTOR,
} from '../apps/editor/lib/ha3d/irrigation-pump-asset'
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
model.name = IRRIGATION_PUMP_ASSET.name
model.userData.copyright = 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0'
const body = new MeshStandardMaterial({ name: 'slot_body', color: '#315e61', roughness: 0.69 })
const panel = new MeshStandardMaterial({ name: 'slot_panel', color: '#426573', roughness: 0.74 })
const dark = new MeshStandardMaterial({ name: 'graphite', color: '#242c2e', roughness: 0.83 })
const brass = new MeshStandardMaterial({ name: 'brass', color: '#b4a272', roughness: 0.63 })
const fan = new MeshStandardMaterial({ name: 'vent fan', color: '#6aadb3', roughness: 0.7 })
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
  parent = model,
) {
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function round(radius: number, length: number, sides = 24) {
  return new CylinderGeometry(radius, radius, length, sides)
}

add('mounting base', new BoxGeometry(0.48, 0.025, 0.23), dark, 0, 0.0125)
add('motor saddle', new BoxGeometry(0.24, 0.045, 0.14), body, 0.09, 0.036)
add('pump casing', round(0.11, 0.085).rotateZ(Math.PI / 2), body, -0.135, 0.135)
add('casing flange', round(0.102, 0.018).rotateZ(Math.PI / 2), panel, -0.185, 0.135)
add('inlet union', round(0.056, 0.055, 6).rotateZ(Math.PI / 2), brass, -0.2225, 0.135)
add('inlet recess', round(0.033, 0.002).rotateZ(Math.PI / 2), dark, -0.248, 0.135)
add('discharge neck', round(0.044, 0.058), body, -0.135, 0.241)
add('discharge union', round(0.052, 0.032, 6), brass, -0.135, 0.279)
add('discharge recess', round(0.03, 0.002), dark, -0.135, 0.293)
add('shaft coupling', round(0.051, 0.09).rotateZ(Math.PI / 2), dark, -0.06, 0.135)
add('motor shell', round(0.087, 0.238).rotateZ(Math.PI / 2), body, 0.095, 0.135)
for (const x of [-0.008, 0.027, 0.062, 0.097, 0.132, 0.167]) {
  add('cooling fin', round(0.095, 0.011).rotateZ(Math.PI / 2), panel, x, 0.135)
}
add('terminal housing', new BoxGeometry(0.148, 0.052, 0.09), panel, 0.083, 0.235)
add(IRRIGATION_PUMP_INDICATOR, round(0.019, 0.006), lens, 0.11, 0.264)
add('vent housing', round(0.085, 0.021).rotateZ(Math.PI / 2), dark, 0.2205, 0.135)

const rotor = new Group()
rotor.name = IRRIGATION_PUMP_ROTOR
rotor.position.set(0.239, 0.135, 0)
model.add(rotor)
add('vent hub', round(0.019, 0.009).rotateZ(Math.PI / 2), fan, 0, 0, 0, rotor)
for (let index = 0; index < 5; index++) {
  const angle = (index * Math.PI * 2) / 5
  const blade = add(
    'vent blade',
    new BoxGeometry(0.006, 0.044, 0.018),
    fan,
    0,
    0.04 * Math.cos(angle),
    0.04 * Math.sin(angle),
    rotor,
  )
  blade.rotation.x = angle + 0.3
}
add('vent rim', new RingGeometry(0.069, 0.085, 32).rotateY(Math.PI / 2), panel, 0.25, 0.135)
for (const y of [0.101, 0.169]) {
  add('vent guard', new BoxGeometry(0.004, 0.007, 0.118), dark, 0.247, y)
}

const binary = await new GLTFExporter().parseAsync(model, { binary: true })
if (!(binary instanceof ArrayBuffer)) throw new Error('Expected binary irrigation pump GLB')
const glb = Buffer.from(binary)
const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
const file = `${IRRIGATION_PUMP_ASSET.id}.glb`
await writeFile(resolve(output, file), glb)
await writeFile(
  resolve(output, `${IRRIGATION_PUMP_ASSET.id}.svg`),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path fill="#242c2e" d="M24 185h208l-16 17H39z"/><path fill="#315e61" d="M42 118h164v66H42z"/><ellipse fill="#426573" cx="190" cy="151" rx="40" ry="40"/><circle fill="#242c2e" cx="197" cy="151" r="32"/><path fill="#6aadb3" d="m193 149 2-24 12 1-2 22 18 12-7 10-19-12-18 13-7-10z"/><circle fill="#6aadb3" cx="198" cy="151" r="8"/><path stroke="#242c2e" stroke-width="4" d="M172 138h51m-51 26h51"/><path fill="#426573" d="M89 95h69v26H89z"/><ellipse fill="#52e1b4" cx="131" cy="96" rx="9" ry="4"/><path fill="#b4a272" d="M26 133h30v29H26zm32-56h32v30H58z"/><path fill="#315e61" d="M60 103h28v34H60z"/><path stroke="#426573" stroke-width="5" d="M94 125v48m15-48v48m15-48v48m15-48v48"/></svg>\n',
)
await writeFile(
  resolve(output, 'irrigation-pump-provenance.json'),
  `${JSON.stringify(
    {
      file,
      origin: 'Authored for HA3D by scripts/author-ha3d-irrigation-pump.ts',
      license: 'HA3D Beta Evaluation License 1.0',
      bytes: glb.length,
      sha256: createHash('sha256').update(glb).digest('hex'),
    },
    null,
    2,
  )}\n`,
)
