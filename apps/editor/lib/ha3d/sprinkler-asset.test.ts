import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { Box3, type Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HA3D_CATALOG_ITEMS } from './asset-library'
import { isDeviceEntityCompatible } from './device-assets'
import { createEntityBinding } from './entity-binding'
import { irrigationPowerBindings } from './irrigation'
import {
  DEFAULT_SPRAY_DISTANCE_METERS,
  SPRINKLER_ASSET,
  SPRINKLER_EXTENSION_METERS,
  SPRINKLER_HEAD,
  SPRINKLER_SETTINGS_KEY,
  sprinklerSettings,
} from './sprinkler-asset'
import { createSprinklerWater, SprinklerMotion, sprinklerYaw } from './sprinkler-water'

test('the sprinkler fits the ground bounds and has a movable head and paint slots', async () => {
  expect(HA3D_CATALOG_ITEMS.filter((asset) => asset.id === SPRINKLER_ASSET.id)).toHaveLength(1)
  expect(SPRINKLER_ASSET.attachTo).toBeUndefined()
  expect(SPRINKLER_ASSET.functionTags).toEqual(['irrigation', 'outdoor'])
  const bytes = await readFile(new URL(`../../public${SPRINKLER_ASSET.src}`, import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  const bounds = new Box3().setFromObject(scene)
  expect(bounds.min.y).toBeCloseTo(0, 6)
  bounds
    .getSize(new Vector3())
    .toArray()
    .forEach((size, index) => {
      expect(size).toBeCloseTo(SPRINKLER_ASSET.dimensions![index]!, 6)
    })
  const head = scene.getObjectByName(SPRINKLER_HEAD)!
  head.position.y += SPRINKLER_EXTENSION_METERS
  expect(new Box3().setFromObject(scene).max.y - bounds.max.y).toBeCloseTo(
    SPRINKLER_EXTENSION_METERS,
  )
  const slots = new Set<string>()
  scene.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    if (mesh.material.name.startsWith('slot_')) slots.add(mesh.material.name)
  })
  expect([...slots].sort()).toEqual(['slot_body', 'slot_panel'])
})

test('one irrigation zone can drive several sprinklers and disabled or unrelated bindings are ignored', () => {
  for (const domain of ['switch', 'input_boolean', 'sensor', 'light']) {
    expect(
      isDeviceEntityCompatible(SPRINKLER_ASSET.id, {
        entityId: `${domain}.zone`,
        state: 'unavailable',
        attributes: {},
      }),
    ).toBe(domain === 'switch' || domain === 'input_boolean')
  }
  expect([
    ...irrigationPowerBindings([
      createEntityBinding({ nodeId: 'item_a', entityId: 'switch.zone' }),
      createEntityBinding({ nodeId: 'item_b', entityId: 'switch.zone' }),
      createEntityBinding({ nodeId: 'item_c', entityId: 'input_boolean.zone', enabled: false }),
      createEntityBinding({ nodeId: 'item_d', entityId: 'light.zone' }),
    ]),
  ]).toEqual([
    ['item_a', ['switch.zone']],
    ['item_b', ['switch.zone']],
  ])
})

test('older models keep full rotation and a saved sector and speed are bounded independently', () => {
  const distance = DEFAULT_SPRAY_DISTANCE_METERS
  expect(sprinklerSettings(undefined)).toEqual({ sector: 360, speed: 42, distance })
  expect(
    sprinklerSettings({ metadata: { [SPRINKLER_SETTINGS_KEY]: { sector: 120, speed: 72 } } }),
  ).toEqual({ sector: 120, speed: 72, distance })
  expect(
    sprinklerSettings({ metadata: { [SPRINKLER_SETTINGS_KEY]: { sector: -10, speed: 200 } } }),
  ).toEqual({ sector: 0, speed: 120, distance })
  for (const [saved, expected] of [
    [0, 0.5],
    [6.36, 6.4],
    [21, 20],
    [Number.NaN, distance],
  ]) {
    expect(
      sprinklerSettings({ metadata: { [SPRINKLER_SETTINGS_KEY]: { distance: saved } } }).distance,
    ).toBe(expected)
  }
})

test('the nozzle reverses at both boundaries of a 120 degree sector', () => {
  const settings = { sector: 120, speed: 60 }
  const degrees = (time: number) => (sprinklerYaw(time, settings) * 180) / Math.PI
  expect(degrees(0)).toBeCloseTo(-60)
  expect(degrees(1)).toBeCloseTo(0)
  expect(degrees(2)).toBeCloseTo(60)
  expect(degrees(3)).toBeCloseTo(0)
  expect(degrees(4)).toBeCloseTo(-60)
  expect(sprinklerYaw(4, { sector: 0, speed: 60 })).toBe(0)
  expect(sprinklerYaw(6, { sector: 360, speed: 60 })).toBe(0)
  expect(sprinklerYaw(3, { sector: 360, speed: 60 })).toBeCloseTo(Math.PI)
})

test('water starts as the head rises and stops immediately while the head retracts', () => {
  const motion = new SprinklerMotion()
  expect(motion.advance(true, 0.1, true)).toBe(false)
  expect(motion.extension).toBeGreaterThan(0)
  motion.advance(true, 0.1, true)
  expect(motion.advance(true, 0.1, true)).toBe(true)
  expect(motion.spraying).toBe(true)
  expect(motion.advance(true, 0.1, false)).toBe(false)
  expect(motion.spraying).toBe(false)
  motion.advance(true, 0.1, true)
  expect(motion.spraying).toBe(true)
  motion.advance(false, 0.01, true)
  expect(motion.spraying).toBe(false)
  expect(motion.time).toBe(0)
  expect(motion.extension).toBeLessThan(1)
  for (let step = 0; step < 3; step++) motion.advance(false, 0.1, true)
  expect(motion.extension).toBe(0)
})

test('moving droplets and streaks reuse one bounded indexed mesh', () => {
  const { positions, indices, update } = createSprinklerWater()
  const settings = { sector: 0, speed: 42, distance: DEFAULT_SPRAY_DISTANCE_METERS }
  update(0.9, settings)
  const first = positions.slice()
  update(1.04, settings)
  expect(positions).not.toEqual(first)
  expect(positions.slice(0, 66)).toEqual(first.slice(0, 66))
  expect(positions.every(Number.isFinite)).toBe(true)
  expect(Math.max(...indices)).toBeLessThan(positions.length / 3)
  expect(indices.length / 3).toBe(312)
})

test('spray ends at its configured distance without changing the nozzle or direction', () => {
  const { positions, update } = createSprinklerWater()
  const settings = { sector: 0, speed: 42 }
  for (const distance of [0.5, 1.7, 6, 20]) {
    let farthest = 0
    for (let frame = 0; frame < 36; frame++) {
      update(3.75 + frame / 24, { ...settings, distance })
      expect(positions[0]).toBeCloseTo(0.042, 4)
      farthest = Math.max(farthest, ...positions.filter((_, index) => index % 3 === 0))
    }
    expect(farthest).toBeCloseTo(distance, 2)
  }
})
