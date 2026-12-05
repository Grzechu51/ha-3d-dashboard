import { expect, test } from 'bun:test'
import type * as pc from 'playcanvas'
import { MeshBasicMaterial, MeshStandardMaterial, Texture } from 'three'
import { EditorMaterials } from './editor-materials'

test('matte source surfaces retain roughness rather than turning glossy', () => {
  const materials = new EditorMaterials({} as pc.GraphicsDevice)
  const source = new MeshStandardMaterial({ roughness: 0.9, metalness: 0.2, color: '#918378' })
  materials.begin()
  const converted = materials.get(source) as pc.StandardMaterial
  expect(converted.glossInvert ? 1 - converted.gloss : converted.gloss).toBeCloseTo(0.1)
  expect(converted.metalness).toBe(0.2)
  expect(source.roughness).toBe(0.9)
  materials.dispose()
})

test('highlights own their materials and transparency changes survive the next frame', () => {
  const materials = new EditorMaterials({} as pc.GraphicsDevice)
  const source = new MeshStandardMaterial({ color: '#807050', opacity: 0.35, transparent: true })
  const original = source.color.getHex()
  materials.begin()
  const normal = materials.get(source) as pc.StandardMaterial
  const selected = materials.get(source, 'selected') as pc.StandardMaterial
  expect(selected).not.toBe(normal)
  expect(selected.emissive.r).toBeGreaterThan(normal.emissive.r)
  expect(source.color.getHex()).toBe(original)
  source.opacity = 0.1
  materials.begin()
  expect((materials.get(source) as pc.StandardMaterial).opacity).toBe(0.1)
  materials.sweep()
  materials.dispose()
})

test('tool helper materials remain unlit and retain their alpha', () => {
  const materials = new EditorMaterials({} as pc.GraphicsDevice)
  materials.begin()
  const source = new MeshBasicMaterial({
    color: '#ff0000',
    transparent: true,
    opacity: 0.4,
    depthTest: false,
  })
  const helper = materials.get(source) as pc.StandardMaterial
  expect(helper.useLighting).toBe(false)
  expect(helper.emissive.r).toBe(1)
  expect(helper.opacity).toBe(0.4)
  expect(helper.depthTest).toBe(false)
  materials.dispose()
})

test('cutaway walls use a transparent stipple shader and keep independent highlight variants', () => {
  const materials = new EditorMaterials({} as pc.GraphicsDevice)
  const source = new MeshStandardMaterial({
    color: '#eee9e2',
    transparent: true,
    depthWrite: false,
  })
  source.userData.pascalCutaway = true
  materials.begin()
  const normal = materials.get(source)
  const selected = materials.get(source, 'selected')
  expect(normal.constructor.name).toBe('ShaderMaterial')
  expect(normal.depthWrite).toBe(false)
  expect(selected).not.toBe(normal)
  expect(source.opacity).toBe(1)
  materials.dispose()
})

test('Soft Premium input carries source color and glass alpha without uploading authored textures', () => {
  const materials = new EditorMaterials({} as pc.GraphicsDevice)
  const source = new MeshStandardMaterial({ color: '#678480', transparent: true, opacity: 0.3 })
  source.map = new Texture({ width: 1, height: 1 })
  materials.begin()
  const converted = materials.get(source, null, false) as pc.StandardMaterial
  expect(converted.diffuseMap).toBeNull()
  expect(converted.opacity).toBe(0.3)
  expect(converted.diffuse.r).toBeCloseTo(0x67 / 255)
  expect(source.map).not.toBeNull()
  materials.dispose()
})
