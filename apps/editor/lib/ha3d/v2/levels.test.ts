import { expect, test } from 'bun:test'
import * as pc from 'playcanvas'
import type { PreviewManifest } from './artifact'
import { createPreviewHighlightMask } from './highlights'
import { PreviewLevels } from './levels'
import { extractSurfaces } from './surface-response'

function fixture() {
  const device = new pc.NullGraphicsDevice({ width: 8, height: 8 } as HTMLCanvasElement)
  const mesh = new pc.Mesh(device)
  mesh.setPositions([-1, 0, -1, -1, 0, 1, 1, 0, -1])
  mesh.update()
  const material = new pc.StandardMaterial()
  const component = (name: string, y: number, enabled = true, parent?: pc.GraphNode) => {
    const entity = new pc.GraphNode(name)
    if (parent) parent.addChild(entity)
    Object.defineProperty(entity, 'enabled', { value: true, writable: true })
    entity.setLocalPosition(0, y, 0)
    const instance = new pc.MeshInstance(mesh, material, entity)
    return {
      entity,
      enabled,
      meshInstances: [instance],
      layers: [pc.LAYERID_WORLD],
    } as unknown as pc.RenderComponent
  }
  const lower = component('lowerFloor', 0),
    upper = component('upperFloor', 3),
    hidden = component('hidden', 3, false),
    global = component('terrain', -2),
    nested = component('lamp mesh', 0, true, new pc.GraphNode('lamp'))
  const components = [lower, upper, hidden, global, nested]
  const root = { findComponents: () => components } as unknown as pc.Entity
  const manifest = {
    objects: [
      { id: 'site', type: 'site', parentId: null, authoredVisible: true },
      { id: 'building', type: 'building', parentId: 'site', authoredVisible: true },
      { id: 'lower', type: 'level', parentId: 'building', authoredVisible: true },
      { id: 'upper', type: 'level', parentId: 'building', authoredVisible: true },
      { id: 'lowerFloor', type: 'slab', parentId: 'lower', authoredVisible: true },
      { id: 'upperFloor', type: 'slab', parentId: 'upper', authoredVisible: true },
      { id: 'hidden', type: 'slab', parentId: 'upper', authoredVisible: false },
      { id: 'lamp', type: 'item', parentId: 'upper', authoredVisible: true },
      { id: 'terrain', type: 'site', parentId: 'site', authoredVisible: true },
    ],
    bounds: { min: [-2, -2, -2], max: [2, 6, 2] },
    rooms: [],
    emitters: [],
  } as unknown as PreviewManifest
  return {
    root,
    manifest,
    lower,
    upper,
    global,
    hidden,
    nested,
    dispose() {
      for (const c of components) for (const instance of c.meshInstances) instance.destroy()
      material.destroy()
      device.destroy()
    },
  }
}

test('floor isolation follows authored parents even when imported meshes are flat and nested models keep their owner', () => {
  const f = fixture(),
    before = JSON.stringify(f.manifest)
  try {
    const levels = new PreviewLevels(f.root, f.manifest)
    expect(levels.select('lower')).toBe('lower')
    expect(f.lower.enabled).toBe(true)
    expect(f.upper.enabled).toBe(false)
    expect(f.nested.enabled).toBe(false)
    expect(f.global.enabled).toBe(true)
    expect(levels.includes('lamp')).toBe(false)
    expect(levels.bounds()).toEqual({ min: [-1, 0, -1], max: [1, 0, 1] })
    levels.select('upper')
    expect(f.lower.enabled).toBe(false)
    expect(f.upper.enabled).toBe(true)
    expect(f.nested.enabled).toBe(true)
    expect(f.hidden.enabled).toBe(false)
    levels.select(null)
    expect(f.lower.enabled).toBe(true)
    expect(f.upper.enabled).toBe(true)
    expect(f.hidden.enabled).toBe(false)
    expect(levels.bounds()).toBeNull()
    expect(JSON.stringify(f.manifest)).toBe(before)
  } finally {
    f.dispose()
  }
})

test('a removed level falls back to All and malformed parent cycles do not hang the view', () => {
  const f = fixture()
  try {
    f.manifest.objects.push({ id: 'cycle', parentId: 'cycle', type: 'item', authoredVisible: true })
    const levels = new PreviewLevels(f.root, f.manifest)
    levels.select('upper')
    expect(levels.select('deleted')).toBeNull()
    expect(f.lower.enabled).toBe(true)
    expect(f.upper.enabled).toBe(true)
  } finally {
    f.dispose()
  }
})

test('selected-floor framing follows transformed room bounds rather than site terrain', () => {
  const f = fixture()
  try {
    f.manifest.rooms = [
      {
        levelId: 'upper',
        polygon: [
          [0, 0],
          [4, 0],
          [4, 4],
          [0, 4],
        ],
        matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 3, 20, 1],
      },
    ]
    const levels = new PreviewLevels(f.root, f.manifest)
    levels.select('upper')
    expect(levels.bounds()).toEqual({ min: [10, 3, 20], max: [14, 5.5, 24] })
  } finally {
    f.dispose()
  }
})

test('floor isolation hides the same logical highlight meshes without changing source picking flags', () => {
  const f = fixture()
  const levels = new PreviewLevels(f.root, f.manifest)
  const mask = createPreviewHighlightMask([f.nested], new Set(['lamp']))
  try {
    levels.select('lower')
    mask.sync([pc.LAYERID_WORLD], 'lamp')
    expect(mask.entries[0].proxy.visible).toBe(false)
    expect(f.nested.meshInstances[0].pick).toBe(true)
    levels.select('upper')
    mask.sync([pc.LAYERID_WORLD], null)
    expect(mask.entries[0].proxy.visible).toBe(true)
  } finally {
    mask.dispose()
    f.dispose()
  }
})

test('hidden upper floors stop covering labels while physical light occlusion stays complete', () => {
  const f = fixture()
  try {
    const levels = new PreviewLevels(f.root, f.manifest)
    levels.select('lower')
    const physical = extractSurfaces(f.root, f.manifest)
    const visible = extractSurfaces(f.root, f.manifest, undefined, true)
    expect(physical.occlusion.blocked([-0.5, 5, -0.5], [-0.5, 1, -0.5])).toBe(true)
    expect(visible.occlusion.blocked([-0.5, 5, -0.5], [-0.5, 1, -0.5])).toBe(false)
    expect(visible.floors.length).toBe(1)
    expect(physical.floors.length).toBe(2)
    levels.select(null)
    expect(extractSurfaces(f.root, f.manifest, undefined, true).floors.length).toBe(2)
  } finally {
    f.dispose()
  }
})
