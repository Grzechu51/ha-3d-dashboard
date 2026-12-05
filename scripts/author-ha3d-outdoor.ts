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
} from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import {
  HA3D_DEVICE_ASSETS,
  RAIN_SENSOR_ASSET_ID,
  SOIL_MOISTURE_ASSET_ID,
} from '../apps/editor/lib/ha3d/device-assets'
import { DRIVEWAY_GATE_ASSET, DRIVEWAY_GATE_LEAF } from '../apps/editor/lib/ha3d/gate-asset'

// GLTFExporter reads its in-memory Blob through the browser FileReader API.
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

function finish(name: string, color: string) {
  return new MeshStandardMaterial({ name, color, roughness: 0.72 })
}

function part(
  parent: Group,
  name: string,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  position: [number, number, number],
) {
  const mesh = new Mesh(geometry, material)
  mesh.name = name
  mesh.position.set(...position)
  parent.add(mesh)
  return mesh
}

function box(
  parent: Group,
  name: string,
  size: [number, number, number],
  position: [number, number, number],
  material: MeshStandardMaterial,
) {
  return part(parent, name, new BoxGeometry(...size), material, position)
}

const gate = new Group()
const body = finish('slot_body', '#35434a')
const panel = finish('slot_panel', '#50666e')
const rail = finish('galvanized rail', '#8c9998')
const footing = finish('concrete', '#727c74')
const hardware = finish('motor trim', '#222b2e')
box(gate, 'track foundation', [7.6, 0.02, 0.32], [0, 0.01, 0], footing)
box(gate, 'guide track', [7.6, 0.022, 0.035], [0, 0.031, 0.057], rail)
for (const [name, x] of [
  ['receiver-post', -3.72],
  ['motor-post', -0.005],
] as const) {
  box(gate, name, [0.14, 1.657, 0.14], [x, 0.8285, -0.074], body)
  box(gate, `${name} cap`, [0.16, 0.023, 0.16], [x, 1.6685, -0.074], body)
}
box(gate, 'motor housing', [0.29, 0.34, 0.23], [0.25, 0.17, -0.042], body)
box(gate, 'motor lid', [0.302, 0.035, 0.225], [0.25, 0.355, -0.042], hardware)
box(gate, 'end stop', [0.09, 0.106, 0.09], [3.745, 0.053, 0.057], body)
const leaf = new Group()
leaf.name = DRIVEWAY_GATE_LEAF
gate.add(leaf)
box(leaf, 'bottom beam', [3.58, 0.11, 0.07], [-1.855, 0.134, 0.057], panel)
box(leaf, 'top beam', [3.58, 0.075, 0.065], [-1.855, 1.535, 0.057], panel)
for (const x of [-3.6075, -0.1025])
  box(leaf, 'upright', [0.075, 1.32, 0.065], [x, 0.842, 0.057], panel)
for (let i = 0; i < 12; i++)
  box(leaf, 'slat', [0.062, 1.318, 0.038], [-3.443 + i * 0.287, 0.841, 0.057], panel)
for (const x of [-3.2, -0.52]) {
  part(
    leaf,
    'track roller',
    new CylinderGeometry(0.056, 0.056, 0.035, 16).rotateX(Math.PI / 2),
    hardware,
    [x, 0.088, 0.057],
  )
}

const soil = new Group()
const rain = new Group()
const sensorBody = finish('slot_body', '#374b41')
const sensorPanel = finish('slot_panel', '#719684')
const probe = finish('probe and rain traces', '#c0a870')
box(soil, 'soil stake', [0.04, 0.142, 0.023], [0, 0.071, 0], sensorBody)
box(soil, 'probe plate', [0.035, 0.094, 0.005], [0, 0.058, 0.014], probe)
box(soil, 'outdoor casing', [0.092, 0.084, 0.062], [0, 0.178, 0], sensorBody)
box(soil, 'front cover', [0.074, 0.058, 0.004], [0, 0.179, 0.029], sensorPanel)
box(soil, 'vent seam', [0.051, 0.006, 0.004], [0, 0.164, 0.029], hardware)

box(rain, 'mounting foot', [0.17, 0.027, 0.145], [0, 0.0135, 0], sensorBody)
box(rain, 'stand', [0.028, 0.179, 0.027], [0, 0.11, 0], sensorBody)
box(rain, 'rain collector housing', [0.154, 0.027, 0.118], [0, 0.2075, 0], sensorBody)
box(rain, 'collector plate', [0.14, 0.006, 0.1], [0, 0.223, 0], sensorPanel)
for (const x of [-0.058, -0.038, -0.018, 0.002, 0.022, 0.042, 0.062]) {
  box(rain, 'rain collector trace', [0.005, 0.004, 0.077], [x, 0.228, 0], probe)
}

const catalog = [
  {
    asset: DRIVEWAY_GATE_ASSET,
    model: gate,
    svg: '<rect x="14" y="164" width="228" height="7" rx="2" fill="#8c9998"/><path fill="#35434a" d="M20 82h9v84h-9zm110 0h9v84h-9zm15 59h18v25h-18z"/><path fill="none" stroke="#50666e" stroke-width="5" d="M32 96h94v62H32zM43 99v57m14-57v57m14-57v57m14-57v57m14-57v57m14-57v57"/><path fill="none" stroke="#719684" stroke-width="4" d="M170 128h54m-13-10 13 10-13 10"/>',
  },
  {
    asset: HA3D_DEVICE_ASSETS.find(({ id }) => id === SOIL_MOISTURE_ASSET_ID)!,
    model: soil,
    svg: '<path fill="#374b41" d="M108 117h40v102l-20 17-20-17z"/><path stroke="#c0a870" stroke-width="5" d="M118 143v71m20-71v71"/><rect fill="#374b41" x="85" y="27" width="86" height="91" rx="9"/><rect fill="#719684" x="96" y="41" width="64" height="61" rx="5"/><path d="M128 51q19 23 0 37-19-14 0-37Z" fill="#dbe7df"/>',
  },
  {
    asset: HA3D_DEVICE_ASSETS.find(({ id }) => id === RAIN_SENSOR_ASSET_ID)!,
    model: rain,
    svg: '<path fill="#374b41" d="M119 116h18v90h-18zM65 201h126v20H65z"/><path fill="#374b41" d="m53 55 120-15 37 68-123 23z"/><path fill="#719684" d="m64 57 102-12 33 55-106 22z"/><path fill="none" stroke="#c0a870" stroke-width="4" d="m79 63 23 47m-7-49 23 46m-8-48 24 43m-7-44 24 42m-8-46 25 43m-9-45 25 40"/>',
  },
]
const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
for (const { asset, model, svg } of catalog) {
  model.name = asset.name
  model.userData.copyright = 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0'
  const binary = await new GLTFExporter().parseAsync(model, { binary: true })
  if (!(binary instanceof ArrayBuffer)) throw new Error(`Expected binary GLB for ${asset.id}`)
  const bytes = Buffer.from(binary)
  const file = `${asset.id}.glb`
  await writeFile(resolve(output, file), bytes)
  await writeFile(
    resolve(output, `${asset.id}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${svg}</svg>\n`,
  )
  await writeFile(
    resolve(output, `${asset.id}-provenance.json`),
    `${JSON.stringify({ file, origin: 'Authored for HA3D by scripts/author-ha3d-outdoor.ts', license: 'HA3D Beta Evaluation License 1.0', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }, null, 2)}\n`,
  )
}
