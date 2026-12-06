import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { GraphNode } from 'playcanvas'
import { Box3, Group, type Object3D, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { coverAssetKind, HA3D_COVER_ASSETS } from './cover-assets'
import { ThreeCoverMotion } from './cover-presentation'
import { coverWidthPose, ThreeCoverWidth } from './cover-width'
import { prepareCoverWidths } from './v2/compiler-scene'
import { setEditorMeshTransform } from './v2/editor-renderer'

async function model(index: number) {
  const bytes = await readFile(
    new URL(`../../public${HA3D_COVER_ASSETS[index].src}`, import.meta.url),
  )
  return (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
  ).scene
}
const width = (part: Object3D) => new Box3().setFromObject(part).getSize(new Vector3()).x

test.each([
  0, 1, 2, 3,
])('cover %i keeps its physical profile and clearances while resizing and moving', async (index) => {
  const root = await model(index)
  const kind = coverAssetKind(HA3D_COVER_ASSETS[index].id)!
  const sizing = new ThreeCoverWidth(root, kind)
  const motion = new ThreeCoverMotion(root, kind)
  const exterior = index >= 2
  for (const scale of [0.25, 0.5, 1, 2, 4]) {
    root.scale.x = scale
    sizing.update(scale)
    for (const position of [0, 50, 100]) {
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
      expect(width(root)).toBeCloseTo(1.2 * scale)
      expect(width(root.getObjectByName('CoverBottom')!)).toBeCloseTo(
        1.2 * scale - (exterior ? 0.1 : 0.04),
      )
      if (exterior) {
        const left = root.getObjectByName('CoverGuideLeft')!,
          right = root.getObjectByName('CoverGuideRight')!
        expect(width(left)).toBeCloseTo(0.05)
        expect(width(right)).toBeCloseTo(0.05)
        expect(right.position.x * scale - left.position.x * scale).toBeCloseTo(1.2 * scale - 0.05)
      }
      if (index === 0)
        expect(width(root.getObjectByName('CoverFabric')!)).toBeCloseTo(1.2 * scale - 0.06)
    }
  }
  const before = root.getObjectByName('CoverBottom')!.scale.x
  motion.dispose()
  expect(root.getObjectByName('CoverBottom')!.scale.x).toBe(before)
  sizing.dispose()
  expect(root.getObjectByName('CoverBottom')!.scale.x).toBe(1)
})

test('compiler sizing matches live sizing without an HA binding and is repeatable', async () => {
  for (let i = 0; i < 4; i++) {
    const live = await model(i),
      compiled = await model(i)
    const kind = coverAssetKind(HA3D_COVER_ASSETS[i].id)!
    const sizing = new ThreeCoverWidth(live, kind)
    for (const scale of [2, 0.5, 1.7]) {
      sizing.update(scale)
      compiled.userData.pascalId = 'item_test'
      const project = {
        graph: {
          nodes: { item_test: { type: 'item', asset: HA3D_COVER_ASSETS[i], scale: [scale, 1, 1] } },
        },
      } as never
      prepareCoverWidths(compiled, project)
      prepareCoverWidths(compiled, project)
      live.traverse((part) => {
        if (!coverWidthPose(kind, part.name, scale)) return
        const match = compiled.getObjectByName(part.name)!
        expect(match.position.x).toBeCloseTo(part.position.x)
        expect(match.scale.x).toBeCloseTo(part.scale.x)
      })
    }
  }
})

test('size constraints cannot invert parts, mutate another instance or accept invalid scales', async () => {
  const a = await model(2),
    b = await model(2)
  const sizing = new ThreeCoverWidth(a, 'shutter')
  sizing.update(0.001)
  expect(a.getObjectByName('CoverGuideLeft')!.position.x).toBeLessThan(
    a.getObjectByName('CoverGuideRight')!.position.x,
  )
  expect(a.getObjectByName('CoverBottom')!.scale.x).toBeGreaterThan(0)
  expect(b.getObjectByName('CoverGuideLeft')!.scale.x).toBe(1)
  for (const invalid of [0, -1, NaN, Infinity])
    expect(coverWidthPose('shutter', 'CoverBottom', invalid)).toBeNull()
  a.clear()
  expect(sizing.ready).toBe(false)
})

test('the 3D editor preserves resized Venetian slats on all four wall orientations', async () => {
  const wall = new Group()
  const blind = await model(1)
  wall.add(blind)
  wall.position.set(3, 0.1, -2)
  const sizing = new ThreeCoverWidth(blind, 'venetian')
  const motion = new ThreeCoverMotion(blind, 'venetian')
  const slat = blind.getObjectByName('CoverSlat_08')!
  const parent = new GraphNode()
  const mesh = new GraphNode()
  parent.addChild(mesh)
  for (const heading of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
    wall.rotation.y = heading
    for (const [width, height] of [
      [1.7, 2.1],
      [0.8, 1.35],
    ] as const) {
      blind.scale.set(width, height, 1)
      sizing.update(width)
      for (const tilt of [0, 20, 75]) {
        motion.update(
          { entityId: 'cover.test', state: 'closed', attributes: { current_tilt_position: tilt } },
          1,
          0,
        )
        wall.updateMatrixWorld(true)
        setEditorMeshTransform(mesh, slat.matrixWorld)
        const rendered = mesh.getWorldTransform().data
        for (const [index, value] of slat.matrixWorld.elements.entries()) {
          expect(rendered[index]).toBeCloseTo(value, 6)
        }
        expect(rendered[1]).toBeCloseTo(0, 6)
      }
    }
  }
})
