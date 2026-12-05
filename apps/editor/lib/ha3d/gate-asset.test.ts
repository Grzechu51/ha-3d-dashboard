import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { ItemNode } from '@pascal-app/core'
import { AnimCurve, AnimData, AnimTrack, Entity, INTERPOLATION_LINEAR } from 'playcanvas'
import { type AnimationClip, Box3, type Mesh, type Object3D, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HA3D_CATALOG_ITEMS } from './asset-library'
import { isDeviceEntityCompatible } from './device-assets'
import { createEntityBinding } from './entity-binding'
import {
  DRIVEWAY_GATE_ASSET,
  DRIVEWAY_GATE_LEAF,
  DRIVEWAY_GATE_TRAVEL,
  poseDrivewayGate,
  poseWicketGate,
  WICKET_GATE_ASSET,
} from './gate-asset'
import { contactOpeningKind, contactOpeningRestPose, contactOpeningTarget } from './opening-contact'
import {
  getHa3dProjectConfigSnapshot,
  ha3dProjectConfiguration,
  resetHa3dProjectConfig,
  upsertEntityBinding,
} from './project-config'
import type { PreviewManifest } from './v2/artifact'
import { appendGateContactClips } from './v2/gate-contact-clip'
import { PreviewOpeningContacts } from './v2/opening-contacts'

async function load(asset = WICKET_GATE_ASSET) {
  const bytes = await readFile(new URL(`../../public${asset.src}`, import.meta.url))
  return (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
  ).scene
}
function graph(source: Object3D): Entity {
  const target = new Entity(source.name)
  target.setLocalPosition(...source.position.toArray())
  target.setLocalScale(...source.scale.toArray())
  target.setLocalRotation(...source.quaternion.toArray())
  for (const part of source.children) target.addChild(graph(part))
  return target
}

