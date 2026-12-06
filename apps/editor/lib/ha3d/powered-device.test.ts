import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { Entity } from 'playcanvas'
import { Box3, type Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { createAirflow } from './airflow'
import { HA3D_CATALOG_ITEMS } from './asset-library'
import { isDeviceEntityCompatible } from './device-assets'
import { createEntityBinding } from './entity-binding'
import { FLOOR_FAN_ASSET, FLOOR_FAN_INDICATOR, FLOOR_FAN_ROTOR } from './floor-fan-asset'
import {
  AIR_CONDITIONER_ASSET,
  AIR_CONDITIONER_INDICATOR,
  AIR_CONDITIONER_LOUVER,
  HEAT_RECOVERY_ASSET,
  HEAT_RECOVERY_INDICATOR,
  HEAT_RECOVERY_ROTOR,
} from './hvac-assets'
import { irrigationPowerBindings } from './irrigation'
import {
  IRRIGATION_PUMP_ASSET,
  IRRIGATION_PUMP_INDICATOR,
  IRRIGATION_PUMP_ROTOR,
} from './irrigation-pump-asset'
import { IRRIGATION_VALVE_ASSET, IRRIGATION_VALVE_INDICATOR } from './irrigation-valve-asset'
import { poweredDeviceStatus } from './powered-device'
import type { PreviewManifest } from './v2/artifact'
import { PreviewPoweredDevices } from './v2/powered-devices'

test.each([
  ['Irrigation valve', IRRIGATION_VALVE_ASSET, IRRIGATION_VALVE_INDICATOR],
  ['Irrigation pump', IRRIGATION_PUMP_ASSET, IRRIGATION_PUMP_INDICATOR],
  ['Floor fan', FLOOR_FAN_ASSET, FLOOR_FAN_INDICATOR],
  ['Wall air conditioner', AIR_CONDITIONER_ASSET, AIR_CONDITIONER_INDICATOR],
  ['Heat recovery ventilator', HEAT_RECOVERY_ASSET, HEAT_RECOVERY_INDICATOR],
] as const)('%s fits its mounting surface and has a status lens and paint slots', async (_, asset, indicatorName) => {
  expect(HA3D_CATALOG_ITEMS.filter(({ id }) => id === asset.id)).toEqual([asset])
  expect(asset.functionTags).toEqual(
    asset.category === 'outdoor' ? ['irrigation', 'outdoor'] : ['climate'],
  )
  const bytes = await readFile(new URL(`../../public${asset.src}`, import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  const bounds = new Box3().setFromObject(scene)
  expect(bounds.min.y).toBeCloseTo(0, 6)
  if (asset.attachTo === 'wall-side') expect(bounds.min.z).toBeCloseTo(0, 6)
  bounds
    .getSize(new Vector3())
    .toArray()
    .forEach((size, axis) => {
      expect(size).toBeCloseTo(asset.dimensions![axis]!, 6)
    })
  const indicator = scene.getObjectByName(indicatorName) as Mesh | undefined
  expect(indicator?.isMesh).toBe(true)
  if (asset === IRRIGATION_PUMP_ASSET) {
    const rotor = scene.getObjectByName(IRRIGATION_PUMP_ROTOR)
    expect(rotor?.children.filter((part) => (part as Mesh).isMesh)).toHaveLength(6)
  }
  if (asset === FLOOR_FAN_ASSET) {
    const rotor = scene.getObjectByName(FLOOR_FAN_ROTOR)
    expect(rotor?.children.filter((part) => (part as Mesh).isMesh)).toHaveLength(4)
  }
  if (asset === AIR_CONDITIONER_ASSET)
    expect(scene.getObjectByName(AIR_CONDITIONER_LOUVER)?.children).toHaveLength(1)
  if (asset === HEAT_RECOVERY_ASSET)
    expect(scene.getObjectByName(HEAT_RECOVERY_ROTOR)?.children).toHaveLength(6)
  const materials = new Set<string>()
  scene.traverse((object) => {
    const mesh = object as Mesh
    if (mesh.isMesh && !Array.isArray(mesh.material)) materials.add(mesh.material.name)
  })
  expect(materials.has('slot_body')).toBe(true)
  expect(materials.has('slot_panel')).toBe(true)
})

test('one switch can drive a pump, valve and sprinklers without duplicating the entity', () => {
  const linked = ['item_pump', 'item_valve', 'item_sprinkler_a', 'item_sprinkler_b']
  const entityId = 'switch.zone'
  const byNode = irrigationPowerBindings(
    linked.map((nodeId) => createEntityBinding({ nodeId, entityId })),
  )
  expect([...byNode]).toEqual(linked.map((nodeId) => [nodeId, [entityId]]))
  for (const asset of [IRRIGATION_VALVE_ASSET, IRRIGATION_PUMP_ASSET]) {
    for (const domain of ['switch', 'input_boolean', 'light', 'binary_sensor']) {
      expect(
        isDeviceEntityCompatible(asset.id, {
          entityId: `${domain}.zone`,
          state: 'unavailable',
          attributes: {},
        }),
      ).toBe(domain === 'switch' || domain === 'input_boolean')
    }
  }
})

test('the dashboard rotor only advances while the pump is visible and HA confirms power', () => {
  const root = new Entity('root')
  const pump = new Entity('item_pump')
  const rotor = new Entity(IRRIGATION_PUMP_ROTOR)
  root.addChild(pump)
  pump.addChild(rotor)
  pump.addChild(new Entity(IRRIGATION_PUMP_INDICATOR))
  const manifest = {
    objects: [{ id: pump.name, authoredVisible: true, poweredDevice: 'pump' }],
  } as PreviewManifest
  const binding = createEntityBinding({ nodeId: pump.name, entityId: 'switch.pump' })
  const devices = new PreviewPoweredDevices(root, manifest, [binding])
  const visible = new Set([pump.name])
  const angle = () => rotor.getLocalEulerAngles().x
  const setPower = (state: string) =>
    devices.states({ [binding.entityId]: { entity_id: binding.entityId, state, attributes: {} } })
  try {
    devices.tick(0.1, visible)
    expect(angle()).toBe(0)
    setPower('on')
    devices.tick(0.1, visible)
    const runningAngle = angle()
    expect(runningAngle).toBeCloseTo(43.2)
    devices.tick(0.1, new Set())
    expect(angle()).toBe(runningAngle)
    setPower('unavailable')
    devices.tick(0.1, visible)
    expect(angle()).toBe(runningAngle)
    setPower('off')
    devices.tick(0.1, visible)
    expect(angle()).toBe(runningAngle)
  } finally {
    devices.dispose()
    root.destroy()
  }
})

test.each([
  ['valve', 'Open', 'Closed'],
  ['pump', 'Running', 'Stopped'],
] as const)('%s distinguishes confirmed power from missing or unavailable data', (kind, on, off) => {
  const status = (...states: (string | undefined)[]) =>
    poweredDeviceStatus(
      kind,
      states.map((state) => (state ? { state, attributes: {} } : undefined)),
    ).label
  expect(status('off')).toBe(off)
  expect(status('off', 'off')).toBe(off)
  expect(status('on')).toBe(on)
  expect(status('unavailable', 'on')).toBe(on)
  for (const states of [[], [undefined], ['unknown'], ['unavailable'], ['off', undefined]]) {
    expect(status(...states)).toBe('Unavailable')
  }
})

test('the floor fan uses current native speed and does not rotate on stale state', () => {
  for (const domain of ['fan', 'switch', 'light']) {
    expect(
      isDeviceEntityCompatible(FLOOR_FAN_ASSET.id, {
        entityId: `${domain}.terrace`,
        state: 'off',
        attributes: {},
      }),
    ).toBe(domain === 'fan')
  }
  const read = (state: string, percentage?: unknown) =>
    poweredDeviceStatus('fan', [{ state, attributes: { percentage } }])
  expect(read('on', 25).label).toBe('Running · 25%')
  expect(read('on', 75).radiansPerSecond).toBeCloseTo(read('on', 25).radiansPerSecond * 3)
  expect(read('on', 0).radiansPerSecond).toBe(0)
  expect(read('on', 0).airflow).toBeNull()
  expect(read('on', 75).airflow).toEqual({ strength: 0.75, tone: 'neutral' })
  expect(read('on', undefined).radiansPerSecond).toBeGreaterThan(0)
  expect(read('on', 200).label).toBe('Running')
  expect(read('off', 75)).toMatchObject({ label: 'Stopped', radiansPerSecond: 0 })
  expect(read('unknown', 75)).toMatchObject({ label: 'Unavailable', radiansPerSecond: 0 })
  expect(read('unavailable', 75)).toMatchObject({ label: 'Unavailable', radiansPerSecond: 0 })
})

test('HVAC models accept their own domain and use confirmed state rather than a request', () => {
  for (const domain of ['climate', 'fan', 'switch']) {
    const entity = { entityId: `${domain}.hvac`, state: 'off', attributes: {} }
    expect(isDeviceEntityCompatible(AIR_CONDITIONER_ASSET.id, entity)).toBe(domain === 'climate')
    expect(isDeviceEntityCompatible(HEAT_RECOVERY_ASSET.id, entity)).toBe(domain === 'fan')
  }
  const ac = (state: string, hvac_action?: string) =>
    poweredDeviceStatus('airConditioner', [{ state, attributes: { hvac_action } }])
  expect(ac('cool')).toMatchObject({ label: 'Mode · Cool', louverRadians: 0 })
  expect(ac('cool', 'idle')).toMatchObject({ label: 'Idle', louverRadians: 0 })
  expect(ac('cool', 'cooling')).toMatchObject({ label: 'Cooling', state: 'cooling' })
  expect(ac('cool', 'cooling').louverRadians).toBeCloseTo(-Math.PI / 4)
  expect(ac('heat', 'heating')).toMatchObject({ label: 'Heating', state: 'heating' })
  expect(ac('heat', 'defrosting')).toMatchObject({ label: 'Defrosting', louverRadians: 0 })
  expect(ac('off', 'cooling')).toMatchObject({ label: 'Off', louverRadians: 0 })
  expect(ac('unavailable', 'cooling')).toMatchObject({ label: 'Unavailable', louverRadians: 0 })
  expect(ac('unknown', 'cooling')).toMatchObject({ label: 'Unknown', airflow: null })
  expect(ac('cool', 'cooling').airflow?.tone).toBe('cool')
  expect(ac('heat', 'heating').airflow?.tone).toBe('warm')
  for (const [state, action] of [
    ['cool', 'idle'],
    ['unavailable', 'cooling'],
    ['heat', 'defrosting'],
    ['off', 'heating'],
  ])
    expect(ac(state!, action).airflow).toBeNull()
  expect(
    poweredDeviceStatus('ventilation', [{ state: 'on', attributes: { percentage: 60 } }]),
  ).toMatchObject({
    label: 'Ventilating · 60%',
    louverRadians: 0,
    airflow: { strength: 0.6, tone: 'neutral' },
  })
})

test.each([
  'airConditioner',
  'fan',
  'ventilation',
] as const)('%s updates a bounded airflow mesh only while active and visible', (kind) => {
  const effect = createAirflow(kind)
  expect(effect.advance(0.1, 1, true)).toBe(true)
  const initial = effect.positions.slice()
  expect(effect.advance(0.1, 1, false)).toBe(false)
  expect(effect.visible).toBe(false)
  expect(effect.positions).toEqual(initial)
  expect(effect.advance(0.1, 1, true)).toBe(true)
  expect(effect.visible).toBe(true)
  expect(effect.positions).not.toEqual(initial)
  expect(effect.positions.every(Number.isFinite)).toBe(true)
  expect(Math.max(...effect.indices)).toBeLessThan(effect.positions.length / 3)
  expect(effect.advance(0.1, 0, true)).toBe(false)
  expect(effect.visible).toBe(false)
  effect.advance(0.1, 1, true)
  expect(effect.positions).toEqual(initial)
})

test('warm and cool air conditioner ribbons take distinct paths from the same outlet', () => {
  const warm = createAirflow('airConditioner')
  const cool = createAirflow('airConditioner')
  warm.advance(0.1, 1, true, 'warm')
  cool.advance(0.1, 1, true, 'cool')
  const averageHeight = (points: Float32Array) =>
    points.reduce((total, point, index) => total + (index % 3 === 1 ? point : 0), 0)
  expect(averageHeight(warm.positions)).toBeGreaterThan(averageHeight(cool.positions))
})

test('the dashboard interpolates the AC louver and pauses a hidden HRV rotor', () => {
  const root = new Entity('root')
  const ac = new Entity('ac')
  const hrv = new Entity('hrv')
  const flap = new Entity(AIR_CONDITIONER_LOUVER)
  const rotor = new Entity(HEAT_RECOVERY_ROTOR)
  root.addChild(ac)
  root.addChild(hrv)
  ac.addChild(flap)
  ac.addChild(new Entity(AIR_CONDITIONER_INDICATOR))
  hrv.addChild(rotor)
  hrv.addChild(new Entity(HEAT_RECOVERY_INDICATOR))
  const manifest = {
    objects: [
      { id: ac.name, authoredVisible: true, poweredDevice: 'airConditioner' },
      { id: hrv.name, authoredVisible: true, poweredDevice: 'ventilation' },
    ],
  } as PreviewManifest
  const devices = new PreviewPoweredDevices(root, manifest, [
    createEntityBinding({ nodeId: ac.name, entityId: 'climate.room' }),
    createEntityBinding({ nodeId: hrv.name, entityId: 'fan.hrv' }),
  ])
  const visible = new Set([ac.name, hrv.name])
  try {
    devices.states({
      'climate.room': {
        entity_id: 'climate.room',
        state: 'cool',
        attributes: { hvac_action: 'cooling' },
      },
      'fan.hrv': { entity_id: 'fan.hrv', state: 'on', attributes: { percentage: 50 } },
    })
    devices.tick(0.1, new Set([ac.name]))
    expect(flap.getLocalEulerAngles().x).toBeLessThan(0)
    expect(flap.getLocalEulerAngles().x).toBeGreaterThan(-45)
    expect(rotor.getLocalEulerAngles().x).toBe(0)
    devices.tick(0.1, visible)
    devices.tick(0.1, visible)
    expect(flap.getLocalEulerAngles().x).toBeCloseTo(-45)
    expect(rotor.getLocalEulerAngles().x).toBeCloseTo(180)
    devices.states({})
    for (let frame = 0; frame < 3; frame++) devices.tick(0.1, visible)
    expect(flap.getLocalEulerAngles().x).toBeCloseTo(0)
    expect(rotor.getLocalEulerAngles().x).toBeCloseTo(180)
  } finally {
    devices.dispose()
    root.destroy()
  }
})
