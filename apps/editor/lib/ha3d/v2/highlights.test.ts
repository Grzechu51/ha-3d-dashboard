import { expect, test } from 'bun:test'
import * as pc from 'playcanvas'
import { createEntityBinding } from '../entity-binding'
import type { PreviewManifest } from './artifact'
import { createPreviewHighlightMask } from './highlights'
import { previewBindings } from './interaction'

function component(name: string, count = 1, parent?: pc.Entity) {
  const entity = { name, parent, enabled: true } as pc.Entity
  const material = new pc.StandardMaterial()
  const mesh = new pc.Mesh(undefined as unknown as pc.GraphicsDevice)
  const meshInstances = Array.from(
    { length: count },
    () => new pc.MeshInstance(mesh, material, new pc.GraphNode()),
  )
  return { entity, meshInstances, enabled: true, layers: [pc.LAYERID_WORLD] } as pc.RenderComponent
}

test('V1 logical silhouettes: one ID across lamp parts, distinct adjacent objects, stronger selection, no source material or picking changes', () => {
  const lamp = component('lamp', 3),
    other = component('other'),
    unbound = component('wall')
  const mask = createPreviewHighlightMask([lamp, other, unbound], new Set(['lamp', 'other']))
  expect(mask.entries).toHaveLength(4)
  mask.sync([pc.LAYERID_WORLD], 'lamp')
  const first = mask.entries[0]
  for (const entry of mask.entries.slice(0, 3)) {
    expect(entry.color).toBe(first.color)
    expect(entry.color[2]).toBe(1)
    expect(entry.proxy.mesh).toBe(entry.source.mesh)
    expect(entry.proxy.node).toBe(entry.source.node)
    expect(entry.proxy.material).not.toBe(entry.source.material)
    expect(entry.source.material).toBe(lamp.meshInstances[0].material)
    expect(entry.source.pick).toBe(true)
    expect(entry.proxy.pick).toBe(false)
    expect(entry.proxy.castShadow).toBe(false)
  }
  expect(mask.entries[3].color[0]).not.toBe(first.color[0])
  expect(mask.entries[3].color[2]).toBe(0)
  mask.sync([pc.LAYERID_WORLD], 'other')
  expect(first.color[2]).toBe(0)
  expect(mask.entries[3].color[2]).toBe(1)
  mask.dispose()
  expect(lamp.meshInstances[0].mesh).not.toBeNull()
  expect(lamp.meshInstances[0].material).toBeDefined()
  for (const c of [lamp, other, unbound]) {
    const material = c.meshInstances[0].material
    for (const instance of c.meshInstances) instance.destroy()
    material.destroy()
  }
})

test('disabled/hidden/cutaway meshes do not leak highlights; nested geometry keeps its binding owner', () => {
  const lamp = component('lamp'),
    child = component('lamp mesh', 1, lamp.entity)
  const mask = createPreviewHighlightMask([child], new Set(['lamp']))
  mask.sync([pc.LAYERID_WORLD], null)
  expect(mask.entries[0].objectId).toBe('lamp')
  expect(mask.entries[0].proxy.visible).toBe(true)
  child.enabled = false
  mask.sync([pc.LAYERID_WORLD], null)
  expect(mask.entries[0].proxy.visible).toBe(false)
  child.enabled = true
  child.entity.enabled = false
  mask.sync([pc.LAYERID_WORLD], null)
  expect(mask.entries[0].proxy.visible).toBe(false)
  child.entity.enabled = true
  child.layers = [99]
  mask.sync([pc.LAYERID_WORLD], null)
  expect(mask.entries[0].proxy.visible).toBe(false)
  child.layers = [pc.LAYERID_WORLD]
  child.meshInstances[0].visible = false
  mask.sync([pc.LAYERID_WORLD], null)
  expect(mask.entries[0].proxy.visible).toBe(false)
  mask.dispose()
  for (const c of [lamp, child]) {
    const m = c.meshInstances[0]
    const material = m.material
    m.destroy()
    material.destroy()
  }
})

test('Highlights uses enabled authored objects across HA domains; entity state is independent of membership', () => {
  const manifest = {
    objects: [
      { id: 'lamp', authoredVisible: true },
      { id: 'blind', authoredVisible: true },
      { id: 'disabled', authoredVisible: true },
      { id: 'hidden', authoredVisible: false },
    ],
  } as PreviewManifest
  const bindings = [
    createEntityBinding({ nodeId: 'lamp', entityId: 'light.test' }),
    createEntityBinding({ nodeId: 'lamp', entityId: 'switch.test' }),
    createEntityBinding({ nodeId: 'blind', entityId: 'input_number.blind' }),
    createEntityBinding({ nodeId: 'disabled', entityId: 'light.disabled', enabled: false }),
    createEntityBinding({ nodeId: 'hidden', entityId: 'light.hidden' }),
  ]
  expect([...previewBindings(manifest, bindings).keys()]).toEqual(['lamp', 'blind'])
})