test('the authored ground gate has declared dimensions, UVs, separate paint slots and a persistent catalog identity', async () => {
  expect(HA3D_CATALOG_ITEMS.filter((asset) => asset.id === WICKET_GATE_ASSET.id)).toHaveLength(1)
  expect(WICKET_GATE_ASSET.attachTo).toBeUndefined()
  expect(WICKET_GATE_ASSET.functionTags).toContain('outdoor')
  const root = await load()
  const bounds = new Box3().setFromObject(root)
  const size = bounds.getSize(new Vector3())
  WICKET_GATE_ASSET.dimensions!.forEach((expected, axis) => {
    expect(size.getComponent(axis)).toBeCloseTo(expected, 4)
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
  expect([...materials].sort()).toEqual(['hardware', 'slot_body', 'slot_panel'])
  const node = ItemNode.parse({
    asset: WICKET_GATE_ASSET,
    scale: [1.2, 0.8, 1],
    slots: { panel: 'scene:green' },
  })
  expect(ItemNode.parse(JSON.parse(JSON.stringify(node)))).toEqual(node)
  expect(contactOpeningKind(node)).toBe('wicket-gate')
  expect(contactOpeningRestPose(node)).toBe(0)
  expect(contactOpeningRestPose({ type: 'item', asset: { id: 'unrelated' } })).toBeUndefined()
})

test('the exported gate clip matches Edit under scale and rotation, holds on unavailable and leaves the posts fixed', async () => {
  const source = await load()
  const node = ItemNode.parse({ asset: WICKET_GATE_ASSET })
  source.name = node.id
  source.position.set(2, 0, -3)
  source.rotation.y = 0.7
  source.scale.set(1.2, 0.8, 1.1)
  const prepared = { scene: source, animations: [] as AnimationClip[] }
  appendGateContactClips(prepared, { [node.id]: node })
  const clip = prepared.animations[0]!
  const keyframe = clip.tracks[0]!
  const pcRoot = graph(source)
  const pcLeaf = pcRoot.findByName('ha3d-wicket-leaf')!
  const track = new AnimTrack(
    clip.name,
    1,
    [new AnimData(1, Array.from(keyframe.times))],
    [new AnimData(4, Array.from(keyframe.values))],
    [
      new AnimCurve(
        [
          {
            entityPath: [node.id, pcLeaf.name],
            component: 'graph',
            propertyPath: ['localRotation'],
          },
        ],
        0,
        0,
        INTERPOLATION_LINEAR,
      ),
    ],
  )
  const posts = ['post-left', 'post-right'].map((name) => ({
    part: source.getObjectByName(name)!,
    position: source.getObjectByName(name)!.position.clone(),
  }))
  for (const angle of [0, 35, 90]) {
    const binding = createEntityBinding({
      nodeId: node.id,
      entityId: 'binary_sensor.gate',
      doorOpenAngle: angle,
    })
    const preview = new PreviewOpeningContacts(
      pcRoot,
      {
        objects: [
          {
            id: node.id,
            type: 'item',
            contactOpeningKind: 'wicket-gate',
            contactOpeningRestPose: 0,
          },
        ],
      } as PreviewManifest,
      [binding],
      [track],
    )
    const tick = (state: string) =>
      preview.tick(
        {
          'binary_sensor.gate': {
            entity_id: 'binary_sensor.gate',
            state,
            attributes: { device_class: 'door' },
          },
        },
        1,
      )
    tick('on')
    const leaf = poseWicketGate(source, angle / 90)!
    expect(pcLeaf.getLocalRotation().y).toBeCloseTo(leaf.quaternion.y, 5)
    expect(pcLeaf.getLocalRotation().w).toBeCloseTo(leaf.quaternion.w, 5)
    tick('unavailable')
    expect(preview.snapshot()[0]?.visualOpen).toBe(angle / 90)
    tick('off')
    expect(pcLeaf.getLocalRotation().y).toBeCloseTo(0, 6)
  }
  for (const { part, position } of posts) expect(part.position).toEqual(position)
  expect(source.position.toArray()).toEqual([2, 0, -3])
  expect(source.scale.toArray()).toEqual([1.2, 0.8, 1.1])
  pcRoot.destroy()
})

test('door angles persist including zero, reject invalid settings and accept only appropriate contact classes', () => {
  resetHa3dProjectConfig()
  try {
    const binding = createEntityBinding({
      nodeId: 'item_gate',
      entityId: 'binary_sensor.test',
      doorOpenAngle: 35,
    })
    upsertEntityBinding(binding)
    upsertEntityBinding({ ...binding, doorOpenAngle: 0 })
    const saved = ha3dProjectConfiguration.getSnapshot()
    resetHa3dProjectConfig()
    ha3dProjectConfiguration.restore(saved)
    expect(getHa3dProjectConfigSnapshot().bindings[0]?.doorOpenAngle).toBe(0)
    for (const angle of [-1, 91, 0.5, '30', null])
      expect(() =>
        ha3dProjectConfiguration.restore({
          version: 1,
          bindings: [{ ...binding, doorOpenAngle: angle }],
        }),
      ).toThrow('doorOpenAngle')
    expect(() => createEntityBinding({ ...binding, entityId: 'cover.gate' })).toThrow(
      'doorOpenAngle',
    )
    expect(
      contactOpeningTarget(
        'wicket-gate',
        { state: 'on', attributes: { device_class: 'opening' } },
        35,
      ),
    ).toBe(35 / 90)
    expect(
      contactOpeningTarget(
        'wicket-gate',
        { state: 'on', attributes: { device_class: 'motion' } },
        35,
      ),
    ).toBeNull()
    expect(
      contactOpeningTarget('door', { state: 'on', attributes: { device_class: 'door' } }, 45),
    ).toBe(0.5)
  } finally {
    resetHa3dProjectConfig()
  }
})

test('the driveway gate slides only its leaf and holds the last HA position when unavailable', async () => {
  const asset = DRIVEWAY_GATE_ASSET
  expect(HA3D_CATALOG_ITEMS.filter(({ id }) => id === asset.id)).toEqual([asset])
  expect(asset.attachTo).toBeUndefined()
  for (const domain of ['cover', 'binary_sensor', 'switch']) {
    expect(
      isDeviceEntityCompatible(asset.id, {
        entityId: `${domain}.gate`,
        state: 'unavailable',
        attributes: {},
      }),
    ).toBe(domain === 'cover')
  }
  const source = await load(asset)
  const bounds = new Box3().setFromObject(source)
  expect(bounds.min.y).toBeCloseTo(0)
  const size = bounds.getSize(new Vector3())
  asset.dimensions!.forEach((expected, axis) => {
    expect(size.getComponent(axis)).toBeCloseTo(expected, 5)
  })
  const node = ItemNode.parse({ asset, scale: [1.2, 1, 1] })
  expect(contactOpeningKind(node)).toBe('driveway-gate')
  source.name = node.id
  source.rotation.y = 0.7
  source.scale.set(...node.scale)
  const prepared = { scene: source, animations: [] as AnimationClip[] }
  appendGateContactClips(prepared, { [node.id]: node })
  const clip = prepared.animations[0]!
  const keyframe = clip.tracks[0]!
  const root = graph(source)
  const leaf = root.findByName(DRIVEWAY_GATE_LEAF)!
  const post = root.findByName('motor-post')!
  const restPost = post.getLocalPosition().clone()
  const track = new AnimTrack(
    clip.name,
    1,
    [new AnimData(1, Array.from(keyframe.times))],
    [new AnimData(3, Array.from(keyframe.values))],
    [
      new AnimCurve(
        [{ entityPath: [node.id, leaf.name], component: 'graph', propertyPath: ['localPosition'] }],
        0,
        0,
        INTERPOLATION_LINEAR,
      ),
    ],
  )
  const entityId = 'cover.driveway'
  const binding = createEntityBinding({
    nodeId: node.id,
    entityId,
    coverMotion: { axis: 'y', openOffsetMeters: 1.8, durationMs: 0 },
  })
  const preview = new PreviewOpeningContacts(
    root,
    {
      objects: [{ id: node.id, contactOpeningKind: 'driveway-gate', contactOpeningRestPose: 0 }],
    } as PreviewManifest,
    [binding],
    [track],
  )
  const receive = (state: string, current_position?: number) =>
    preview.tick(
      { [entityId]: { entity_id: entityId, state, attributes: { current_position } } },
      1,
    )
  try {
    receive('open', 50)
    expect(leaf.getLocalPosition().x).toBeCloseTo(poseDrivewayGate(source, 0.5)!.position.x, 5)
    receive('unavailable', 100)
    receive('opening')
    expect(leaf.getLocalPosition().x).toBeCloseTo(DRIVEWAY_GATE_TRAVEL / 2, 5)
    receive('open')
    expect(leaf.getLocalPosition().x).toBeCloseTo(DRIVEWAY_GATE_TRAVEL, 5)
    receive('closed')
    expect(leaf.getLocalPosition().x).toBeCloseTo(0, 5)
    expect(post.getLocalPosition()).toEqual(restPost)
  } finally {
    root.destroy()
  }
})
