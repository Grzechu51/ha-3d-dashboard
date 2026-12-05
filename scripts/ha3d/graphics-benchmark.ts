import '../../apps/editor/ha-panel/ha3d-panel'
import {
  BlockNode,
  BuildingNode,
  CeilingNode,
  createBoxBlockTopology,
  LevelNode,
  SiteNode,
  SlabNode,
  sceneRegistry,
  useScene,
  WallNode,
  WindowNode,
} from '@pascal-app/core'
import {
  GRAPHICS_PROFILES,
  GRAPHICS_QUALITY_IDS,
  registerViewerPresentation,
  useGraphicsQuality,
  useItemLightPool,
  useViewer,
} from '@pascal-app/viewer'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { BoxGeometry, Mesh, MeshStandardMaterial, Vector2, Vector3 } from 'three'
import { createEntityBinding } from '../../apps/editor/lib/ha3d/entity-binding'
import { setGraphicsPreference } from '../../apps/editor/lib/ha3d/graphics-preferences'

const scenario = new URLSearchParams(location.search).get('scenario') ?? 'A'
const polish = new URLSearchParams(location.search).has('polish')
const params = new URLSearchParams(location.search)
const solar = params.has('solar')
const mixedLights = params.has('r1ha')
const cameraStability = params.has('r1ha2')
const renderingDefects = params.has('r1') || mixedLights || cameraStability
if (polish)
  setGraphicsPreference(GRAPHICS_QUALITY_IDS.find((id) => id === params.get('quality')) ?? 'ultra')
if (new URLSearchParams(location.search).get('backend') === 'webgl') {
  Object.defineProperty(navigator, 'gpu', { value: undefined })
}
const large = scenario !== 'A'
const level = LevelNode.parse({
  id: 'level_bench',
  parentId: 'building_bench',
  level: 0,
  children: [],
})
const building = BuildingNode.parse({
  id: 'building_bench',
  parentId: 'site_bench',
  children: [level.id],
})
const site = SiteNode.parse({
  id: 'site_bench',
  polygon: {
    type: 'polygon',
    points: [
      [-25, -25],
      [25, -25],
      [25, 25],
      [-25, 25],
    ],
  },
  children: [building.id],
})
const nodes = [site, building, level]
const bindings: ReturnType<typeof createEntityBinding>[] = []
const states: Record<string, any> = {
  'sun.sun': {
    entity_id: 'sun.sun',
    state: scenario === 'D' || polish ? 'below_horizon' : 'above_horizon',
    attributes: { elevation: scenario === 'D' || polish ? -15 : 40, azimuth: 120 },
  },
}
if (solar) {
  states['sun.sun'].state = 'above_horizon'
  states['sun.sun'].attributes = {
    elevation: Number(params.get('elevation') ?? 30),
    azimuth: Number(params.get('azimuth') ?? 90),
  }
}
const add = (node: any) => {
  nodes.push(node)
  level.children.push(node.id)
}
const rows = cameraStability ? 2 : large ? 3 : 1
const columns = cameraStability ? 2 : mixedLights ? 1 : large ? 4 : 2
for (let z = 0; z < rows; z++)
  for (let x = 0; x < columns; x++) {
    const ox = x * 4,
      oz = z * 4
    const key = `${x}_${z}`
    add(
      SlabNode.parse({
        id: `slab_${key}`,
        parentId: level.id,
        polygon: [
          [ox, oz],
          [ox + 4, oz],
          [ox + 4, oz + 4],
          [ox, oz + 4],
        ],
      }),
    )
    for (const [i, start, end] of [
      [0, [ox, oz], [ox + 4, oz]],
      [1, [ox, oz], [ox, oz + 4]],
    ] as const)
      add(WallNode.parse({ id: `wall_${key}_${i}`, parentId: level.id, start, end, height: 2.7 }))
    for (let i = 0; i < 3; i++)
      add(
        BlockNode.parse({
          id: `block_furniture_${key}_${i}`,
          parentId: level.id,
          position: [ox + 0.7 + i, 0.45, oz + 2.7],
          topology: createBoxBlockTopology(0.8, 0.9, 0.8),
        }),
      )
    for (let i = 0; i < (mixedLights ? Number(params.get('cctCopies') ?? 1) + 1 : 2); i++) {
      const id = `block_lamp_${key}_${i}`,
        entityId = mixedLights ? `light.mixed_${i === 1 ? 'rgb' : 'cct'}` : `light.lamp_${key}_${i}`
      add(
        BlockNode.parse({
          id,
          parentId: level.id,
          position: [
            mixedLights
              ? i === 1
                ? 1
                : 3 + i * 0.05
              : params.has('edgeLamp') && x === 0 && i === 0
                ? 3.9
                : ox + 1 + i * 2,
            renderingDefects ? 2.5 : 1.8,
            oz + 1.6,
          ],
          topology: createBoxBlockTopology(0.25, 0.25, 0.25),
        }),
      )
      bindings.push(createEntityBinding({ nodeId: id, entityId }))
      states[entityId] = {
        entity_id: entityId,
        state: i === 0 || scenario === 'D' ? 'on' : 'off',
        attributes: {
          friendly_name: entityId,
          brightness: 180 + i * 75,
          rgb_color: i === 0 ? [255, 185, 110] : [80, 140, 255],
        },
      }
      if (polish) {
        states[entityId].state = x === 0 && i === 0 && params.get('state') !== 'off' ? 'on' : 'off'
        states[entityId].attributes = {
          friendly_name: entityId,
          brightness: Math.round(Number(params.get('brightness') ?? 100) * 2.55),
          ...(params.has('cct')
            ? { color_temp_kelvin: Number(params.get('cct')) }
            : { rgb_color: params.has('rgb') ? [80, 140, 255] : [255, 185, 110] }),
        }
      }
    }
  }
