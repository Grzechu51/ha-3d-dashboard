import { expect, test } from 'bun:test'
import * as pc from 'playcanvas'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import type { PreviewManifest } from './artifact'
import { buildManifest } from './compiler-scene'
import { applyStylizedMaterials } from './stylized'
import { extractSurfaces } from './surface-response'

test('live registry and exported identities produce the same room and lamp semantics without mutating the graph', () => {
  const root = new Group()
  root.position.set(3, 0, 5)
  const room = new Group()
  room.userData = { pascalId: 'room', kind: 'zone' }
  const lamp = new Mesh(new BoxGeometry(), new MeshBasicMaterial())
  lamp.position.set(2, 2, 1)
  lamp.userData = { pascalId: 'lamp', kind: 'item' }
  root.add(room, lamp)
  const project = {
    graph: {
      nodes: {
        room: {
          id: 'room',
          type: 'zone',
          parentId: null,
          polygon: [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
          ],
        },
        lamp: {
          id: 'lamp',
          type: 'item',
          parentId: null,
          asset: { interactive: { effects: [{ kind: 'light', offset: [0, -0.2, 0] }] } },
        },
      },
    },
    config: {
      bindings: [{ enabled: true, domain: 'light', nodeId: 'lamp', entityId: 'light.test' }],
    },
    identity: { id: 'test', revision: 1 },
    missingBindings: [],
    warnings: [],
  } as unknown as Parameters<typeof buildManifest>[1]
  const before = JSON.stringify(project)
  const exported = buildManifest(root, project, 'hash')
  room.userData = {}
  lamp.userData = {}
  const live = buildManifest(
    root,
    project,
    'hash',
    new Map([
      ['room', room],
      ['lamp', lamp],
    ]),
  )
  expect(live).toEqual(exported)
  expect(live.emitters[0].position).toEqual([5, 1.8, 6])
  expect(JSON.stringify(project)).toBe(before)
  expect(lamp.userData).toEqual({})
})

const manifest = {
  objects: [
    { id: 'wall', type: 'wall', authoredVisible: true },
    { id: 'slab', type: 'slab', authoredVisible: true },
  ],
  rooms: [],
  emitters: [],
  bounds: { min: [0, 0, 0], max: [2, 2, 2] },
} as unknown as PreviewManifest

function component(id: string, instances: pc.MeshInstance[]) {
  const entity = new pc.GraphNode(id)
  for (const instance of instances) instance.node = entity
  return { entity, meshInstances: instances }
}

test('Dashboard and Edit share matte palette and shader chunks instead of keeping authored photographic textures', () => {
  const device = new pc.NullGraphicsDevice({ width: 8, height: 8 } as HTMLCanvasElement)
  const mesh = new pc.Mesh(device)
  mesh.setPositions([0, 0, 0, 1, 0, 0, 0, 1, 0])
  mesh.update()
  const source = new pc.StandardMaterial()
  source.diffuse.set(0.8, 0.1, 0.1)
  source.diffuseMap = new pc.Texture(device, { width: 1, height: 1 })
  const a = new pc.MeshInstance(mesh, source)
  const b = new pc.MeshInstance(mesh, source)
  const rootA = { findComponents: () => [component('wall', [a])] } as unknown as pc.Entity
  const rootB = { findComponents: () => [component('wall', [b])] } as unknown as pc.Entity
  const dashboard = applyStylizedMaterials(rootA, manifest)
  const editor = applyStylizedMaterials(rootB, manifest)
  const material = a.material as pc.StandardMaterial
  expect(material.diffuse).toEqual((b.material as pc.StandardMaterial).diffuse)
  expect(material.diffuse.toString()).toBe(new pc.Color().fromString('#f0e8da').toString())
  expect(material.diffuseMap).toBeNull()
  expect(material.getShaderChunks(pc.SHADERLANGUAGE_GLSL).get('lightDiffuseLambertPS')).toBe(
    (b.material as pc.StandardMaterial)
      .getShaderChunks(pc.SHADERLANGUAGE_GLSL)
      .get('lightDiffuseLambertPS'),
  )
  expect(source.diffuseMap).not.toBeNull()
  expect(source.diffuse.r).toBe(0.8)
  a.destroy()
  b.destroy()
  dashboard.dispose()
  editor.dispose()
  source.diffuseMap.destroy()
  source.destroy()
  device.destroy()
})

test('live material ranges contribute each floor triangle once to Dashboard light response', () => {
  const device = new pc.NullGraphicsDevice({ width: 8, height: 8 } as HTMLCanvasElement)
  const mesh = new pc.Mesh(device)
  mesh.setPositions([0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1])
  mesh.setIndices([0, 1, 2, 3, 4, 5])
  mesh.update()
  const material = new pc.StandardMaterial()
  const a = new pc.MeshInstance(mesh, material)
  const b = new pc.MeshInstance(mesh, material)
  const root = { findComponents: () => [component('slab', [a, b])] } as unknown as pc.Entity
  expect(extractSurfaces(root, manifest).floors.length).toBe(4)
  const ranges = new Map([
    [a, { start: 0, count: 3 }],
    [b, { start: 3, count: 3 }],
  ])
  expect(extractSurfaces(root, manifest, ranges).floors.length).toBe(2)
  a.destroy()
  b.destroy()
  material.destroy()
  device.destroy()
})
