import { expect, test } from 'bun:test'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { itemHasAuthoredSlots, itemMaterialSlot } from './material-slot'

test('models without named slots expose one opaque body without changing their materials', () => {
  const root = new Group(),
    material = new MeshStandardMaterial({ name: 'Leather', color: '#8a4422' })
  const mesh = new Mesh(new BoxGeometry(), material)
  root.add(mesh)
  expect(itemHasAuthoredSlots(root)).toBe(false)
  expect(itemMaterialSlot(material, true)).toBe('body')
  expect(mesh.material).toBe(material)
  expect(material.name).toBe('Leather')
  expect(material.color.getHexString()).toBe('8a4422')
  mesh.geometry.dispose()
  material.dispose()
})

test('authored slots keep their identity and fixed labels on slotted models remain unpaintable', () => {
  const root = new Group(),
    seat = new MeshStandardMaterial({ name: 'slot_Seat.001' }),
    label = new MeshStandardMaterial({ name: 'Fixed label' })
  const mesh = new Mesh(new BoxGeometry(), [seat, label])
  root.add(mesh)
  const body = !itemHasAuthoredSlots(root)
  expect(body).toBe(false)
  expect(itemMaterialSlot(seat, body)).toBe('seat')
  expect(itemMaterialSlot(label, body)).toBeNull()
  mesh.geometry.dispose()
  seat.dispose()
  label.dispose()
})

test('glass is preserved on unannotated furniture and cutout proxies never create paint slots', () => {
  const root = new Group(),
    glass = new MeshStandardMaterial({ name: 'glass', transparent: true, opacity: 0.3 }),
    cutout = new MeshStandardMaterial({ name: 'slot_fake' })
  const proxy = new Mesh(new BoxGeometry(), cutout)
  proxy.name = 'cutout'
  root.add(proxy)
  expect(itemHasAuthoredSlots(root)).toBe(false)
  expect(itemMaterialSlot(glass, true)).toBeNull()
  glass.name = 'Transparent top'
  expect(itemMaterialSlot(glass, true)).toBeNull()
  proxy.geometry.dispose()
  glass.dispose()
  cutout.dispose()
})