add(
  WallNode.parse({
    id: 'wall_outer_x',
    parentId: level.id,
    start: [columns * 4, 0],
    end: [columns * 4, rows * 4],
    height: 2.7,
  }),
)
add(
  WallNode.parse({
    id: 'wall_outer_z',
    parentId: level.id,
    start: [0, rows * 4],
    end: [columns * 4, rows * 4],
    height: 2.7,
  }),
)
if (solar) {
  for (let x = 0; x < 2; x++)
    add(
      CeilingNode.parse({
        id: `ceiling_solar_${x}`,
        parentId: level.id,
        height: 2.7,
        visible: !params.has('hiddenCover'),
        polygon: [
          [x * 4, 0],
          [x * 4 + 4, 0],
          [x * 4 + 4, 4],
          [x * 4, 4],
        ],
      }),
    )
  if (params.get('opening') !== 'none') {
    const host = nodes.find((node) => node.id === 'wall_outer_x')!
    const opening = WindowNode.parse({
      id: 'window_solar',
      parentId: host.id,
      wallId: host.id,
      position: [2, 1.5, 0],
      width: 1.5,
      height: 1.2,
      openingKind: params.get('opening') === 'hole' ? 'opening' : 'window',
      columnRatios: [0.5, 0.5],
    })
    nodes.push(opening)
    host.children.push(opening.id)
  }
  for (const entity of Object.values(states))
    if (entity.entity_id.startsWith('light.')) entity.state = 'off'
  add(
    BlockNode.parse({
      id: 'block_solar_tree',
      parentId: level.id,
      position: [10, 1.5, -3],
      topology: createBoxBlockTopology(1, 3, 1),
    }),
  )
}
if (params.has('longWall')) {
  nodes.splice(3)
  level.children = []
  bindings.length = 0
  for (const id of Object.keys(states)) if (id.startsWith('light.')) delete states[id]
  add(
    WallNode.parse({
      id: 'wall_long',
      parentId: level.id,
      start: [0, 0],
      end: [12, 0],
      height: 2.7,
      ...(params.has('thickness') ? { thickness: Number(params.get('thickness')) } : {}),
      ...(params.has('plainWall')
        ? { slots: { interior: 'library:preset-white', exterior: 'library:preset-white' } }
        : {}),
    }),
  )
  add(
    SlabNode.parse({
      id: 'slab_long',
      parentId: level.id,
      polygon: [
        [0, -2],
        [12, -2],
        [12, 4],
        [0, 4],
      ],
    }),
  )
  if (params.has('hiddenCover'))
    add(
      CeilingNode.parse({
        id: 'ceiling_long',
        parentId: level.id,
        height: 2.7,
        visible: false,
        polygon: [
          [0, -2],
          [12, -2],
          [12, 4],
          [0, 4],
        ],
      }),
    )
}
if (scenario === 'C') {
  for (let i = 0; i < 32; i++) {
    const x = (i % 8) * 5 - 10,
      z = Math.floor(i / 8) * 7 - 10
    add(
      BlockNode.parse({
        id: `block_tree_trunk_${i}`,
        parentId: level.id,
        position: [x, 1.5, z],
        topology: createBoxBlockTopology(0.3, 3, 0.3),
      }),
    )
    add(
      BlockNode.parse({
        id: `block_tree_crown_${i}`,
        parentId: level.id,
        position: [x, 3, z],
        topology: createBoxBlockTopology(2.2, 2.5, 2.2),
      }),
    )
  }
  for (let i = 0; i < 40; i++)
    add(
      BlockNode.parse({
        id: `block_fence_${i}`,
        parentId: level.id,
        position: [i - 10, 0.6, -14],
        topology: createBoxBlockTopology(0.15, 1.2, 0.2),
      }),
    )
}
const graph = { nodes: Object.fromEntries(nodes.map((n) => [n.id, n])), rootNodeIds: [site.id] }
if (cameraStability)
  for (const entity of Object.values(states))
    if (entity.entity_id.startsWith('light.')) entity.state = 'on'
