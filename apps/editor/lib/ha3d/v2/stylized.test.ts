import { expect, test } from 'bun:test'
import * as pc from 'playcanvas'
import type { PreviewManifest } from './artifact'
import { authoredTextureObjects } from './authored-colors'
import { applyStylizedMaterials } from './stylized'

function fixture() {
  const floor = new pc.Entity('floor')
  const wall = new pc.Entity('wall')
  const glass = new pc.Entity('window')
  const ground = new pc.Entity('ground')
  const original = () => new pc.StandardMaterial()
  const pane = original()
  pane.opacity = 0.2
  pane.cull = pc.CULLFACE_NONE
  const instances = [
    {
      material: original(),
      aabb: new pc.BoundingBox(new pc.Vec3(12, 3, -6), new pc.Vec3(2, 0.05, 2)),
    },
    {
      material: original(),
      aabb: new pc.BoundingBox(new pc.Vec3(10, 4.25, -6), new pc.Vec3(0.1, 1.25, 2)),
    },
    { material: pane, castShadow: true },
    {
      material: original(),
      aabb: new pc.BoundingBox(new pc.Vec3(12, 3, -6), new pc.Vec3(20, 0.05, 20)),
    },
  ]
  const components = [floor, wall, glass, ground].map((entity, i) => ({
    entity,
    meshInstances: [instances[i]],
  }))
  const root = { findComponents: () => components } as unknown as pc.Entity
  const manifest = {
    objects: [
      { id: 'floor', type: 'slab' },
      { id: 'wall', type: 'wall' },
      { id: 'window', type: 'window' },
      { id: 'ground', type: 'slab' },
    ],
    rooms: [
      {
        polygon: [
          [0, 0],
          [4, 0],
          [4, 4],
          [0, 4],
        ],
        matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 3, -8, 1],
      },
    ],
    emitters: [{ objectId: 'wall' }],
  } as unknown as PreviewManifest
  return { root, manifest, instances, components }
}

test('floor finish uses transformed room edges without tinting the surrounding site as a room', () => {
  const { root, manifest, instances } = fixture()
  const owned = applyStylizedMaterials(root, manifest)
  const floor = instances[0].material
  const ground = instances[3].material
  expect(Array.from(floor.getParameter('v2_floorEdges[0]').data as Float32Array)).toEqual([
    10, -8, 14, -8, 14, -8, 14, -4, 14, -4, 10, -4, 10, -4, 10, -8,
  ])
  expect(ground.getParameter('v2_floorEdges[0]')).toBeUndefined()
  expect(ground.getParameter('v2_siteBounds')).toBeDefined()
  owned.dispose()
})

test('outdoor paving keeps the authored diffuse texture and mapping in the matte style', () => {
  const { root, manifest, instances } = fixture()
  const textures = authoredTextureObjects({
    floor: { type: 'slab', slots: { surface: 'library:wood-woodplank48' } },
    ground: {
      type: 'slab',
      fillToTerrain: true,
      slots: { surface: 'library:flooring-agedbrick' },
    },
    repainted: { type: 'slab', slots: { surface: 'library:ha3d-gravel' } },
  })
  expect([...textures]).toEqual(['ground', 'repainted'])
  const map = {} as pc.Texture
  const source = instances[3].material
  source.diffuseMap = map
  source.diffuseMapTiling.set(2, 3)
  source.diffuseMapOffset.set(0.25, 0)
  const owned = applyStylizedMaterials(root, manifest, textures, textures)
  const ground = instances[3].material
  expect(ground.diffuseMap).toBe(map)
  expect(owned.preservedTextures.has(map)).toBe(true)
  expect(ground.diffuseMapTiling.toArray()).toEqual([2, 3])
  expect(ground.diffuseMapOffset.toArray()).toEqual([0.25, 0])
  expect(ground.getParameter('v2_siteBounds')).toBeUndefined()
  owned.dispose()
})

