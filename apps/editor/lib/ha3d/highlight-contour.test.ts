import { expect, test } from 'bun:test'
import { BoxGeometry, Group, LinearFilter, Mesh, MeshBasicMaterial, NearestFilter } from 'three'
import {
  createHa3dObjectMask,
  createHa3dSilhouetteMask,
  getHa3dSilhouetteSize,
  isHa3dHighlightVisible,
} from './highlight-contour'

test('a multi-part lamp or furniture shares one logical ID mask, borrowed geometry and no raycast', () => {
  const root = new Group()
  const geometry = new BoxGeometry()
  const sourceMaterial = new MeshBasicMaterial()
  for (let i = 0; i < 8; i++) root.add(new Mesh(geometry, sourceMaterial))
  const mask = createHa3dObjectMask(root, 257, true)
  expect(mask.entries).toHaveLength(8)
  const materials = new Set(mask.entries.map((entry) => entry.proxy.material))
  expect(materials.size).toBe(1)
  for (const { source, proxy } of mask.entries) {
    expect(proxy.geometry).toBe(source.geometry)
    expect(proxy.material).not.toBe(source.material)
    expect(proxy.castShadow).toBe(false)
    const intersections: unknown[] = []
    proxy.raycast({} as never, intersections as never)
    expect(intersections).toHaveLength(0)
  }
  root.visible = false
  expect(isHa3dHighlightVisible(mask.entries[0]!.source)).toBe(false)
  root.visible = true
  expect(isHa3dHighlightVisible(mask.entries[0]!.source)).toBe(true)
  mask.dispose()
  expect(geometry.getAttribute('position').count).toBe(24)
  geometry.dispose()
  sourceMaterial.dispose()
})

test('silhouette resolution follows renderer DPR with a bounded target and CSS-size contours', () => {
  expect(getHa3dSilhouetteSize(1024, 712, 2, 2048)).toEqual([2048, 1424])
  expect(getHa3dSilhouetteSize(1024, 712, 1.5, 1536)).toEqual([1536, 1068])
  expect(getHa3dSilhouetteSize(1024, 712, 0.85, 1024)).toEqual([1024, 712])
  expect(getHa3dSilhouetteSize(3840, 2160, 2, 2048)).toEqual([2048, 1152])
  expect(getHa3dSilhouetteSize(0, 0, 2, 2048)).toEqual([1, 1])
})

test('logical IDs stay discrete while coverage is filtered for overlay compositing through walls', () => {
  const mask = createHa3dSilhouetteMask()
  expect(mask.quad.material.depthTest).toBe(false)
  expect(mask.quad.material.depthWrite).toBe(false)
  expect(mask.quad.material.toneMapped).toBe(false)
  expect(mask.quad.material.fragmentNode).toBeDefined()
  expect(mask.scene.children).toHaveLength(0)
  expect(mask.target.texture.magFilter).toBe(NearestFilter)
  expect(mask.coverage.texture.magFilter).toBe(LinearFilter)
  expect(mask.coverage.depthBuffer).toBe(false)
  expect(mask.coverageQuad.material.transparent).toBe(false)
  let disposed = false
  mask.target.addEventListener('dispose', () => {
    disposed = true
  })
  mask.dispose()
  expect(disposed).toBe(true)
})
