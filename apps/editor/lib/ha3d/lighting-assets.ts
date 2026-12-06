import type { AssetInput } from '@pascal-app/core'

const directory = '/ha3d-assets/v1'

export const HA3D_LED_PATHS: Record<string, [number, number, number][]> = {
  'ha3d-led-under-cabinet': [
    [-0.48, 0, 0],
    [0.48, 0, 0],
  ],
  'ha3d-led-strip': [
    [-0.49, 0, 0],
    [0.49, 0, 0],
  ],
  'ha3d-led-corner': [
    [-0.97, 0, 0],
    [0, 0, 0],
    [0, 0, 0.97],
  ],
  'ha3d-led-recessed': [
    [-0.49, 0, 0],
    [0.49, 0, 0],
  ],
}

function fixture(
  id: string,
  file: string,
  name: string,
  dimensions: [number, number, number],
  attachTo: 'wall-side' | 'ceiling' | 'underside' | undefined,
  offset: [number, number, number],
  recessed = false,
): AssetInput {
  return {
    id,
    category: 'furniture',
    name,
    src: `${directory}/${file}.glb`,
    thumbnail: `${directory}/${file}.svg?v=2`,
    dimensions,
    attachTo,
    ...(recessed ? { recessed: true } : {}),
    offset: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    source: 'library',
    tags: [
      'lighting',
      attachTo === 'underside'
        ? 'under-cabinet'
        : attachTo === 'ceiling'
          ? 'ceiling'
          : attachTo
            ? 'wall'
            : 'floor',
      'ha3d',
      'soft-premium',
    ],
    functionTags: ['lighting', 'furniture'],
    interactive: {
      controls: [
        { kind: 'toggle', default: false },
        { kind: 'slider', label: 'Intensity', min: 0, max: 100, unit: '%', default: 100 },
      ],
      effects: [{ kind: 'light', color: '#ffffff', intensityRange: [0, 2], distance: 6, offset }],
    },
  }
}

export const HA3D_LIGHTING_ASSETS: AssetInput[] = [
  fixture(
    'ha3d-led-strip',
    'led-strip',
    'LED Strip',
    [1.2, 0.025, 0.045],
    'ceiling',
    [0, 0.002, 0],
  ),
  fixture(
    'ha3d-wall-sconce',
    'wall-sconce',
    'Wall Sconce',
    [0.18, 0.28, 0.12],
    'wall-side',
    [0, 0.14, 0.14],
  ),
  fixture(
    'ha3d-wall-up-down',
    'wall-up-down',
    'Wall Sconce Up / Down',
    [0.12, 0.26, 0.13],
    'wall-side',
    [0, 0.13, 0.15],
  ),
  fixture(
    'recessed-light',
    'downlight',
    'Downlight',
    [0.18, 0.06, 0.18],
    'ceiling',
    [0, -0.025, 0],
    true,
  ),
  fixture(
    'ha3d-ceiling-flush',
    'ceiling-flush',
    'Ceiling Flush Light',
    [0.4, 0.065, 0.4],
    'ceiling',
    [0, -0.015, 0],
  ),
  fixture('ceiling-lamp', 'pendant', 'Pendant Light', [0.3, 0.75, 0.3], 'ceiling', [0, -0.02, 0]),
  fixture(
    'ha3d-pendant-globe',
    'pendant-globe',
    'Globe Pendant',
    [0.27, 0.738, 0.27],
    'ceiling',
    [0, -0.02, 0],
  ),
  fixture(
    'ha3d-pendant-linear',
    'pendant-linear',
    'Linear Pendant',
    [1.04, 0.55, 0.088],
    'ceiling',
    [0, -0.02, 0],
  ),
  fixture(
    'ha3d-pendant-trio',
    'pendant-trio',
    'Three-light Pendant',
    [0.84, 0.845, 0.22],
    'ceiling',
    [0, -0.02, 0],
  ),
  fixture(
    'ha3d-ceiling-spot',
    'ceiling-spot',
    'Ceiling Spot',
    [0.16, 0.24, 0.16],
    'ceiling',
    [0, -0.02, 0],
  ),
  fixture(
    'ha3d-floor-lamp',
    'floor-lamp',
    'Floor Lamp',
    [0.36, 1.55, 0.36],
    undefined,
    [0, 1.3, 0],
  ),
  fixture(
    'ha3d-led-corner',
    'led-corner',
    'Corner LED',
    [1.2, 0.025, 1.2],
    'ceiling',
    [0.5775, 0.002, -0.5775],
  ),
  fixture(
    'ha3d-led-recessed',
    'led-recessed',
    'Recessed LED',
    [1.2, 0.06, 0.06],
    'ceiling',
    [0, -0.0115, 0],
    true,
  ),
  fixture(
    'ha3d-outdoor-bollard',
    'outdoor-bollard',
    'Outdoor Bollard',
    [0.18, 0.8, 0.18],
    undefined,
    [0, 0.685, 0],
  ),
  fixture(
    'ha3d-outdoor-wall',
    'outdoor-wall',
    'Outdoor Wall Light',
    [0.2, 0.3, 0.1],
    'wall-side',
    [0, 0.15, 0.12],
  ),
  fixture(
    'ha3d-led-under-cabinet',
    'led-under-cabinet',
    'Under Cabinet LED',
    [0.5, 0.015, 0.025],
    'underside',
    [0, 0.0015, 0],
  ),
]
