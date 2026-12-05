import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { HA3D_DEVICE_ASSETS } from '../apps/editor/lib/ha3d/device-assets'

const output = resolve(import.meta.dir, '../apps/editor/public/ha3d-assets/v1')
await mkdir(output, { recursive: true })

// The binary exporter reads an in-memory Blob through the browser FileReader API.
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

const colors = { body: '#dedfd7', panel: '#f1f0e6', detail: '#2e3837', lens: '#c4d3cd' }
type Finish = keyof typeof colors
const materials = Object.fromEntries(
  Object.entries(colors).map(([slot, color]) => [
    slot,
    new MeshStandardMaterial({
      name: slot === 'body' || slot === 'panel' ? `slot_${slot}` : slot,
      color,
      roughness: slot === 'lens' ? 0.45 : 0.68,
    }),
  ]),
)

function part(
  root: Group,
  name: string,
  geometry: BufferGeometry,
  x: number,
  y: number,
  z: number,
  finish: Finish,
) {
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  const normal = geometry.getAttribute('normal')
  for (let index = 0; index < uv.count; index++) {
    const axes = [
      Math.abs(normal.getX(index)),
      Math.abs(normal.getY(index)),
      Math.abs(normal.getZ(index)),
    ]
    const dominant = axes.indexOf(Math.max(...axes))
    uv.setXY(
      index,
      dominant === 0 ? position.getZ(index) : position.getX(index),
      dominant === 1 ? position.getZ(index) : position.getY(index),
    )
  }
  const mesh = new Mesh(geometry, materials[finish])
  mesh.name = name
  mesh.position.set(x, y, z)
  root.add(mesh)
}

const disk = (radius: number, depth: number) =>
  new CylinderGeometry(radius, radius, depth, 24).rotateX(Math.PI / 2)

