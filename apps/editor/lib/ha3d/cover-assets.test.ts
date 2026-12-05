import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { ItemNode } from '@pascal-app/core'
import * as pc from 'playcanvas'
import { Box3, type Mesh, type Object3D, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HA3D_CATALOG_ITEMS, HA3D_ITEM_TREE } from './asset-library'
import { coverAssetKind, HA3D_COVER_ASSETS } from './cover-assets'
import { CoverAnimation } from './cover-motion'
import { ThreeCoverMotion } from './cover-presentation'
import { resolveHomeAssistantCoverState } from './cover-state'
import { createEntityBinding } from './entity-binding'
import { formatHomeAssistantEntityValue } from './entity-display'
import { parseHa3dProjectConfig } from './project-config'
import { buildManifest } from './v2/compiler-scene'
import { PreviewCovers } from './v2/covers'

const entity = (position: unknown, tilt?: unknown, state = 'open') => ({
  entityId: 'cover.test',
  state,
  attributes: { current_position: position, current_tilt_position: tilt },
})
async function load(index: number) {
  const asset = HA3D_COVER_ASSETS[index]
  const bytes = await readFile(new URL(`../../public${asset.src}`, import.meta.url))
  return (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
  ).scene
}
function graph(source: Object3D): pc.Entity {
  const target = new pc.Entity(source.name)
  target.setLocalPosition(...source.position.toArray())
  target.setLocalScale(...source.scale.toArray())
  target.setLocalRotation(...source.quaternion.toArray())
  for (const child of source.children) target.addChild(graph(child))
  return target
}

test('authored cover models use the existing catalog, wall mounting, independent paint slots and scene persistence', async () => {
  expect(HA3D_ITEM_TREE.some((item) => item.slug === 'covers')).toBe(true)
  expect(new Set(HA3D_CATALOG_ITEMS.map((asset) => asset.id)).size).toBe(HA3D_CATALOG_ITEMS.length)
  for (let i = 0; i < HA3D_COVER_ASSETS.length; i++) {
    const asset = HA3D_COVER_ASSETS[i]
    expect(asset.attachTo).toBe('wall-side')
    expect(asset.functionTags).toContain('covers')
    expect(asset.interactive).toBeUndefined()
    const root = await load(i)
    const bounds = new Box3().setFromObject(root)
    const dimensions = bounds.getSize(new Vector3())
    asset.dimensions!.forEach((value, axis) => {
      expect(dimensions.getComponent(axis)).toBeCloseTo(value, 4)
    })
    expect(bounds.min.y).toBeCloseTo(0)
    expect(bounds.min.z).toBeCloseTo(0)
    const materials = new Set<string>()
    root.traverse((part) => {
      const mesh = part as Mesh
      if (!mesh.isMesh) return
      expect(mesh.geometry.getAttribute('uv')).toBeDefined()
      expect(mesh.geometry.getAttribute('normal')).toBeDefined()
      materials.add((mesh.material as { name: string }).name)
    })
    const fabric = ['roller', 'curtain'].includes(coverAssetKind(asset.id)!)
    expect([...materials].sort()).toEqual(['slot_body', fabric ? 'slot_fabric' : 'slot_slats'])
    const node = ItemNode.parse({
      asset,
      position: [1, 2, 3],
      rotation: [0, 0.7, 0],
      scale: [1.4, 0.8, 2],
      slots: { body: 'scene:dark', [fabric ? 'fabric' : 'slats']: 'scene:warm' },
    })
    const config = {
      version: 1,
      bindings: [
        createEntityBinding({
          nodeId: node.id,
          entityId: 'cover.test',
          coverMotion: { axis: 'y', openOffsetMeters: 1.8, durationMs: 450 },
        }),
      ],
    }
    expect(ItemNode.parse(JSON.parse(JSON.stringify(node)))).toEqual(node)
    expect(parseHa3dProjectConfig(JSON.parse(JSON.stringify(config))).bindings).toEqual(
      config.bindings,
    )
    root.userData = { pascalId: node.id, kind: 'item' }
    const project = {
      graph: { nodes: { [node.id]: node } },
      config,
      identity: { id: 'test', revision: 1 },
      missingBindings: [],
      warnings: [],
    } as never
    const exported = buildManifest(root, project, '')
    expect(exported.objects).toEqual(
      buildManifest(root, project, '', new Map([[node.id, root]])).objects,
    )
    expect(exported.objects[0].cover).toBe(coverAssetKind(asset.id))
    expect(exported.emitters).toHaveLength(0)
  }
})

