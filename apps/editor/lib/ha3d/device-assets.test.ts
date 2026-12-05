import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { Box3, type Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HA3D_CATALOG_ITEMS } from './asset-library'
import {
  HA3D_DEVICE_ASSETS,
  isDeviceEntityCompatible,
  RAIN_SENSOR_ASSET_ID,
  SOIL_MOISTURE_ASSET_ID,
} from './device-assets'

test.each(
  HA3D_DEVICE_ASSETS,
)('$name fits its mounting surface and has paint slots', async (asset) => {
  expect(HA3D_CATALOG_ITEMS.filter(({ id }) => id === asset.id)).toHaveLength(1)
  const expectedMount = {
    'ha3d-leak-sensor': undefined,
    'ha3d-smoke-detector': 'ceiling',
    [SOIL_MOISTURE_ASSET_ID]: undefined,
    [RAIN_SENSOR_ASSET_ID]: undefined,
  } as const
  expect(asset.attachTo).toBe(
    Object.hasOwn(expectedMount, asset.id)
      ? expectedMount[asset.id as keyof typeof expectedMount]
      : 'wall-side',
  )
  const bytes = await readFile(new URL(`../../public${asset.src}`, import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  const box = new Box3().setFromObject(scene)
  if (asset.attachTo === 'wall-side') expect(box.min.z).toBeCloseTo(0, 6)
  else expect(box.getCenter(new Vector3()).z).toBeCloseTo(0, 6)
  expect(asset.attachTo === 'ceiling' ? box.max.y : box.min.y).toBeCloseTo(0, 6)
  const size = box.getSize(new Vector3())
  for (const [index, value] of asset.dimensions!.entries()) {
    expect(size.getComponent(index)).toBeCloseTo(value, 6)
  }
  const slots = new Set<string>()
  scene.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    expect(mesh.geometry.getAttribute('uv')).toBeDefined()
    if (mesh.material.name.startsWith('slot_')) slots.add(mesh.material.name)
  })
  expect([...slots].sort()).toEqual(['slot_body', 'slot_panel'])
})

test('the catalog narrows selectable entities by model, even when the state is unavailable', () => {
  const entity = (entityId: string, device_class?: string) => ({
    entityId,
    state: 'unavailable',
    attributes: { device_class },
  })
  expect(isDeviceEntityCompatible('ha3d-smart-outlet', entity('switch.outlet'))).toBe(true)
  expect(isDeviceEntityCompatible('ha3d-standard-outlet', entity('switch.outlet'))).toBe(false)
  expect(isDeviceEntityCompatible('ha3d-double-wall-switch', entity('light.strip'))).toBe(true)
  expect(isDeviceEntityCompatible('ha3d-smart-outlet', entity('light.strip'))).toBe(false)
  expect(isDeviceEntityCompatible('ha3d-wall-switch', entity('light.strip'))).toBe(true)
  for (const deviceClass of ['motion', 'occupancy', 'presence']) {
    expect(
      isDeviceEntityCompatible('ha3d-pir-sensor', entity('binary_sensor.pir', deviceClass)),
    ).toBe(true)
  }
  expect(isDeviceEntityCompatible('ha3d-pir-sensor', entity('binary_sensor.front', 'door'))).toBe(
    false,
  )
  expect(isDeviceEntityCompatible('ha3d-pir-sensor', entity('switch.outlet', 'motion'))).toBe(false)
  expect(isDeviceEntityCompatible('ha3d-wicket-gate', entity('binary_sensor.front', 'door'))).toBe(
    true,
  )
  expect(
    isDeviceEntityCompatible('ha3d-temperature-sensor', entity('sensor.room', 'temperature')),
  ).toBe(true)
  expect(
    isDeviceEntityCompatible('ha3d-temperature-sensor', entity('sensor.room', 'humidity')),
  ).toBe(false)
  expect(
    isDeviceEntityCompatible('ha3d-leak-sensor', entity('binary_sensor.floor', 'moisture')),
  ).toBe(true)
  expect(isDeviceEntityCompatible('ha3d-leak-sensor', entity('sensor.floor', 'moisture'))).toBe(
    false,
  )
  expect(
    isDeviceEntityCompatible('ha3d-contact-sensor', entity('binary_sensor.front', 'door')),
  ).toBe(true)
  expect(
    isDeviceEntityCompatible('ha3d-contact-sensor', entity('binary_sensor.window', 'window')),
  ).toBe(true)
  expect(
    isDeviceEntityCompatible('ha3d-contact-sensor', entity('binary_sensor.floor', 'moisture')),
  ).toBe(false)
  expect(
    isDeviceEntityCompatible('ha3d-smoke-detector', entity('binary_sensor.ceiling', 'smoke')),
  ).toBe(true)
  expect(
    isDeviceEntityCompatible('ha3d-smoke-detector', entity('binary_sensor.floor', 'moisture')),
  ).toBe(false)
  expect(isDeviceEntityCompatible('ha3d-wall-thermostat', entity('climate.room'))).toBe(true)
  expect(isDeviceEntityCompatible(SOIL_MOISTURE_ASSET_ID, entity('sensor.soil', 'moisture'))).toBe(
    true,
  )
  expect(isDeviceEntityCompatible(SOIL_MOISTURE_ASSET_ID, entity('sensor.air', 'humidity'))).toBe(
    false,
  )
  expect(
    isDeviceEntityCompatible(RAIN_SENSOR_ASSET_ID, entity('binary_sensor.rain', 'moisture')),
  ).toBe(true)
  expect(isDeviceEntityCompatible(RAIN_SENSOR_ASSET_ID, entity('sensor.soil', 'moisture'))).toBe(
    false,
  )
  expect(
    isDeviceEntityCompatible('ha3d-wall-thermostat', entity('sensor.room', 'temperature')),
  ).toBe(false)
})
