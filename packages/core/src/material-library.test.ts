import { describe, expect, test } from 'bun:test'
import {
  getCatalogMaterialById,
  getLibraryMaterialIdFromRef,
  getMaterialPresetByRef,
  getSceneMaterialIdFromRef,
} from './material-library'

describe('material references', () => {
  test('rejects malformed runtime values instead of calling string methods', () => {
    const malformedRefs: unknown[] = [42, true, {}, []]

    for (const ref of malformedRefs) {
      expect(getLibraryMaterialIdFromRef(ref as string)).toBeNull()
      expect(getSceneMaterialIdFromRef(ref as string)).toBeNull()
    }
  })

  test.each([
    'ha3d-asphalt',
    'ha3d-basketweave',
    'ha3d-gravel',
  ])('provides an outdoor painting material with both maps for %s', (id) => {
    const material = getCatalogMaterialById(id)
    const preset = getMaterialPresetByRef(`library:${id}`)
    expect(material?.surfaces).toEqual(['floor', 'outdoor'])
    expect(preset?.maps.albedoMap).toBe(material?.previewThumbnailUrl)
    expect(preset?.maps.normalMap).toBe(`/material/ground/${id}/normal.png`)
  })
})
