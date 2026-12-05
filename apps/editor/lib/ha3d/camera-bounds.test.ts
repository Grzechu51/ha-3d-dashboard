import { afterEach, beforeEach, expect, test } from 'bun:test'
import {
  BlockNode,
  BuildingNode,
  LevelNode,
  SiteNode,
  SlabNode,
  sceneRegistry,
  useScene,
} from '@pascal-app/core'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Object3D, Vector3 } from 'three'
import { resolveHa3dSceneCameraBounds, resolveHa3dSceneCameraBoundsDetail } from './camera-bounds'

const site = SiteNode.parse({ id: 'site_bounds', children: ['building_bounds'] })
const building = BuildingNode.parse({
  id: 'building_bounds',
  parentId: site.id,
  children: ['level_ground', 'level_upper'],
  position: [10, 2, -5],
  rotation: [0, Math.PI / 2, 0],
})
const ground = LevelNode.parse({ id: 'level_ground', parentId: building.id, level: 0, height: 3 })
const upper = LevelNode.parse({ id: 'level_upper', parentId: building.id, level: 1 })
let originalScene: ReturnType<typeof useScene.getState>
let originalNodes: Map<string, Object3D>
let originalTypes: Record<string, string[]>
let meshes: Mesh[]

function mesh(width: number, height: number, depth: number) {
  const object = new Mesh(new BoxGeometry(width, height, depth), new MeshBasicMaterial())
  meshes.push(object)
  return object
}

beforeEach(() => {
  originalScene = useScene.getState()
  originalNodes = new Map(sceneRegistry.nodes)
  originalTypes = Object.fromEntries(
    Object.keys(sceneRegistry.byType).map((kind) => [kind, [...sceneRegistry.byType[kind]!]]),
  )
  meshes = []
  sceneRegistry.clear()
  const root = new Group()
  root.position.fromArray(building.position)
  root.rotation.set(...building.rotation)
  sceneRegistry.nodes.set(building.id, root)
  const nodes = { [site.id]: site, [building.id]: building, [ground.id]: ground, [upper.id]: upper }
  for (const [node, y] of [
    [ground, 300],
    [upper, -120],
  ] as const) {
    const level = new Group()
    level.position.y = y
    root.add(level)
    const slab = SlabNode.parse({
      id: `slab_${node.id}`,
      parentId: node.id,
      polygon: [
        [-3, -2],
        [3, -2],
        [3, 2],
        [-3, 2],
      ],
    })
    const geometry = mesh(6, 2, 4)
    geometry.position.y = 1
    level.add(geometry)
    const collision = mesh(2000, 2000, 2000)
    collision.visible = false
    geometry.add(collision)
    const decoration = BlockNode.parse({ id: `block_${node.id}`, parentId: node.id })
    const imported = mesh(500, 1, 500)
    imported.position.x = 400
    level.add(imported)
    Object.assign(nodes, { [slab.id]: slab, [decoration.id]: decoration })
    sceneRegistry.nodes.set(slab.id, geometry)
    sceneRegistry.nodes.set(decoration.id, imported)
    sceneRegistry.nodes.set(node.id, level)
  }
  sceneRegistry.nodes.set(site.id, mesh(2000, 1, 2000))
  useScene.setState({ nodes })
})

afterEach(() => {
  sceneRegistry.clear()
  for (const [id, object] of originalNodes) sceneRegistry.nodes.set(id, object)
  for (const [kind, ids] of Object.entries(originalTypes))
    for (const id of ids) sceneRegistry.byType[kind]!.add(id)
  useScene.setState(originalScene, true)
  for (const object of meshes) {
    object.geometry.dispose()
    ;(object.material as MeshBasicMaterial).dispose()
  }
})

test('semantic building structure excludes terrain, imported decoration and invisible collision proxies', () => {
  const detail = resolveHa3dSceneCameraBoundsDetail(null, 'stacked')
  expect(detail.source).toBe('building-structure')
  expect(detail.contributors).toHaveLength(2)
  const size = detail.bounds!.getSize(new Vector3())
  expect(size.x).toBeCloseTo(4)
  expect(size.y).toBeCloseTo(5)
  expect(size.z).toBeCloseTo(6)
  expect(detail.bounds!.getCenter(new Vector3()).toArray()).toEqual([10, 4.5, -5])
})

test('rapid solo switches preserve translated and rotated building world transforms', () => {
  expect(
    resolveHa3dSceneCameraBounds(upper.id, 'solo')!.getCenter(new Vector3()).toArray(),
  ).toEqual([10, 6, -5])
  expect(
    resolveHa3dSceneCameraBounds(ground.id, 'solo')!.getCenter(new Vector3()).toArray(),
  ).toEqual([10, 3, -5])
})

test('missing or empty structure never frames Site and does not use an unfiltered building group', () => {
  sceneRegistry.nodes.clear()
  sceneRegistry.nodes.set(site.id, mesh(2000, 1, 2000))
  expect(resolveHa3dSceneCameraBounds(null, 'stacked')).toBeNull()
})