let saves = 0
let doc: any = {
  schema_version: 1,
  id: 'benchmark',
  name: `G1-B benchmark ${scenario}`,
  revision: 1,
  created_at: '2026-10-09',
  updated_at: '2026-10-09',
  scene: graph,
  ha_config: {
    version: 1,
    bindings,
    dashboardMenu: {
      mode: 'lovelace',
      lovelaceCard: {
        type:
          new URLSearchParams(location.search).get('cards') === 'custom'
            ? 'custom:benchmark-card'
            : 'entities',
        entities: Object.keys(states)
          .filter((id) => id.startsWith('light.'))
          .slice(0, 4),
      },
    },
  },
}
const panel: any = document.createElement('ha3d-dashboard-panel')
const hass: any = {
  user: { is_admin: true },
  states,
  callWS: async (message: any) => {
    if (message.type === 'ha_3d_dashboard/project/list') return { projects: [doc] }
    if (message.type === 'ha_3d_dashboard/project/get') return doc
    if (message.type === 'ha_3d_dashboard/project/save') {
      saves++
      doc = { ...doc, revision: doc.revision + 1 }
      return doc
    }
    return []
  },
  callService: async (_domain: string, service: string, _data: any, target: any) => {
    const entity = states[target?.entity_id]
    if (entity) {
      entity.state = service === 'turn_off' ? 'off' : 'on'
      panel.hass = { ...hass }
    }
  },
}
class FixtureCard extends HTMLElement {
  setConfig() {}
  set hass(value: any) {
    this.replaceChildren()
    for (const id of Object.keys(states)
      .filter((id) => id.startsWith('light.'))
      .slice(0, 4)) {
      const button = document.createElement('button')
      button.textContent = `${id} ${value.states[id].state}`
      button.style.cssText =
        'display:block;width:100%;padding:12px;background:#30343c;color:white;border:1px solid #666'
      button.onclick = () =>
        void value.callService(
          'light',
          value.states[id].state === 'on' ? 'turn_off' : 'turn_on',
          {},
          { entity_id: id },
        )
      this.append(button)
    }
  }
}
customElements.define('hui-card', FixtureCard)
customElements.define('benchmark-card', class extends FixtureCard {})
;(window as any).loadCardHelpers = async () => ({ createCardElement: () => new FixtureCard() })
panel.panel = { config: { version: 'G1-B test fixture' } }
panel.hass = hass
document.body.append(panel)

