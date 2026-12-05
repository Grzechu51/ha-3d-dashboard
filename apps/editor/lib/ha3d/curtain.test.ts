import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import * as pc from 'playcanvas'
import {
  Box3,
  FrontSide,
  type Mesh,
  MeshStandardMaterial,
  type Object3D,
  Raycaster,
  Vector3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HA3D_COVER_ASSETS } from './cover-assets'
import { ThreeCoverMotion } from './cover-presentation'
import { ThreeCoverWidth } from './cover-width'
import { createEntityBinding } from './entity-binding'
import { prepareCoverWidths } from './v2/compiler-scene'
import { PreviewCovers } from './v2/covers'
import { EditorMaterials } from './v2/editor-materials'

const asset = HA3D_COVER_ASSETS.find((asset) => asset.id === 'ha3d-curtain')!
const curtains = HA3D_COVER_ASSETS.filter((asset) =>
  ['ha3d-curtain', 'ha3d-sheer-curtain'].includes(asset.id),
)
async function load(selected = asset) {
  const bytes = await readFile(new URL(`../../public${selected.src}`, import.meta.url))
  return (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
  ).scene
}
const bounds = (object: Object3D) => new Box3().setFromObject(object)
function graph(source: Object3D): pc.Entity {
  const target = new pc.Entity(source.name)
  target.setLocalPosition(...source.position.toArray())
  target.setLocalScale(...source.scale.toArray())
  target.setLocalRotation(...source.quaternion.toArray())
  for (const child of source.children) target.addChild(graph(child))
  return target
}

test.each(
  curtains,
)('$name gathers symmetrically at both ends without changing its height, folds or rail, including resized instances', async (selected) => {
  const root = await load(selected)
  const width = new ThreeCoverWidth(root, 'curtain'),
    motion = new ThreeCoverMotion(root, 'curtain')
  const left = root.getObjectByName('CoverCurtainLeft')!,
    right = root.getObjectByName('CoverCurtainRight')!
  const rail = root.getObjectByName('CoverHousing')!,
    railPosition = rail.position.clone()
  const authoredLeft = left.scale.clone()
  const fabricGeometry = (left as Mesh).geometry
  const positions = Array.from(fabricGeometry.getAttribute('position').array)
  for (const scale of [0.25, 0.5, 1, 2]) {
    root.scale.set(scale, 1.25, 1)
    width.update(scale)
    const span = 2.4 * scale - 0.08
    let previousOpening = -1
    for (const position of [0, 25, 50, 75, 100]) {
      motion.update(
        {
          entityId: 'cover.test',
          state: 'open',
          attributes: { current_position: position, current_tilt_position: 100 },
        },
        1,
        0,
      )
      root.updateMatrixWorld(true)
      const a = bounds(left),
        b = bounds(right)
      const size = a.getSize(new Vector3())
      expect(a.min.x).toBeCloseTo(-span / 2)
      expect(b.max.x).toBeCloseTo(span / 2)
      expect(size.x).toBeCloseTo((span / 2) * (1 - (0.84 * position) / 100))
      expect(a.max.x).toBeCloseTo(-b.min.x)
      expect(size.y).toBeCloseTo(2.32 * 1.25)
      expect(size.z).toBeCloseTo(selected.id === 'ha3d-sheer-curtain' ? 0.062 : 0.102, 4)
      expect(b.min.x - a.max.x).toBeGreaterThan(previousOpening)
      previousOpening = b.min.x - a.max.x
      expect(rail.position).toEqual(railPosition)
      expect(rail.scale.toArray()).toEqual([1, 1, 1])
      expect(Array.from(fabricGeometry.getAttribute('position').array)).toEqual(positions)
    }
  }
  motion.dispose()
  expect(left.scale).toEqual(authoredLeft)
  width.dispose()
})

test.each(
  curtains,
)('$name width is prepared identically for the compiler and stays independent of horizontal motion', async (selected) => {
  const live = await load(selected),
    compiled = await load(selected)
  const width = new ThreeCoverWidth(live, 'curtain'),
    motion = new ThreeCoverMotion(live, 'curtain')
  compiled.userData.pascalId = 'item_curtain'
  for (const scale of [2, 0.5, 1.5, 0.001]) {
    width.update(scale)
    prepareCoverWidths(compiled, {
      graph: { nodes: { item_curtain: { type: 'item', asset: selected, scale: [scale, 1, 1] } } },
    } as never)
    motion.update(
      { entityId: 'cover.test', state: 'open', attributes: { current_position: 75 } },
      1,
      0,
    )
    for (const side of ['Left', 'Right']) {
      const a = live.getObjectByName(`CoverCurtainSpan${side}`)!,
        b = compiled.getObjectByName(a.name)!
      expect(a.position.toArray()).toEqual(b.position.toArray())
      expect(a.scale.toArray()).toEqual(b.scale.toArray())
      expect(a.scale.x).toBeGreaterThan(0)
    }
    expect(live.getObjectByName('CoverCurtainSpanLeft')!.position.x).toBeLessThan(0)
    expect(live.getObjectByName('CoverCurtainSpanRight')!.position.x).toBeGreaterThan(0)
  }
})