test('HA positions and tilt remain independent; unknown, unavailable, missing and moving-without-position never fabricate a percentage', () => {
  expect(resolveHomeAssistantCoverState(entity(0, 100)).position).toBe(0)
  expect(resolveHomeAssistantCoverState(entity(100, 0)).tilt).toBe(0)
  expect(resolveHomeAssistantCoverState(entity(-20, 120))).toMatchObject({ position: 0, tilt: 1 })
  for (const value of [undefined, null, '50', NaN, Infinity]) {
    const state = entity(value)
    expect(resolveHomeAssistantCoverState(state).position).toBeNull()
    expect(formatHomeAssistantEntityValue(state)).toBe('open')
  }
  for (const state of ['unknown', 'unavailable']) {
    expect(resolveHomeAssistantCoverState(entity(80, 75, state))).toMatchObject({
      available: false,
      position: null,
      tilt: null,
    })
    expect(formatHomeAssistantEntityValue(entity(80, 75, state))).toBe(state)
  }
  expect(formatHomeAssistantEntityValue(entity(42, 70))).toBe('open · 42% · tilt 70%')
  expect(resolveHomeAssistantCoverState(undefined).available).toBe(false)
  const animation = new CoverAnimation()
  animation.step(entity(25, 35), 0.1, 800)
  animation.step(entity(75, 80), 0.1, 800)
  expect(animation.open).toBeGreaterThan(0.25)
  expect(animation.open).toBeLessThan(0.75)
  const before = { open: animation.open, tilt: animation.tilt }
  for (const state of [
    entity(100, 100, 'unavailable'),
    entity(undefined, undefined, 'opening'),
    undefined,
  ]) {
    animation.step(state, 20, 800)
    expect({ open: animation.open, tilt: animation.tilt }).toEqual(before)
  }
  animation.step(entity(undefined, 100, 'opening'), 0.1, 0)
  expect(animation.open).toBe(before.open)
  expect(animation.tilt).toBe(1)
})

test.each([
  0, 1, 2, 3,
])('Edit and Dashboard move only authored parts of cover %i under parent rotation and scale', async (index) => {
  const source = await load(index)
  source.name = 'item_cover'
  source.position.set(2, 3, -4)
  source.rotation.y = 0.8
  source.scale.set(1.4, 0.8, 2)
  const before = source.matrix.clone()
  const original = source.getObjectByName('CoverBottom')!.position.clone()
  const kind = coverAssetKind(HA3D_COVER_ASSETS[index].id)!
  const pcRoot = graph(source)
  const wrapper = new pc.Entity('scene')
  wrapper.addChild(pcRoot)
  const binding = createEntityBinding({
    nodeId: source.name,
    entityId: 'cover.test',
    coverMotion: { axis: 'y', openOffsetMeters: 500, durationMs: 0 },
  })
  const motion = new ThreeCoverMotion(source, kind)
  const preview = new PreviewCovers(
    wrapper,
    { objects: [{ id: source.name, type: 'item', authoredVisible: true, cover: kind }] } as never,
    [binding],
  )
  const housing = source.getObjectByName('CoverHousing')!
  const housingBefore = housing.position.clone()
  const guides = ['CoverGuideLeft', 'CoverGuideRight'].flatMap((name) => {
    const part = source.getObjectByName(name)
    return part
      ? [{ part, position: part.position.clone(), rotation: part.quaternion.clone() }]
      : []
  })
  for (const [position, tilt] of [
    [0, 0],
    [50, 70],
    [100, 100],
  ]) {
    const state = entity(position, tilt)
    motion.update(state, 1 / 60, 0)
    preview.updateStates({
      'cover.test': { entity_id: 'cover.test', state: state.state, attributes: state.attributes },
    })
    preview.tick(1 / 60)
    source.traverse((part) => {
      if (!part.userData.ha3dCoverPart) return
      const counterpart = pcRoot.findByName(part.name)!
      const p = counterpart.getLocalPosition(),
        s = counterpart.getLocalScale(),
        q = counterpart.getLocalRotation()
      expect([p.x, p.y, p.z]).toEqual(part.position.toArray())
      expect([s.x, s.y, s.z]).toEqual(part.scale.toArray())
      expect(q.x).toBeCloseTo(part.quaternion.x)
      expect(q.w).toBeCloseTo(part.quaternion.w)
    })
    expect(housing.position).toEqual(housingBefore)
    for (const guide of guides) {
      expect(guide.part.position).toEqual(guide.position)
      expect(guide.part.quaternion.toArray()).toEqual(guide.rotation.toArray())
      expect(guide.part.userData.ha3dCoverPart).toBeUndefined()
    }
  }
  expect(source.position.toArray()).toEqual([2, 3, -4])
  expect(source.scale.toArray()).toEqual([1.4, 0.8, 2])
  expect(source.matrix).toEqual(before)
  const bottom = source.getObjectByName('CoverBottom')!.position.y
  motion.update(entity(0, 0, 'unknown'), 10, 0)
  expect(source.getObjectByName('CoverBottom')!.position.y).toBe(bottom)
  motion.dispose()
  expect(source.getObjectByName('CoverBottom')!.position).toEqual(original)
  expect(source.getObjectByName('CoverBottom')!.userData.ha3dCoverPart).toBeUndefined()
  wrapper.destroy()
})

