import { expect, test } from 'bun:test'
import * as pc from 'playcanvas'
import type { PreviewManifest } from './artifact'
import { authoredColorObjects } from './authored-colors'
import { applyStylizedMaterials } from './stylized'

test('explicit scene and library finishes take precedence without rewriting project data', () => {
  const nodes = {
    wall: { slots: { interior: 'scene:custom' } },
    floor: { materialPreset: 'wood' },
    blank: { slots: {} },
    item: { material: { properties: { color: '#ff0000' } } },
  }
  const before = JSON.stringify(nodes)
  expect([...authoredColorObjects(nodes)]).toEqual(['wall', 'floor', 'item'])
  expect(authoredColorObjects(undefined).size).toBe(0)
  expect(JSON.stringify(nodes)).toBe(before)
})

test('window, door and furniture colors survive repeated Soft and Architectural presentation updates', () => {
  const device = new pc.NullGraphicsDevice({ width: 8, height: 8 } as HTMLCanvasElement)
  const mesh = new pc.Mesh(device)
  mesh.setPositions([0, 0, 0, 1, 0, 0, 0, 1, 0])
  mesh.update()
  const originals: pc.StandardMaterial[] = [],
    instances: pc.MeshInstance[] = []
  const entries = ['window', 'door', 'item'].map((type, i) => {
    const original = new pc.StandardMaterial()
    original.diffuse.fromString(['#ff0000', '#243dff', '#ae32f4'][i])
    originals.push(original)
    const instance = new pc.MeshInstance(mesh, original, new pc.GraphNode(type))
    instances.push(instance)
    return { entity: instance.node, meshInstances: [instance] }
  })
  const manifest = {
    objects: ['window', 'door', 'item'].map((type) => ({ id: type, type, authoredVisible: true })),
    rooms: [],
    emitters: [],
  } as unknown as PreviewManifest
  const style = applyStylizedMaterials(
    { findComponents: () => entries } as unknown as pc.Entity,
    manifest,
  )
  for (const name of ['Soft', 'Architectural', 'Soft'] as const) {
    style.style(name)
    instances.forEach((instance, i) => {
      expect((instance.material as pc.StandardMaterial).diffuse).toEqual(originals[i].diffuse)
    })
  }
  instances.forEach((instance, i) => {
    expect(instance.material).not.toBe(originals[i])
    instance.destroy()
  })
  style.dispose()
  originals.forEach((m) => {
    m.destroy()
  })
  device.destroy()
})

test('painted wall and floor colors override the default palette while unpainted surfaces keep Soft Premium', () => {
  const device = new pc.NullGraphicsDevice({ width: 8, height: 8 } as HTMLCanvasElement)
  const mesh = new pc.Mesh(device)
  mesh.setPositions([0, 0, 0, 0, 0, 1, 1, 0, 0])
  mesh.update()
  const original = new pc.StandardMaterial()
  original.diffuse.fromString('#e32b57')
  const instances = ['wall', 'floor', 'plain'].map(
    (id) => new pc.MeshInstance(mesh, original, new pc.GraphNode(id)),
  )
  const manifest = {
    objects: [
      { id: 'wall', type: 'wall' },
      { id: 'floor', type: 'slab' },
      { id: 'plain', type: 'wall' },
    ],
    rooms: [
      {
        polygon: [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      },
    ],
    emitters: [],
  } as unknown as PreviewManifest
  const root = {
    findComponents: () => instances.map((i) => ({ entity: i.node, meshInstances: [i] })),
  } as unknown as pc.Entity
  const style = applyStylizedMaterials(root, manifest, new Set(['wall', 'floor']))
  for (const name of ['Soft', 'Architectural', 'Soft'] as const) {
    style.style(name)
    expect((instances[0].material as pc.StandardMaterial).diffuse).toEqual(original.diffuse)
    expect((instances[1].material as pc.StandardMaterial).diffuse).toEqual(original.diffuse)
  }
  expect((instances[2].material as pc.StandardMaterial).diffuse.toString()).toBe(
    new pc.Color().fromString('#f0e8da').toString(),
  )
  instances.forEach((i) => {
    i.destroy()
  })
  style.dispose()
  original.destroy()
  device.destroy()
})