test.each(
  curtains,
)('$name agrees in Edit and Dashboard, unknown freezes it, and another curtain stays unbound', async (selected) => {
  const source = await load(selected),
    other = await load(selected)
  new ThreeCoverWidth(source, 'curtain').update(1.7)
  source.name = 'item_curtain'
  source.position.set(2, 1, -3)
  source.rotation.y = 0.7
  source.scale.set(1.7, 0.9, 1.4)
  const target = graph(source),
    second = graph(other),
    root = new pc.Entity('scene')
  second.name = 'item_other'
  root.addChild(target)
  root.addChild(second)
  const preview = new PreviewCovers(
    root,
    {
      objects: [source.name, second.name].map((id) => ({
        id,
        type: 'item',
        authoredVisible: true,
        cover: 'curtain',
      })),
    } as never,
    [
      createEntityBinding({
        nodeId: source.name,
        entityId: 'cover.test',
        coverMotion: { axis: 'y', openOffsetMeters: 900, durationMs: 0 },
      }),
    ],
  )
  const motion = new ThreeCoverMotion(source, 'curtain')
  for (const state of [
    { state: 'closed', attributes: { current_position: 0 } },
    { state: 'open', attributes: { current_position: 50 } },
    { state: 'open', attributes: { current_position: 100 } },
    { state: 'unavailable', attributes: { current_position: 0 } },
    { state: 'opening', attributes: {} },
    { state: 'open', attributes: { current_tilt_position: 0 } },
    { state: 'closed', attributes: {} },
  ]) {
    motion.update({ entityId: 'cover.test', ...state }, 1, 0)
    preview.updateStates({ 'cover.test': { entity_id: 'cover.test', ...state } })
    preview.tick(1)
    for (const side of ['Left', 'Right']) {
      const a = source.getObjectByName(`CoverCurtain${side}`)!,
        b = target.findByName(a.name)!
      const scale = b.getLocalScale(),
        pos = b.getLocalPosition()
      expect([scale.x, scale.y, scale.z]).toEqual(a.scale.toArray())
      expect([pos.x, pos.y, pos.z]).toEqual(a.position.toArray())
      expect(second.findByName(a.name)!.getLocalScale().x).toBe(1)
    }
    if (state.state === 'unavailable' || state.state === 'opening')
      expect(motion.animation.open).toBe(1)
    expect(source.position.toArray()).toEqual([2, 1, -3])
    expect(source.scale.toArray()).toEqual([1.7, 0.9, 1.4])
  }
  expect((source.getObjectByName('CoverCurtainLeft') as Mesh).material).toHaveProperty(
    'side',
    FrontSide,
  )
  root.destroy()
})

test.each(
  curtains,
)('painted $name fabric stays visible and pickable from both sides of both panels', async (selected) => {
  const root = await load(selected)
  const paint = new MeshStandardMaterial({ color: '#008080', side: FrontSide })
  for (const side of ['Left', 'Right']) {
    const part = root.getObjectByName(`CoverCurtain${side}`) as Mesh
    part.material = paint
    root.updateMatrixWorld(true)
    const x = (side === 'Left' ? -1 : 1) * 0.5
    for (const z of [-1, 1]) {
      const ray = new Raycaster(new Vector3(x, 1, z), new Vector3(0, 0, -z))
      expect(ray.intersectObject(part).length).toBeGreaterThan(0)
    }
  }
  paint.dispose()
})

test('sheer fabric retains its authored alpha in the PlayCanvas editor, including highlights, while the rail stays opaque', async () => {
  const root = await load(curtains.find((asset) => asset.id === 'ha3d-sheer-curtain')!)
  const materials = new EditorMaterials({} as pc.GraphicsDevice)
  materials.begin()
  for (const side of ['Left', 'Right']) {
    const fabric = (root.getObjectByName(`CoverCurtain${side}`) as Mesh)
      .material as MeshStandardMaterial
    expect(fabric.opacity).toBeCloseTo(0.3)
    expect(fabric.transparent).toBe(true)
    expect(fabric.depthWrite).toBe(false)
    for (const highlight of [null, 'selected', 'hovered'] as const) {
      const converted = materials.get(fabric, highlight, false) as pc.StandardMaterial
      expect(converted.opacity).toBeCloseTo(0.3)
      expect(converted.blendType).toBe(pc.BLEND_NORMAL)
      expect(converted.depthWrite).toBe(false)
    }
  }
  const rail = (root.getObjectByName('CoverHousing') as Mesh).material as MeshStandardMaterial
  expect(rail.opacity).toBe(1)
  expect(rail.transparent).toBe(false)
  materials.dispose()
})
