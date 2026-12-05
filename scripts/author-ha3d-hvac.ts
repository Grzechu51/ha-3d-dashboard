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
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  AIR_CONDITIONER_ASSET,
  AIR_CONDITIONER_INDICATOR,
  AIR_CONDITIONER_LOUVER,
  HEAT_RECOVERY_ASSET,
  HEAT_RECOVERY_INDICATOR,
  HEAT_RECOVERY_ROTOR,
} from '../apps/editor/lib/ha3d/hvac-assets'
import { DEVICE_POWER_COLORS } from '../apps/editor/lib/ha3d/powered-device'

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

function material(name: string, color: string, roughness = 0.7) {
  return new MeshStandardMaterial({ name, color, roughness })
}

function add(
  parent: Group,
  name: string,
  geometry: BufferGeometry,
  finish: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new Mesh(geometry, finish)
  mesh.name = name
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

const ac = new Group()
const acBody = material('slot_body', '#e1e8e9', 0.48)
const acPanel = material('slot_panel', '#b5c2c8', 0.57)
const dark = material('vent interior', '#263139', 0.82)
const lens = material('status lens', DEVICE_POWER_COLORS.unavailable, 0.5)
add(
  ac,
  'wall housing',
  new RoundedBoxGeometry(0.9, 0.26, 0.205, 3, 0.026),
  acBody,
  0,
  0.165,
  0.1025,
)
add(
  ac,
  'front cover',
  new RoundedBoxGeometry(0.861, 0.177, 0.035, 3, 0.016),
  acBody,
  0,
  0.172,
  0.195,
)
add(ac, 'outlet', new RoundedBoxGeometry(0.823, 0.08, 0.046, 2, 0.006), dark, 0, 0.04, 0.194)
add(ac, 'outlet guide', new BoxGeometry(0.8, 0.004, 0.013), acPanel, 0, 0.028, 0.214)
add(ac, 'cover seam', new BoxGeometry(0.805, 0.003, 0.005), acPanel, 0, 0.102, 0.211)
add(
  ac,
  'display window',
  new RoundedBoxGeometry(0.094, 0.031, 0.008, 2, 0.004),
  dark,
  0.303,
  0.161,
  0.216,
)
add(
  ac,
  AIR_CONDITIONER_INDICATOR,
  new RoundedBoxGeometry(0.042, 0.008, 0.006, 2, 0.002),
  lens,
  0.302,
  0.162,
  0.222,
)
const louver = new Group()
louver.name = AIR_CONDITIONER_LOUVER
louver.position.set(0, 0.073, 0.219)
ac.add(louver)
add(
  louver,
  'movable outlet flap',
  new RoundedBoxGeometry(0.808, 0.067, 0.009, 2, 0.004),
  acPanel,
  0,
  -0.0335,
  0,
)

const hrv = new Group()
const hrvBody = material('slot_body', '#40565e', 0.68)
const hrvPanel = material('slot_panel', '#a5b6b8', 0.64)
const duct = material('duct metal', '#7f939b', 0.58)
const impeller = material('impeller', '#73b3bc', 0.55)
add(
  hrv,
  'insulated housing',
  new RoundedBoxGeometry(0.64, 0.55, 0.296, 3, 0.016),
  hrvBody,
  0,
  0.275,
  0.148,
)
add(
  hrv,
  'service cover',
  new RoundedBoxGeometry(0.588, 0.455, 0.024, 3, 0.012),
  hrvPanel,
  0,
  0.266,
  0.293,
)
for (const x of [-0.225, -0.075, 0.075, 0.225]) {
  add(hrv, 'duct connector', new CylinderGeometry(0.058, 0.064, 0.13, 24), duct, x, 0.605, 0.148)
  add(
    hrv,
    'duct lip',
    new RingGeometry(0.045, 0.057, 24).rotateX(-Math.PI / 2),
    hrvPanel,
    x,
    0.67,
    0.148,
  )
  add(hrv, 'duct recess', new CylinderGeometry(0.046, 0.046, 0.004, 24), dark, x, 0.665, 0.148)
}
for (const y of [0.138, 0.383]) {
  add(
    hrv,
    'cover latch',
    new RoundedBoxGeometry(0.032, 0.07, 0.015, 2, 0.005),
    hrvBody,
    0.258,
    y,
    0.3075,
  )
}
add(hrv, 'status bezel', new BoxGeometry(0.114, 0.038, 0.01), dark, 0.067, 0.408, 0.308)
add(
  hrv,
  HEAT_RECOVERY_INDICATOR,
  new RoundedBoxGeometry(0.048, 0.009, 0.006, 2, 0.002),
  lens,
  0.067,
  0.409,
  0.312,
)

const fanHousing = new Group()
fanHousing.position.set(-0.115, 0.239, 0.308)
fanHousing.rotation.y = -Math.PI / 2
hrv.add(fanHousing)
add(
  fanHousing,
  'inspection window',
  new CylinderGeometry(0.102, 0.102, 0.006, 36).rotateZ(Math.PI / 2),
  dark,
  0,
  0,
  0,
)
add(
  fanHousing,
  'window rim',
  new RingGeometry(0.088, 0.103, 36).rotateY(Math.PI / 2),
  hrvBody,
  0.007,
  0,
  0,
)
const rotor = new Group()
rotor.name = HEAT_RECOVERY_ROTOR
fanHousing.add(rotor)
add(
  rotor,
  'impeller hub',
  new CylinderGeometry(0.02, 0.02, 0.006, 16).rotateZ(Math.PI / 2),
  impeller,
  0.004,
  0,
  0,
)
for (let index = 0; index < 5; index++) {
  const angle = index * ((Math.PI * 2) / 5)
  const blade = add(
    rotor,
    'impeller blade',
    new BoxGeometry(0.004, 0.062, 0.026),
    impeller,
    0.004,
    0.052 * Math.cos(angle),
    0.052 * Math.sin(angle),
  )
  blade.rotation.x = angle + 0.32
}

const catalog = [
  {
    asset: AIR_CONDITIONER_ASSET,
    model: ac,
    provenance: 'wall-air-conditioner-provenance.json',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="M26 86h204q12 0 12 13v58q-2 16-17 16H34q-19-1-20-16V99q0-13 12-13Z" fill="#b5c2c8"/><rect x="19" y="79" width="218" height="75" rx="18" fill="#e1e8e9"/><path d="M29 143h198v13H29z" fill="#263139"/><path d="M35 153h186l-7 13H42z" fill="#a3b5bf"/><rect x="179" y="110" width="38" height="15" rx="4" fill="#263139"/><path d="M188 117h20" stroke="#65d9ff" stroke-width="3"/></svg>',
  },
  {
    asset: HEAT_RECOVERY_ASSET,
    model: hrv,
    provenance: 'heat-recovery-ventilator-provenance.json',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="M49 33h32v41H49zm42 0h32v41H91zm42 0h32v41h-32zm42 0h32v41h-32z" fill="#7f939b"/><rect x="33" y="65" width="190" height="160" rx="10" fill="#40565e"/><rect x="46" y="79" width="164" height="133" rx="6" fill="#a5b6b8"/><circle cx="98" cy="150" r="32" fill="#263139"/><g fill="#73b3bc"><path id="b" d="M97 143q-11-23 1-24 12 0 11 9l-6 17z"/><use href="#b" transform="rotate(120 98 150)"/><use href="#b" transform="rotate(240 98 150)"/><circle cx="98" cy="150" r="7"/></g><rect x="135" y="105" width="50" height="17" rx="3" fill="#263139"/><path d="M148 113h24" stroke="#52e1b4" stroke-width="4"/><path d="M194 116v23m0 34v23" stroke="#40565e" stroke-width="9"/></svg>',
  },
]

const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
for (const { asset, model, provenance, svg } of catalog) {
  model.name = asset.name
  model.userData.copyright = 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0'
  const binary = await new GLTFExporter().parseAsync(model, { binary: true })
  if (!(binary instanceof ArrayBuffer)) throw new Error(`Expected binary GLB for ${asset.id}`)
  const glb = Buffer.from(binary)
  const file = `${asset.id}.glb`
  await writeFile(resolve(output, file), glb)
  await writeFile(resolve(output, `${asset.id}.svg`), `${svg}\n`)
  await writeFile(
    resolve(output, provenance),
    `${JSON.stringify({ file, origin: 'Authored for HA3D by scripts/author-ha3d-hvac.ts', license: 'HA3D Beta Evaluation License 1.0', bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex') }, null, 2)}\n`,
  )
}
