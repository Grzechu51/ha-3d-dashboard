import { expect, test } from 'bun:test'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture, Vector3 } from '../../node_modules/three/build/three.module.js'
import { SiteNode } from '../../packages/core/src/schema/nodes/site'
import { importProject } from '../../apps/editor/lib/ha3d/v2/compiler-project'
import { buildManifest, completeExportNormals, completeExportTextureCoordinates, stripEditorProxies, validatePreparedGeometry } from '../../apps/editor/lib/ha3d/v2/compiler-scene'
import { normalizeLightInput } from './light-input'

function document() {
  const site = SiteNode.parse({})
  return { schema_version: 1, id: 'test', name: 'test', revision: 1,
    scene: { nodes: { [site.id]: site }, rootNodeIds: [site.id] },
    ha_config: { version: 1, bindings: [{ nodeId: 'missing', entityId: 'light.test', domain: 'light', enabled: true }] } }
}

test('import keeps input immutable and reports a missing binding without inventing geometry', () => {
  const source = document(), before = JSON.stringify(source)
  const imported = importProject(source)
  expect(imported.missingBindings).toHaveLength(1)
  expect(imported.config.bindings).toHaveLength(1)
  expect(JSON.stringify(source)).toBe(before)
  expect(Object.keys(imported.graph.nodes)).toHaveLength(1)
})

test('invalid version and malformed graph are rejected', () => {
  expect(() => importProject({ ...document(), schema_version: 2 })).toThrow('Unsupported')
  expect(() => importProject({ ...document(), scene: { nodes: null } })).toThrow()
})

test('Pascal graph import explicitly reports missing HA semantics', () => {
  expect(importProject(document().scene).warnings.join()).toContain('does not contain HA bindings')
})

test('manifest uses prepared world transforms for each physical emitter, preserving one HA entity across models', () => {
  const root = new Group()
  root.position.set(4, 0, -2); root.rotation.y = Math.PI / 2
  const a = new Group(), b = new Group()
  a.position.set(1, 2, 0); b.position.set(3, 2, 0)
  for (const [id, object] of [['a', a], ['b', b]] as const) { object.userData = { pascalId: id, kind: 'item' }; root.add(object) }
  const binding = (id: string) => ({ nodeId: id, entityId: 'light.shared', domain: 'light', enabled: true })
  const node = (id: string) => ({ id, type: 'item', parentId: null, asset: { interactive: { effects: [{ kind: 'light', offset: [0, 0.5, 0] }] } } })
  const project = { graph: { nodes: { a: node('a'), b: node('b') } }, config: { bindings: [binding('a'), binding('b')] }, identity: {}, missingBindings: [], warnings: [] } as any
  const manifest = buildManifest(root, project, 'hash')
  expect(manifest.emitters).toHaveLength(2)
  expect(manifest.emitters.map((source) => source.entityId)).toEqual(['light.shared', 'light.shared'])
  expect(new Vector3().fromArray(manifest.emitters[0].position).distanceTo(new Vector3(4, 2.5, -3))).toBeLessThan(1e-6)
  expect(new Set(manifest.emitters.map((source) => source.id)).size).toBe(2)
})

test('prepared geometry validation rejects broken attributes instead of silently repairing the comparison input', () => {
  const root = new Group(), geometry = new BoxGeometry()
  root.add(new Mesh(geometry, new MeshStandardMaterial()))
  expect(validatePreparedGeometry(root).triangles).toBe(12)
  geometry.getAttribute('position').setX(0, Number.NaN)
  expect(() => validatePreparedGeometry(root)).toThrow('Non-finite')
})

test('material slot arrays and existing UV2 survive validation', () => {
  const root = new Group(), geometry = new BoxGeometry()
  geometry.setAttribute('uv1', geometry.getAttribute('uv').clone())
  root.add(new Mesh(geometry, Array.from({ length: 6 }, () => new MeshStandardMaterial())))
  expect(validatePreparedGeometry(root).uv2Meshes).toBe(1)
  expect(geometry.groups).toHaveLength(6)
})

test('missing normals are generated once in an owned export geometry', () => {
  const original = new BoxGeometry()
  original.deleteAttribute('normal')
  const root = new Group(), mesh = new Mesh(original, new MeshStandardMaterial())
  root.add(mesh)
  expect(completeExportNormals(root)).toHaveLength(1)
  expect(original.getAttribute('normal')).toBeUndefined()
  expect(mesh.geometry.getAttribute('normal').count).toBe(original.getAttribute('position').count)
  expect(validatePreparedGeometry(root).meshes).toBe(1)
})

test('unresolved AO channel uses owned primary UV while required base texture UV rejects', () => {
  const geometry = new BoxGeometry(), material = new MeshStandardMaterial(), root = new Group()
  const ao = new Texture(); ao.channel = 2; material.aoMap = ao
  const mesh = new Mesh(geometry, material); root.add(mesh)
  expect(completeExportTextureCoordinates(root)).toHaveLength(1)
  expect(geometry.getAttribute('uv2')).toBeUndefined()
  expect(mesh.geometry.getAttribute('uv2').array).toEqual(geometry.getAttribute('uv').array)
  material.map = new Texture(); material.map.channel = 3
  expect(() => completeExportTextureCoordinates(root)).toThrow('Missing uv3')
})

test('RGBW white channel adds linear energy and brightness is applied once', () => {
  const rgb = normalizeLightInput({ brightness: 255, rgb_color: [20, 80, 255] })
  const rgbw = normalizeLightInput({ brightness: 255, rgbw_color: [20, 80, 255, 80] })
  expect(rgbw.color).not.toBe(rgb.color)
  expect(rgbw.brightness).toBeGreaterThan(rgb.brightness)
  expect(normalizeLightInput({ brightness: 0, rgbw_color: [255, 255, 255, 255] }).brightness).toBe(0)
})

test('editor proxies are excluded while invisible structural identities survive', () => {
  const root = new Group(), window = new Group(), cutout = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
  window.userData = { pascalId: 'window', kind: 'window' }
  cutout.name = 'cutout'; cutout.visible = false; window.add(cutout); root.add(window)
  const ceiling = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
  ceiling.userData = { pascalId: 'ceiling', kind: 'ceiling' }; ceiling.visible = false; root.add(ceiling)
  const wall = new Group(), collision = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
  wall.userData = { pascalId: 'wall', kind: 'wall' }; collision.name = 'collision-mesh'; collision.visible = false; wall.add(collision); root.add(wall)
  expect(stripEditorProxies(root)).toBe(2)
  expect(window.parent).toBe(root)
  expect(ceiling.parent).toBe(root)
  expect(cutout.parent).toBeNull()
  expect(collision.parent).toBeNull()
})