const models = {
  'ha3d-knx-push-button': (root: Group) => {
    part(root, 'wall plate', new BoxGeometry(0.086, 0.086, 0.013), 0, 0.043, 0.0065, 'body')
    part(root, 'tactile key', new BoxGeometry(0.062, 0.062, 0.009), 0, 0.043, 0.0175, 'panel')
    part(root, 'locator', new BoxGeometry(0.012, 0.002, 0.001), 0, 0.025, 0.0225, 'lens')
  },
  'ha3d-wall-touch-panel': (root: Group) => {
    part(root, 'wall frame', new BoxGeometry(0.16, 0.095, 0.016), 0, 0.0475, 0.008, 'body')
    part(root, 'bezel', new BoxGeometry(0.153, 0.088, 0.006), 0, 0.0475, 0.019, 'panel')
    part(root, 'display', new BoxGeometry(0.136, 0.071, 0.001), 0, 0.049, 0.0225, 'detail')
    part(root, 'locator', new BoxGeometry(0.012, 0.002, 0.001), 0, 0.011, 0.0225, 'lens')
  },
  'ha3d-standard-outlet': (root: Group) => {
    part(root, 'wall plate', new BoxGeometry(0.09, 0.09, 0.014), 0, 0.045, 0.007, 'body')
    part(root, 'socket insert', disk(0.033, 0.009), 0, 0.045, 0.0185, 'panel')
    for (const x of [-0.011, 0.011]) {
      part(root, 'socket opening', disk(0.0036, 0.001), x, 0.045, 0.0235, 'detail')
    }
    part(root, 'earth contact', new BoxGeometry(0.013, 0.003, 0.001), 0, 0.071, 0.0235, 'detail')
  },
  'ha3d-double-wall-switch': (root: Group) => {
    part(root, 'wall plate', new BoxGeometry(0.086, 0.086, 0.012), 0, 0.043, 0.006, 'body')
    part(root, 'rocker surround', new BoxGeometry(0.063, 0.064, 0.004), 0, 0.043, 0.014, 'detail')
    for (const [name, x] of [
      ['left rocker', -0.0155],
      ['right rocker', 0.0155],
    ] as const) {
      part(root, name, new BoxGeometry(0.029, 0.06, 0.007), x, 0.043, 0.0185, 'panel')
    }
  },
  'ha3d-smoke-detector': (root: Group) => {
    part(root, 'ceiling plate', new CylinderGeometry(0.058, 0.057, 0.012, 24), 0, -0.006, 0, 'body')
    part(root, 'vent ring', new CylinderGeometry(0.056, 0.05, 0.023, 24), 0, -0.0235, 0, 'panel')
    for (let index = 0; index < 8; index++) {
      const angle = (index * Math.PI) / 4
      const vent = new BoxGeometry(0.012, 0.0015, 0.003).rotateY(-angle)
      part(root, 'vent', vent, Math.cos(angle) * 0.036, -0.03575, Math.sin(angle) * 0.036, 'detail')
    }
    part(root, 'test button', new CylinderGeometry(0.01, 0.01, 0.003, 16), 0, -0.0365, 0, 'body')
  },
  'ha3d-wall-thermostat': (root: Group) => {
    part(root, 'housing', new BoxGeometry(0.09, 0.09, 0.019), 0, 0.045, 0.0095, 'body')
    part(root, 'face', new BoxGeometry(0.083, 0.083, 0.007), 0, 0.045, 0.0225, 'panel')
    part(root, 'display glass', new BoxGeometry(0.057, 0.038, 0.002), 0, 0.053, 0.027, 'lens')
    for (const x of [-0.02, 0, 0.02])
      part(root, 'key', disk(0.004, 0.003), x, 0.019, 0.0275, 'detail')
  },
  'ha3d-smart-outlet': (root: Group) => {
    part(root, 'wall plate', new BoxGeometry(0.09, 0.09, 0.018), 0, 0.045, 0.009, 'body')
    part(root, 'socket insert', disk(0.033, 0.019), 0, 0.047, 0.0275, 'panel')
    for (const x of [-0.011, 0.011]) {
      part(root, 'socket opening', disk(0.0036, 0.001), x, 0.047, 0.0375, 'detail')
    }
    part(root, 'earth contact', new BoxGeometry(0.013, 0.003, 0.001), 0, 0.073, 0.0375, 'detail')
    part(root, 'power button', disk(0.004, 0.002), 0.033, 0.013, 0.019, 'detail')
  },
  'ha3d-wall-switch': (root: Group) => {
    part(root, 'wall plate', new BoxGeometry(0.086, 0.086, 0.012), 0, 0.043, 0.006, 'body')
    part(root, 'rocker surround', new BoxGeometry(0.063, 0.064, 0.004), 0, 0.043, 0.014, 'detail')
    part(root, 'rocker', new BoxGeometry(0.06, 0.06, 0.007), 0, 0.043, 0.0185, 'panel')
  },
  'ha3d-pir-sensor': (root: Group) => {
    part(root, 'housing', new BoxGeometry(0.064, 0.098, 0.022), 0, 0.049, 0.011, 'body')
    part(root, 'face', new BoxGeometry(0.058, 0.09, 0.008), 0, 0.049, 0.026, 'panel')
    const lens = new SphereGeometry(1, 20, 12).scale(0.025, 0.029, 0.016)
    part(root, 'PIR lens', lens, 0, 0.041, 0.029, 'lens')
    part(root, 'aperture', disk(0.0025, 0.001), 0, 0.082, 0.0305, 'detail')
  },
  'ha3d-temperature-sensor': (root: Group) => {
    part(root, 'housing', new BoxGeometry(0.072, 0.063, 0.017), 0, 0.0315, 0.0085, 'body')
    part(root, 'face', new BoxGeometry(0.066, 0.057, 0.006), 0, 0.0315, 0.02, 'panel')
    part(root, 'sensor grille', new BoxGeometry(0.039, 0.021, 0.002), 0, 0.037, 0.024, 'lens')
    for (const x of [-0.013, 0, 0.013]) {
      part(root, 'vent', new BoxGeometry(0.008, 0.002, 0.001), x, 0.014, 0.0235, 'detail')
    }
  },
  'ha3d-leak-sensor': (root: Group) => {
    part(root, 'sealed base', new CylinderGeometry(0.0325, 0.0325, 0.013, 24), 0, 0.0065, 0, 'body')
    part(root, 'lid', new CylinderGeometry(0.026, 0.031, 0.008, 24), 0, 0.017, 0, 'panel')
    part(root, 'status window', new CylinderGeometry(0.004, 0.004, 0.001, 16), 0, 0.0215, 0, 'lens')
    for (const x of [-0.016, 0.016]) {
      part(root, 'probe', new BoxGeometry(0.006, 0.004, 0.008), x, 0.004, 0.026, 'detail')
    }
  },
  'ha3d-contact-sensor': (root: Group) => {
    part(
      root,
      'transmitter base',
      new BoxGeometry(0.029, 0.064, 0.013),
      -0.008,
      0.032,
      0.0065,
      'body',
    )
    part(
      root,
      'transmitter cover',
      new BoxGeometry(0.026, 0.06, 0.008),
      -0.008,
      0.032,
      0.017,
      'panel',
    )
    part(root, 'magnet case', new BoxGeometry(0.012, 0.045, 0.014), 0.0165, 0.032, 0.007, 'body')
    part(
      root,
      'alignment mark',
      new BoxGeometry(0.003, 0.006, 0.001),
      0.002,
      0.032,
      0.0205,
      'detail',
    )
  },
}