const controls = document.createElement('div')
controls.style.cssText =
  'position:fixed;bottom:4px;right:4px;z-index:9999;display:flex;flex-wrap:wrap;justify-content:flex-end;max-width:calc(100vw - 8px);gap:4px'
const output = document.createElement('pre')
output.id = 'graphics-benchmark'
output.style.cssText =
  'position:fixed;bottom:110px;left:4px;max-width:50%;max-height:140px;overflow:auto;background:#111d;color:#fff;font-size:10px;z-index:9999;white-space:pre-wrap'
document.body.append(controls, output)
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
let latest: any = null
let samples: any[] | null = null
const liveTextures = new Map<string, string>()
const receipt: any = {
  scenario,
  synthetic: true,
  rows,
  columns,
  nodeCount: nodes.length,
  measurements: [],
  switches: [],
}
const renderReceipt = () => {
  output.textContent = JSON.stringify(receipt)
}
const record = async (profile: string, warmup = 2500, duration = 5000) => {
  await pause(warmup)
  samples = []
  await pause(duration)
  const collected = samples
  samples = null
  const valid = collected.filter((s) => s.deltaMs > 0)
  const frameMs = valid.reduce((sum, s) => sum + s.deltaMs, 0) / Math.max(1, valid.length)
  return {
    profile,
    frames: valid.length,
    meanFps: 1000 / frameMs,
    frameMs,
    drawCalls: valid.reduce((sum, s) => sum + s.drawCalls, 0) / Math.max(1, valid.length),
    ...latest,
  }
}
let benchmarkRunning = false
const button = (label: string, action: () => void | Promise<void>) => {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = async () => {
    if (benchmarkRunning) return
    benchmarkRunning = true
    for (const control of controls.querySelectorAll('button')) control.disabled = true
    try {
      await action()
    } finally {
      benchmarkRunning = false
      for (const control of controls.querySelectorAll('button')) control.disabled = false
    }
  }
  controls.append(b)
}
button('Benchmark profiles', () =>
  (async () => {
    receipt.measurements = []
    for (const profile of GRAPHICS_QUALITY_IDS) {
      setGraphicsPreference(profile)
      receipt.measurements.push(await record(profile))
      renderReceipt()
    }
    receipt.done = true
    renderReceipt()
  })(),
)
button('Benchmark switching', () =>
  (async () => {
    setGraphicsPreference('medium')
    receipt.switches.push(await record('medium-before'))
    for (let i = 0; i < 24; i++) {
      setGraphicsPreference(GRAPHICS_QUALITY_IDS[i % 4]!)
      await pause(1000)
    }
    setGraphicsPreference('medium')
    receipt.switches.push(await record('medium-after'))
    receipt.switchingDone = true
    renderReceipt()
  })(),
)
button('Fixture orthographic', () => useViewer.getState().setCameraMode('orthographic'))
button('Fixture perspective', () => useViewer.getState().setCameraMode('perspective'))
button('Snapshot metrics', async () => {
  receipt.measurements.push(await record(latest?.activeProfile ?? 'current', 1000, 2000))
  renderReceipt()
})

