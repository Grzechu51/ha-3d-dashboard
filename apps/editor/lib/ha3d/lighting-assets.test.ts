import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { ItemNode } from '@pascal-app/core'
import { CATALOG_ITEMS } from '@pascal-app/editor/catalog'
import * as pc from 'playcanvas'
import { Box3, Group, type Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HA3D_CATALOG_ITEMS } from './asset-library'
import { HA3D_LED_PATHS, HA3D_LIGHTING_ASSETS } from './lighting-assets'
import { buildManifest } from './v2/compiler-scene'
import { EditorMaterials } from './v2/editor-materials'
import { normalizePreviewLight } from './v2/light-input'
import { applyStylizedMaterials } from './v2/stylized'

test('HA catalog extends the existing catalog without duplicating IDs or changing legacy project assets', () => {
  expect(HA3D_LIGHTING_ASSETS.filter(({ id }) => id.startsWith('ha3d-pendant-'))).toHaveLength(3)
  expect(new Set(HA3D_CATALOG_ITEMS.map((asset) => asset.id)).size).toBe(HA3D_CATALOG_ITEMS.length)
  for (const asset of HA3D_LIGHTING_ASSETS)
    expect(HA3D_CATALOG_ITEMS.find((candidate) => candidate.id === asset.id)).toBe(asset)
  for (const asset of CATALOG_ITEMS) {
    if (['ceiling-lamp', 'recessed-light'].includes(asset.id)) {
      expect(asset.src).toStartWith('https://')
      const oldNode = ItemNode.parse({ asset })
      expect(ItemNode.parse(JSON.parse(JSON.stringify(oldNode))).asset.src).toBe(asset.src)
    } else if (asset.id === 'cabinet') {
      expect(HA3D_CATALOG_ITEMS.find((a) => a.id === asset.id)).toEqual({
        ...asset,
        functionTags: ['kitchen', 'furniture'],
        thumbnail: '/icons/kitchen.webp',
      })
      const oldNode = ItemNode.parse({ asset })
      expect(ItemNode.parse(JSON.parse(JSON.stringify(oldNode))).asset.thumbnail).toBe(
        asset.thumbnail,
      )
    } else expect(HA3D_CATALOG_ITEMS.find((a) => a.id === asset.id)).toBe(asset)
  }
})

test('all lighting GLBs fit their mounting bounds, retain metre UVs and expose only the body paint slot in both presentations', async () => {
  const device = new pc.NullGraphicsDevice({ width: 8, height: 8 } as HTMLCanvasElement)
  const converter = new EditorMaterials(device)
  converter.begin()
  const mesh = new pc.Mesh(device)
  mesh.setPositions([0, 0, 0, 1, 0, 0, 0, 1, 0])
  mesh.update()
  for (const asset of HA3D_LIGHTING_ASSETS) {
    const file = fileURLToPath(new URL(`../../public${asset.src}`, import.meta.url))
    const bytes = await readFile(file)
    expect(bytes.length).toBeLessThan(30_000)
    const gltf = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
    const bounds = new Box3().setFromObject(gltf.scene),
      size = bounds.getSize(new Vector3())
    asset.dimensions!.forEach((expected, index) => {
      expect(size.getComponent(index)).toBeCloseTo(expected, 2)
    })
    expect(bounds.min.z).toBeCloseTo(asset.attachTo === 'wall-side' ? 0 : -asset.dimensions![2] / 2)
    expect(bounds.min.y).toBeCloseTo(asset.recessed ? -0.013 : 0, 3)
    const surfaces: { entity: pc.GraphNode; meshInstances: pc.MeshInstance[] }[] = []
    const originals: pc.Material[] = []
    gltf.scene.traverse((object) => {
      if (!(object as Mesh).isMesh) return
      const source = object as Mesh
      expect(source.geometry.getAttribute('uv')).toBeDefined()
      const material = converter.get(
        source.material as Parameters<EditorMaterials['get']>[0],
        null,
        false,
      )
      originals.push(material)
      const node = new pc.GraphNode(asset.id)
      surfaces.push({ entity: node, meshInstances: [new pc.MeshInstance(mesh, material, node)] })
    })
    expect(originals.map((m) => m.name).sort()).toEqual(['ha3d_emitter', 'slot_body'])
    const manifest = {
      objects: [{ id: asset.id, type: 'item' }],
      rooms: [],
      emitters: [{ objectId: asset.id }],
    } as never
    const style = applyStylizedMaterials(
      { findComponents: () => surfaces } as unknown as pc.Entity,
      manifest,
    )
    const fixtures = style.fixtures.get(asset.id)!
    expect(fixtures).toHaveLength(1)
    expect(fixtures[0]).toBe(surfaces[1].meshInstances[0].material as pc.StandardMaterial)
    expect(fixtures).not.toContain(surfaces[0].meshInstances[0].material as pc.StandardMaterial)
    style.style('Architectural')
    style.style('Soft')
    for (const surface of surfaces) surface.meshInstances[0].destroy()
    style.dispose()
  }
  converter.dispose()
  device.destroy()
})