const thumbnails = {
  'ha3d-knx-push-button':
    '<rect x="39" y="39" width="178" height="178" rx="17" fill="#dedfd7"/><rect x="60" y="60" width="136" height="136" rx="12" fill="#f1f0e6" stroke="#b5bab0" stroke-width="3"/><rect x="115" y="161" width="26" height="5" rx="2" fill="#789d91"/>',
  'ha3d-wall-touch-panel':
    '<rect x="18" y="62" width="220" height="132" rx="15" fill="#dedfd7"/><rect x="24" y="68" width="208" height="120" rx="12" fill="#f1f0e6"/><rect x="35" y="77" width="186" height="97" rx="7" fill="#2e3837"/><rect x="120" y="179" width="16" height="3" rx="1.5" fill="#789d91"/>',
  'ha3d-standard-outlet':
    '<rect x="38" y="38" width="180" height="180" rx="18" fill="#dedfd7"/><circle cx="128" cy="128" r="65" fill="#f1f0e6" stroke="#acafa5" stroke-width="3"/><path stroke="#2e3837" stroke-width="5" d="M116 80h24"/><circle cx="106" cy="128" r="7" fill="#2e3837"/><circle cx="150" cy="128" r="7" fill="#2e3837"/>',
  'ha3d-double-wall-switch':
    '<rect x="42" y="42" width="172" height="172" rx="16" fill="#dedfd7"/><rect x="65" y="64" width="126" height="128" rx="8" fill="#2e3837"/><g fill="#f1f0e6"><rect x="68" y="67" width="58" height="120" rx="5"/><rect x="130" y="67" width="58" height="120" rx="5"/></g><path d="M74 178h45m17 0h46" stroke="#c4c7bb" stroke-width="4" stroke-linecap="round"/>',
  'ha3d-smoke-detector':
    '<circle cx="128" cy="128" r="91" fill="#dedfd7"/><circle cx="128" cy="128" r="81" fill="#f1f0e6"/><circle cx="128" cy="128" r="57" fill="none" stroke="#606764" stroke-width="7" stroke-dasharray="15 29.8"/><circle cx="128" cy="128" r="17" fill="#dedfd7" stroke="#b5bab0" stroke-width="3"/>',
  'ha3d-wall-thermostat':
    '<rect x="35" y="35" width="186" height="186" rx="19" fill="#dedfd7"/><rect x="43" y="43" width="170" height="170" rx="16" fill="#f1f0e6"/><rect x="70" y="72" width="116" height="78" rx="9" fill="#c4d3cd"/><path d="M116 112h24" stroke="#859e96" stroke-width="4" stroke-linecap="round"/><g fill="#2e3837"><circle cx="87" cy="183" r="7"/><circle cx="128" cy="183" r="7"/><circle cx="169" cy="183" r="7"/></g>',
  'ha3d-smart-outlet':
    '<rect x="38" y="38" width="180" height="180" rx="18" fill="#dedfd7"/><circle cx="128" cy="122" r="65" fill="#f1f0e6" stroke="#acafa5" stroke-width="3"/><path stroke="#2e3837" stroke-width="5" d="M116 74h24"/><circle cx="106" cy="122" r="7" fill="#2e3837"/><circle cx="150" cy="122" r="7" fill="#2e3837"/><circle cx="194" cy="191" r="8" fill="#2e3837"/>',
  'ha3d-wall-switch':
    '<rect x="42" y="42" width="172" height="172" rx="16" fill="#dedfd7"/><rect x="65" y="64" width="126" height="128" rx="8" fill="#2e3837"/><rect x="68" y="67" width="120" height="120" rx="7" fill="#f1f0e6"/><path d="M74 178h108" stroke="#c4c7bb" stroke-width="5" stroke-linecap="round"/>',
  'ha3d-pir-sensor':
    '<rect x="64" y="30" width="128" height="196" rx="22" fill="#dedfd7"/><rect x="70" y="38" width="116" height="180" rx="16" fill="#f1f0e6"/><ellipse cx="128" cy="144" rx="50" ry="58" fill="#c4d3cd"/><path d="M98 136q30-14 60 0m-59 19q29-13 58 0" fill="none" stroke="#a1b6af" stroke-width="4"/><circle cx="128" cy="67" r="5" fill="#2e3837"/>',
  'ha3d-temperature-sensor':
    '<rect x="35" y="48" width="186" height="160" rx="18" fill="#dedfd7"/><rect x="44" y="56" width="168" height="144" rx="14" fill="#f1f0e6"/><rect x="78" y="77" width="100" height="53" rx="8" fill="#c4d3cd"/><path d="M85 171h20m13 0h20m13 0h20" stroke="#2e3837" stroke-width="5" stroke-linecap="round"/>',
  'ha3d-leak-sensor':
    '<circle cx="128" cy="128" r="90" fill="#dedfd7"/><circle cx="128" cy="128" r="76" fill="#f1f0e6"/><path d="M128 83c-22 28-30 40-30 55a30 30 0 0 0 60 0c0-15-8-27-30-55Z" fill="#7dabb6"/>',
  'ha3d-contact-sensor':
    '<rect x="56" y="28" width="91" height="200" rx="13" fill="#dedfd7"/><rect x="61" y="34" width="81" height="188" rx="11" fill="#f1f0e6"/><rect x="159" y="58" width="38" height="140" rx="8" fill="#dedfd7"/><path d="M132 121v14" stroke="#2e3837" stroke-width="6" stroke-linecap="round"/>',
}

const provenance = []
for (const asset of HA3D_DEVICE_ASSETS.filter((item) => item.category === 'appliance')) {
  const id = asset.id as keyof typeof models
  const model = new Group()
  model.name = asset.name
  models[id](model)
  model.userData.copyright = 'HA 3D Dashboard contributors; HA3D Beta Evaluation License 1.0'
  const binary = await new GLTFExporter().parseAsync(model, { binary: true })
  if (!(binary instanceof ArrayBuffer)) throw new Error(`Expected GLB for ${id}`)
  const glb = Buffer.from(binary)
  const file = `${id}.glb`
  await writeFile(resolve(output, file), glb)
  await writeFile(
    resolve(output, `${id}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${thumbnails[id]}</svg>\n`,
  )
  provenance.push({
    file,
    bytes: glb.length,
    sha256: createHash('sha256').update(glb).digest('hex'),
  })
}
await writeFile(
  resolve(output, 'devices-provenance.json'),
  `${JSON.stringify(
    {
      origin: 'Authored for HA3D by scripts/author-ha3d-devices.ts',
      license: 'HA3D Beta Evaluation License 1.0',
      models: provenance,
    },
    null,
    2,
  )}\n`,
)