let transition: any = null
let readFloorPixel: (() => number[] | null) | null = null
let longWallView = 'default'
let stabilityView = 'west'
let runCameraMatrix: (() => Promise<void>) | undefined
if (cameraStability) {
  runCameraMatrix = async () => {
    receipt.cameraSamples = []
    for (const profile of GRAPHICS_QUALITY_IDS) {
      if (
        params.has('cameraProfiles') &&
        !params.get('cameraProfiles')!.split(',').includes(profile)
      )
        continue
      setGraphicsPreference(profile)
      for (const mode of ['perspective', 'orthographic'] as const) {
        useViewer.getState().setCameraMode(mode)
        for (const view of ['west', 'inside', 'east', 'far', 'top', 'west']) {
          stabilityView = view
          transition = {
            profile,
            action: `${mode}:${view}`,
            received: performance.now(),
            frames: [],
          }
          await pause(400)
          const deadline = performance.now() + 15000
          while (
            transition.frames.filter((frame: any) => frame.activeProfile === profile).length < 3 &&
            performance.now() < deadline
          )
            await pause(100)
          receipt.cameraSamples.push({
            profile,
            mode,
            view,
            diagnostics: (window as any).ha3dRenderingDebug?.(),
            pixel: receipt.live?.surfacePixel,
            metrics: latest,
            frames: transition.frames,
            settled:
              transition.frames.filter((frame: any) => frame.activeProfile === profile).length >= 3,
          })
          transition = null
          renderReceipt()
        }
      }
    }
    useViewer.getState().setCameraMode('perspective')
    receipt.cameraDone = true
    renderReceipt()
  }
  button('R1-HA2 camera matrix', runCameraMatrix)
}
if (renderingDefects) {
  button('R1-HA diagnostics', () => {
    receipt.diagnostics = (window as any).ha3dRenderingDebug?.('wall_long') ?? null
    renderReceipt()
  })
  if (params.has('longWall'))
    for (const view of ['near', 'far', 'reverse', 'default'])
      button(`R1-HA wall ${view}`, () => {
        longWallView = view
      })
  const publishState = (id: string, state: string, attributes = states[id].attributes) => {
    states[id] = { ...states[id], state, attributes: { ...attributes } }
    panel.hass = { ...hass, states: { ...states } }
  }
  if (mixedLights) {
    const cct = 'light.mixed_cct'
    const rgb = 'light.mixed_rgb'
    const cctAttributes = {
      color_mode: 'color_temp',
      brightness: 34,
      color_temp_kelvin: 2000,
      rgb_color: [255, 137, 14],
    }
    const rgbAttributes = {
      color_mode: params.has('rgbw') ? 'rgbw' : 'rgb',
      brightness: 255,
      rgb_color: [188, 204, 232],
      ...(params.has('rgbw') ? { rgbw_color: [90, 106, 134, 98] } : {}),
    }
    publishState(cct, 'off', cctAttributes)
    publishState(rgb, 'off', rgbAttributes)
    button('R1-HA mixed matrix', async () => {
      receipt.transitions = []
      for (const profile of GRAPHICS_QUALITY_IDS) {
        setGraphicsPreference(profile)
        await pause(1000)
        for (const [action, cctOn, rgbOn] of [
          ['reset', false, false],
          ['A:cct', true, false],
          ['A:both', true, true],
          ['reset', false, false],
          ['B:rgb', false, true],
          ['B:both', true, true],
          ['C:cctOff', false, true],
          ['both', true, true],
          ['D:rgbOff', true, false],
          ['both', true, true],
          ['E:rgbColor', true, true],
          ['F:cctColor', true, true],
          ['G:off', false, false],
          ['G:on', true, true],
          ['G:off', false, false],
          ['G:on', true, true],
          ['G:off', false, false],
        ] as const) {
          transition = { profile, action, received: performance.now(), frames: [] }
          publishState(
            cct,
            cctOn ? 'on' : 'off',
            action === 'F:cctColor'
              ? {
                  color_mode: 'color_temp',
                  brightness: 128,
                  color_temp_kelvin: 5000,
                  rgb_color: [255, 228, 206],
                }
              : cctAttributes,
          )
          publishState(
            rgb,
            rgbOn ? 'on' : 'off',
            action === 'E:rgbColor' || action === 'F:cctColor'
              ? { ...rgbAttributes, rgb_color: [30, 70, 255] }
              : rgbAttributes,
          )
          await pause(action.startsWith('G:') ? 180 : 450)
          receipt.transitions.push(transition)
          transition = null
        }
      }
      receipt.transitionDone = true
      renderReceipt()
    })
    button('R1-HA both ON', () => {
      publishState(cct, 'on', cctAttributes)
      publishState(rgb, 'on', rgbAttributes)
    })
    button('R1-HA CCT OFF', () => publishState(cct, 'off'))
  }
  button('R1 transition matrix', async () => {
    receipt.transitions = []
    for (const profile of GRAPHICS_QUALITY_IDS) {
      setGraphicsPreference(profile)
      await pause(1000)
      const ids = Object.keys(states).filter((id) => id.startsWith('light.'))
      for (const many of [false, true]) {
        for (const id of ids) publishState(id, 'off')
        await pause(600)
        for (const action of ['on', 'rgb', 'cct', 'brightness', 'off', 'on', 'off']) {
          const id = ids[0]!
          const attributes =
            action === 'rgb'
              ? { brightness: 255, rgb_color: [80, 140, 255] }
              : action === 'cct'
                ? { brightness: 255, color_temp_kelvin: 2700 }
                : action === 'brightness'
                  ? { brightness: 64, color_temp_kelvin: 6500 }
                  : states[id].attributes
          const offPixel = readFloorPixel?.() ?? null
          transition = { profile, many, action, offPixel, received: performance.now(), frames: [] }
          for (const key of many ? ids : [id])
            publishState(key, action === 'off' ? 'off' : 'on', attributes)
          await pause(action === 'on' && receipt.transitions.length > 0 ? 180 : 1100)
          receipt.transitions.push(transition)
          transition = null
        }
      }
    }
    receipt.transitionDone = true
    renderReceipt()
  })
  button('R1 all ON', () => {
    for (const id of Object.keys(states).filter((id) => id.startsWith('light.')))
      publishState(id, 'on')
  })
  button('R1 all OFF', () => {
    for (const id of Object.keys(states).filter((id) => id.startsWith('light.')))
      publishState(id, 'off')
  })
  for (const mode of ['up', 'cutaway', 'down'] as const)
    button(`R1 walls ${mode}`, () => useViewer.getState().setWallMode(mode))
}