test('two bound cover instances remain isolated and disabled bindings do not animate', async () => {
  const root = new pc.Entity('scene')
  const a = graph(await load(0)),
    b = graph(await load(0))
  a.name = 'item_a'
  b.name = 'item_b'
  root.addChild(a)
  root.addChild(b)
  const preview = new PreviewCovers(
    root,
    {
      objects: ['item_a', 'item_b'].map((id) => ({
        id,
        type: 'item',
        authoredVisible: true,
        cover: 'roller',
      })),
    } as never,
    [
      createEntityBinding({ nodeId: 'item_a', entityId: 'cover.test' }),
      createEntityBinding({ nodeId: 'item_b', entityId: 'cover.other', enabled: false }),
    ],
  )
  preview.updateStates({
    'cover.test': { entity_id: 'cover.test', state: 'open', attributes: { current_position: 100 } },
  })
  preview.tick(1 / 60)
  expect(a.findByName('CoverFabric')!.getLocalScale().y).toBe(0.012)
  expect(b.findByName('CoverFabric')!.getLocalScale().y).toBe(1)
  root.destroy()
})

test.each([
  1, 3,
])('tilt-only cover %i changes slats without gathering or raising them in Edit and Dashboard', async (index) => {
  const source = await load(index)
  source.name = 'item_tilt'
  const root = new pc.Entity('scene'),
    target = graph(source)
  root.addChild(target)
  const kind = coverAssetKind(HA3D_COVER_ASSETS[index].id)!
  const motion = new ThreeCoverMotion(source, kind)
  const preview = new PreviewCovers(
    root,
    { objects: [{ id: source.name, type: 'item', authoredVisible: true, cover: kind }] } as never,
    [
      createEntityBinding({
        nodeId: source.name,
        entityId: 'cover.tilt',
        coverMotion: { axis: 'y', openOffsetMeters: 2, durationMs: 0 },
      }),
    ],
  )
  const rail = source.getObjectByName('CoverBottom')!,
    authoredRail = rail.position.clone()
  const slat = source.getObjectByName('CoverSlat_00')!,
    authoredSlat = slat.position.clone()
  for (const state of ['open', 'closed'])
    for (const tilt of [0, 50, 100]) {
      const attributes = { supported_features: 240, current_tilt_position: tilt }
      motion.update({ entityId: 'cover.tilt', state, attributes }, 1, 0)
      preview.updateStates({ 'cover.tilt': { entity_id: 'cover.tilt', state, attributes } })
      preview.tick(1)
      expect(rail.position).toEqual(authoredRail)
      expect(slat.position).toEqual(authoredSlat)
      expect(slat.rotation.x).toBeCloseTo((80 * (1 - tilt / 100) * Math.PI) / 180)
      expect(target.findByName('CoverBottom')!.getLocalPosition().y).toBe(authoredRail.y)
      expect(target.findByName('CoverSlat_00')!.getLocalPosition().y).toBe(authoredSlat.y)
      expect(preview.snapshot()[0]).toMatchObject({
        position: null,
        tilt: tilt / 100,
        visualOpen: 0,
        visualTilt: tilt / 100,
      })
    }
  root.destroy()
})