test('presentation keeps authored materials, geometry identities, glazing and fixture ownership intact', () => {
  const { root, manifest, instances, components } = fixture()
  const originals = instances.map((i) => i.material)
  const originalColors = originals.map((m) => m.diffuse.toString())
  const before = JSON.stringify(manifest)
  const owned = applyStylizedMaterials(root, manifest)
  expect(JSON.stringify(manifest)).toBe(before)
  expect(originals.map((m) => m.diffuse.toString())).toEqual(originalColors)
  expect(components[0].entity.name).toBe('floor')
  expect(instances[2].material.opacity).toBeLessThan(0.5)
  expect(instances[2].material.depthWrite).toBe(false)
  expect(instances[2].material.cull).toBe(pc.CULLFACE_NONE)
  expect(instances[2].castShadow).toBe(false)
  expect(owned.fixtures.get('wall')).toEqual([instances[1].material])
  expect(instances[1].material.getParameter('v2_wallBase').data).toBe(3)
  for (let i = 0; i < originals.length; i++) expect(instances[i].material).not.toBe(originals[i])
  owned.dispose()
})

test('complex room contours retain their finish without exceeding the contact shader uniform budget', () => {
  const { root, manifest, instances } = fixture()
  manifest.rooms[0].polygon = Array.from({ length: 64 }, (_, i) => [
    2 + 2 * Math.cos((i * Math.PI) / 32),
    2 + 2 * Math.sin((i * Math.PI) / 32),
  ])
  const owned = applyStylizedMaterials(root, manifest)
  expect(instances[0].material.getParameter('v2_floorEdges[0]')).toBeUndefined()
  expect(instances[0].material.diffuse.toString()).not.toBe(
    instances[3].material.diffuse.toString(),
  )
  owned.dispose()
})

test('switching art direction restores finishes while retaining lamp emission and glass state', () => {
  const { root, manifest, instances } = fixture()
  const before = JSON.stringify(manifest)
  const owned = applyStylizedMaterials(root, manifest)
  const materials = instances.map((instance) => instance.material)
  const soft = materials.map((material) => material.diffuse.toString())
  materials[1].emissive.set(0.4, 0.2, 0.1)
  const emission = materials[1].emissive.toString()
  owned.style('Architectural')
  expect(materials[1].diffuse.toString()).not.toBe(soft[1])
  expect(materials[1].emissive.toString()).toBe(emission)
  owned.style('Soft')
  expect(materials.map((material) => material.diffuse.toString())).toEqual(soft)
  expect(instances.map((instance) => instance.material)).toEqual(materials)
  expect(materials[1].emissive.toString()).toBe(emission)
  expect(materials[2].opacity).toBeLessThan(0.5)
  expect(materials[2].depthWrite).toBe(false)
  expect(JSON.stringify(manifest)).toBe(before)
  owned.dispose()
})

test('matching parts share one material inside an object while different lamps retain independent emission', () => {
  const original = new pc.StandardMaterial()
  original.name = 'ha3d_emitter'
  const parts = [0, 1, 2].map(() => ({ material: original.clone() }))
  const components = [
    { entity: new pc.Entity('lamp-a'), meshInstances: parts.slice(0, 2) },
    { entity: new pc.Entity('lamp-b'), meshInstances: parts.slice(2) },
  ]
  const manifest = {
    objects: [
      { id: 'lamp-a', type: 'item' },
      { id: 'lamp-b', type: 'item' },
    ],
    rooms: [],
    emitters: [{ objectId: 'lamp-a' }, { objectId: 'lamp-b' }],
  } as unknown as PreviewManifest
  const style = applyStylizedMaterials(
    { findComponents: () => components } as unknown as pc.Entity,
    manifest,
  )
  expect(parts[0].material).toBe(parts[1].material)
  expect(parts[0].material).not.toBe(parts[2].material)
  expect(parts[0].material.name).toBe('ha3d_emitter')
  expect(style.fixtures.get('lamp-a')).toEqual([parts[0].material])
  parts[0].material.emissive.set(1, 0, 0)
  expect(parts[2].material.emissive.r).toBe(0)
  style.dispose()
})