function Probe() {
  const renderer = useThree((s) => s.gl) as any
  const quality = useGraphicsQuality()
  const previousFrame = useRef(performance.now())
  const parts = useRef<Mesh[]>([])
  const pixelCanvas = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    if (cameraStability && params.has('cameraRun')) void pause(1000).then(() => runCameraMatrix?.())
  }, [])
  useEffect(
    () => () => {
      for (const part of parts.current) {
        part.removeFromParent()
        part.geometry.dispose()
        ;(part.material as MeshStandardMaterial).dispose()
      }
    },
    [],
  )
  useFrame(({ camera }) => {
    if (!polish) return
    if (params.has('multipart') && parts.current.length === 0) {
      const root = sceneRegistry.nodes.get('block_lamp_0_0_0')
      if (root) {
        for (const x of [-0.35, 0, 0.35]) {
          const part = new Mesh(
            new BoxGeometry(0.15, 0.4, 0.15),
            new MeshStandardMaterial({ color: '#dddddd', roughness: 0.4 }),
          )
          part.position.set(x, 0.2, 0)
          root.add(part)
          parts.current.push(part)
        }
        useViewer.getState().bumpGeometryRevision()
      }
    }
    if (cameraStability) {
      if (stabilityView === 'inside') camera.position.set(columns * 2, 4, rows * 2)
      else if (stabilityView === 'east') camera.position.set(columns * 4 + 4, 4, 2)
      else if (stabilityView === 'far') camera.position.set(columns * 4 + 16, 14, 24)
      else if (stabilityView === 'top') camera.position.set(columns * 2, 30, rows * 2 + 0.01)
      else camera.position.set(-4, 4, 2)
      camera.lookAt(
        ['inside', 'east', 'far'].includes(stabilityView) ? columns * 4 - 2 : 2,
        1.5,
        rows * 2,
      )
    } else if (params.has('longWall')) {
      if (longWallView === 'near') camera.position.set(6, 3, 5)
      else if (longWallView === 'far') camera.position.set(17, 7, 10)
      else if (longWallView === 'reverse') camera.position.set(-2, 4, 8)
      else camera.position.set(14, 5, 8)
      camera.lookAt(6, 2, 0)
    } else if (params.get('view') === 'blocked') {
      camera.position.set(7, 2.5, 1.6)
      camera.lookAt(3.9, 2.65, 1.6)
    } else if (params.get('view') === 'top') {
      camera.position.set(4, 14, 2.0001)
      camera.lookAt(4, 0, 2)
    } else if (params.get('view') === 'near') {
      camera.position.set(5, 4, 7)
      camera.lookAt(2, 1.5, 2)
    } else if (params.get('view') === 'far') {
      camera.position.set(24, 15, 30)
      camera.lookAt(4, 1, 2)
    } else {
      camera.position.set(11, 8, 12)
      camera.lookAt(4, 1, 2)
    }
    camera.updateMatrixWorld()
  }, -0.5)
  useEffect(() => {
    const previous = renderer.info.autoReset
    renderer.info.autoReset = false
    const createTexture = renderer.info.createTexture.bind(renderer.info)
    const destroyTexture = renderer.info.destroyTexture.bind(renderer.info)
    renderer.info.createTexture = (texture: any) => {
      liveTextures.set(texture.uuid, texture.name || texture.constructor.name)
      createTexture(texture)
    }
    renderer.info.destroyTexture = (texture: any) => {
      liveTextures.delete(texture.uuid)
      destroyTexture(texture)
    }
    receipt.backend = renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2'
    const adapter = renderer.backend?.device?.adapterInfo
    receipt.adapter = adapter
      ? {
          vendor: adapter.vendor,
          architecture: adapter.architecture,
          device: adapter.device,
          description: adapter.description,
        }
      : null
    receipt.userAgent = navigator.userAgent
    return () => {
      renderer.info.autoReset = previous
      renderer.info.createTexture = createTexture
      renderer.info.destroyTexture = destroyTexture
    }
  }, [renderer])
  useFrame(() => renderer.info.reset(), -100)
  useFrame(({ scene }) => {
    if (params.has('noPoint') || params.has('noDirectional'))
      scene.traverse((obj: any) => {
        if (
          (params.has('noPoint') && obj.isPointLight) ||
          (params.has('noDirectional') && obj.isDirectionalLight)
        )
          obj.intensity = 0
      })
  }, 0.99)
  useFrame(({ camera, scene, gl }) => {
    const now = performance.now()
    const deltaMs = now - previousFrame.current
    previousFrame.current = now
    let active = 0,
      shadowMaps = 0,
      visibleGlows = 0
    const directional: unknown[] = []
    scene.traverse((obj: any) => {
      if (obj.isPointLight && obj.intensity > 0) active++
      if (obj.isSprite && obj.visible) visibleGlows++
      if (obj.isLight && obj.shadow?.map) shadowMaps++
      if (obj.isDirectionalLight)
        directional.push({
          intensity: obj.intensity,
          shadowIntensity: obj.shadow.intensity,
          direction: obj.position.clone().sub(obj.target.position).normalize().toArray(),
          shadowLayers: obj.shadow.camera.layers.mask,
        })
    })
    if (renderingDefects) {
      if (params.has('pixels')) {
        pixelCanvas.current ??= document.createElement('canvas')
        pixelCanvas.current.width = pixelCanvas.current.height = 1
        readFloorPixel = () => {
          const point = (
            cameraStability ? new Vector3(1, 2.2, 4.11) : new Vector3(1, 2.2, 0.11)
          ).project(camera)
          const canvas = renderer.domElement as HTMLCanvasElement
          const context = pixelCanvas.current!.getContext('2d', { willReadFrequently: true })
          if (!context || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return null
          context.drawImage(
            canvas,
            Math.floor(((point.x + 1) * canvas.width) / 2),
            Math.floor(((1 - point.y) * canvas.height) / 2),
            1,
            1,
            0,
            0,
            1,
            1,
          )
          return Array.from(context.getImageData(0, 0, 1, 1).data)
        }
      }
      const lights: any[] = []
      scene.traverse((obj: any) => {
        if (obj.isPointLight)
          lights.push({
            position: obj.position.toArray(),
            intensity: obj.intensity,
            color: obj.color.getHexString(),
            shadowLayers: obj.shadow.camera.layers.mask,
            castShadow: obj.castShadow,
            shadowMap: Boolean(obj.shadow.map),
          })
      })
      receipt.live = {
        time: now,
        surfacePixel: readFloorPixel?.() ?? null,
        visibleGlows,
        lights,
        registrations: [...useItemLightPool.getState().registrations.values()].map((reg) => ({
          key: reg.key,
          eligible: reg.isEligible(),
          intensity: reg.getIntensity(),
          color: reg.color,
        })),
        walls: [...(sceneRegistry.byType.wall ?? [])].map((id) => {
          const mesh = sceneRegistry.nodes.get(id) as Mesh
          return {
            id,
            layers: mesh?.layers.mask,
            castShadow: mesh?.castShadow,
            hidden: mesh?.userData.wallHidden,
            materials: (Array.isArray(mesh?.material) ? mesh.material : [mesh?.material]).map(
              (m: any) => ({
                type: m?.type,
                transparent: m?.transparent,
                opacity: m?.opacity,
                side: m?.side,
                shadowSide: m?.shadowSide,
                opacityNode: Boolean(m?.opacityNode),
              }),
            ),
          }
        }),
      }
      if (transition)
        transition.frames.push({
          ms: now - transition.received,
          activeProfile: GRAPHICS_QUALITY_IDS.find((id) => GRAPHICS_PROFILES[id] === quality),
          visibleGlows,
          lights,
          pixel: readFloorPixel?.() ?? null,
          renderPasses: renderer.info.render.frameCalls,
        })
    }
    const buffer = (gl as any).getDrawingBufferSize(new Vector2())
    latest = {
      deltaMs,
      activeProfile: GRAPHICS_QUALITY_IDS.find((id) => GRAPHICS_PROFILES[id] === quality),
      graphics: quality,
      exposure: renderer.toneMappingExposure,
      sceneTheme: useViewer.getState().sceneTheme,
      localLights: active,
      visibleGlows,
      directional,
      shadowMaps,
      resolution: [buffer.x, buffer.y],
      renderPasses: renderer.info.render.frameCalls,
      memoryEstimateBytes: renderer.info.memory.total,
      textures: renderer.info.memory.textures,
      textureNames: Array.from(liveTextures.values()).reduce(
        (counts: Record<string, number>, name) => {
          counts[name] = (counts[name] ?? 0) + 1
          return counts
        },
        {},
      ),
      configuredEffects: renderer.backend?.isWebGPUBackend
        ? [
            ...(quality?.aoSamples ? ['GTAO', 'denoise'] : []),
            ...(quality?.bloomStrength ? ['emissive bloom'] : []),
            'scene',
            'zones',
            'overlays',
            'outlines',
          ]
        : ['direct PBR'],
      camera: camera.matrixWorld.elements.slice(),
      selection: JSON.stringify(useViewer.getState().selection),
      saves,
      sceneNodes: Object.keys(useScene.getState().nodes).length,
      registeredNodes: sceneRegistry.nodes.size,
      ...(polish
        ? { recipe: Object.fromEntries(params), viewport: [innerWidth, innerHeight] }
        : {}),
    }
    if (samples) samples.push({ deltaMs, drawCalls: renderer.info.render.drawCalls })
  }, 11)
  return null
}
registerViewerPresentation({ id: 'benchmark:probe', component: async () => ({ default: Probe }) })
renderReceipt()