test('edited transforms, per-instance body color and asset behavior round-trip without a schema migration', () => {
  for (const asset of HA3D_LIGHTING_ASSETS) {
    const node = ItemNode.parse({
      asset,
      position: [1.5, 2.3, -4],
      rotation: [0, 1.2, 0],
      scale: [1.5, 0.8, 2],
      slots: { body: 'scene:paint' },
    })
    expect(ItemNode.parse(JSON.parse(JSON.stringify(node)))).toEqual(node)
    expect(node.asset.interactive!.effects).toHaveLength(1)
    expect(node.slots).toEqual({ body: 'scene:paint' })
  }
})

test('the common manifest honors scaled emitter offsets for ceiling and wall fixtures in Edit and Dashboard', () => {
  for (const asset of HA3D_LIGHTING_ASSETS) {
    const node = ItemNode.parse({ asset, scale: [2, 3, 4], position: [1, 2, 3] })
    const root = new Group(),
      object = new Group()
    object.userData = { pascalId: node.id, kind: node.type }
    object.position.fromArray(node.position)
    root.add(object)
    const project = {
      graph: { nodes: { [node.id]: node } },
      config: {
        bindings: [{ enabled: true, domain: 'light', nodeId: node.id, entityId: 'light.fixture' }],
      },
      identity: { id: 'test', revision: 1 },
      missingBindings: [],
      warnings: [],
    } as never
    const exported = buildManifest(root, project, '')
    const live = buildManifest(root, project, '', new Map([[node.id, object]]))
    expect(exported.emitters).toEqual(live.emitters)
    expect(exported.emitters).toHaveLength(1)
    const path = HA3D_LED_PATHS[asset.id]
    if (path) {
      expect(exported.emitters[0].path).toHaveLength(path.length)
      const origin = exported.emitters[0].position
      path.forEach((point, index) => {
        point.forEach((v, axis) => {
          expect(exported.emitters[0].path[index][axis]).toBeCloseTo(
            origin[axis] + v * node.asset.dimensions[axis] * node.scale[axis],
          )
        })
      })
    }
    const effect = node.asset.interactive!.effects[0]
    if (effect.kind !== 'light') throw Error('Expected light')
    expect(exported.emitters[0].position).toEqual(
      effect.offset.map((v, i) => node.position[i] + v * node.scale[i]),
    )
  }
})

test('corner and recessed LED preserve mounting, one HA emitter and both arms under rotation and nonuniform scale', () => {
  const corner = HA3D_LIGHTING_ASSETS.find((a) => a.id === 'ha3d-led-corner')!
  const recessed = HA3D_LIGHTING_ASSETS.find((a) => a.id === 'ha3d-led-recessed')!
  expect(corner.attachTo).toBe('ceiling')
  expect(recessed.recessed).toBe(true)
  const node = ItemNode.parse({ asset: corner, scale: [2, 1, 3] })
  const object = new Group()
  object.userData = { pascalId: node.id, kind: node.type }
  object.rotation.y = Math.PI / 2
  const project = {
    graph: { nodes: { [node.id]: node } },
    config: {
      bindings: [{ enabled: true, domain: 'light', nodeId: node.id, entityId: 'light.test' }],
    },
    identity: { id: 'test', revision: 1 },
    warnings: [],
    missingBindings: [],
  } as never
  const result = buildManifest(object, project, '')
  expect(result.emitters).toHaveLength(1)
  const source = result.emitters[0]
  expect(source.path).toHaveLength(3)
  expect(Math.abs(source.path[0][2] - source.path[1][2])).toBeCloseTo(1.164 * 2)
  expect(Math.abs(source.path[2][0] - source.path[1][0])).toBeCloseTo(1.164 * 3)
  expect(source.path[0][0]).toBeCloseTo(source.path[1][0])
  expect(source.path[2][2]).toBeCloseTo(source.path[1][2])
})

test('all fixture types share the HA adapter for off, dimming, RGB, RGBW, CCT and unavailable states', () => {
  for (const asset of HA3D_LIGHTING_ASSETS) {
    expect(asset.interactive!.effects[0].kind).toBe('light')
    const state = (state: string, attributes: Record<string, unknown>) =>
      normalizePreviewLight({ entityId: 'light.fixture', state, attributes })
    expect(state('off', { brightness: 255 }).brightness).toBe(0)
    expect(state('unavailable', { brightness: 255 }).on).toBe(false)
    expect(state('on', { brightness: 64 }).brightness).toBeCloseTo(64 / 255)
    expect(state('on', { color_mode: 'rgb', rgb_color: [20, 80, 255] }).color).toBe('#1450ff')
    expect(state('on', { color_mode: 'rgbw', rgbw_color: [0, 0, 0, 255] }).color).toBe('#ffffff')
    const warm = state('on', {
      color_mode: 'color_temp',
      color_temp_kelvin: 2700,
      rgb_color: [0, 0, 255],
    })
    const cool = state('on', { color_mode: 'color_temp', color_temp_kelvin: 6500 })
    expect(warm.color).not.toBe(cool.color)
    expect(warm.color).not.toBe('#0000ff')
  }
})
