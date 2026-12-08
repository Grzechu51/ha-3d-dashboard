import { getCatalogMaterialById } from '@pascal-app/core'

export const BUILD_SURFACES = [
  { label: 'Brick pavers', material: 'flooring-agedbrick', thickness: 0.06, side: '#765d50' },
  { label: 'Stone path', material: 'flooring-tile79', thickness: 0.05, side: '#787771' },
  { label: 'Concrete paving', material: 'concrete-plate', thickness: 0.1, side: '#99958e' },
  { label: 'Timber deck', material: 'wood-woodplank48', thickness: 0.08, side: '#73563f' },
  { label: 'Basketweave pavers', material: 'ha3d-basketweave', thickness: 0.06, side: '#785c48' },
  { label: 'Gravel path', material: 'ha3d-gravel', thickness: 0.05, side: '#726a59' },
  { label: 'Asphalt driveway', material: 'ha3d-asphalt', thickness: 0.08, side: '#343638' },
].map((surface) => ({
  ...surface,
  iconSrc: getCatalogMaterialById(surface.material)?.previewThumbnailUrl ?? '/icons/floor.webp',
  defaults: {
    name: surface.label,
    elevation: surface.thickness,
    thickness: surface.thickness,
    fillToTerrain: true,
    slots: { surface: `library:${surface.material}`, side: surface.side },
  },
}))
