import {
  BlockNode,
  BuildingNode,
  CeilingNode,
  createBoxBlockTopology,
  LevelNode,
  SiteNode,
  SlabNode,
  WallNode,
  WindowNode,
} from '@pascal-app/core'
import { createEntityBinding } from '../../apps/editor/lib/ha3d/entity-binding'
import { DEFAULT_SOLAR_LOCATION, solarPosition } from '../../apps/editor/lib/ha3d/solar-time'

const site = SiteNode.parse({
  id: 'site_solar',
  polygon: {
    type: 'polygon',
    points: [
      [-8, -8],
      [20, -8],
      [20, 12],
      [-8, 12],
    ],
  },
  children: ['building_solar'],
})
const building = BuildingNode.parse({
  id: 'building_solar',
  parentId: site.id,
  children: ['level_solar'],
})
const level = LevelNode.parse({ id: 'level_solar', parentId: building.id, children: [] })
const nodes: any[] = [site, building, level]
const add = (node: any) => {
  nodes.push(node)
  level.children.push(node.id)
  return node
}
add(
  SlabNode.parse({
    id: 'slab_solar',
    parentId: level.id,
    polygon: [
      [0, 0],
      [12, 0],
      [12, 4],
      [0, 4],
    ],
    slots: { top: 'library:preset-white' },
  }),
)
for (const [i, start, end] of [
  [0, [0, 0], [12, 0]],
  [1, [0, 4], [12, 4]],
  [2, [0, 0], [0, 4]],
  [3, [4, 0], [4, 4]],
  [4, [8, 0], [8, 4]],
  [5, [12, 0], [12, 4]],
] as const)
  add(
    WallNode.parse({
      id: `wall_solar_${i}`,
      parentId: level.id,
      start,
      end,
      height: 2.7,
      slots: { interior: 'library:preset-white', exterior: 'library:preset-white' },
    }),
  )
for (let i = 0; i < 3; i++)
  add(
    CeilingNode.parse({
      id: `ceiling_solar_${i}`,
      parentId: level.id,
      height: 2.7,
      visible: false,
      polygon: [
        [i * 4, 0],
        [i * 4 + 4, 0],
        [i * 4 + 4, 4],
        [i * 4, 4],
      ],
    }),
  )
const wall = nodes.find((n) => n.id === 'wall_solar_1')
const window = WindowNode.parse({
  id: 'window_solar',
  parentId: wall.id,
  wallId: wall.id,
  position: [6, 1.5, 0],
  width: 2.5,
  height: 1.8,
  columnRatios: [1],
  sill: false,
})
nodes.push(window)
wall.children.push(window.id)
const lamp = add(
  BlockNode.parse({
    id: 'block_solar_lamp',
    parentId: level.id,
    position: [10, 2.2, 2],
    topology: createBoxBlockTopology(0.12, 0.12, 0.12),
  }),
)
add(
  BlockNode.parse({
    id: 'block_solar_outside',
    parentId: level.id,
    position: [14, 1.5, 2],
    topology: createBoxBlockTopology(1, 3, 1),
  }),
)
const epochMs = Date.parse('2026-06-21T10:00Z')
const position = solarPosition(
  epochMs,
  DEFAULT_SOLAR_LOCATION.latitude,
  DEFAULT_SOLAR_LOCATION.longitude,
)
console.log(
  JSON.stringify({
    project: {
      schema_version: 1,
      id: 'solar',
      name: 'R1-Lighting B solar reference',
      revision: 1,
      created_at: '2026-10-11',
      updated_at: '2026-10-11',
      scene: { nodes: Object.fromEntries(nodes.map((n) => [n.id, n])), rootNodeIds: [site.id] },
      ha_config: {
        version: 1,
        bindings: [createEntityBinding({ nodeId: lamp.id, entityId: 'light.solar_reference' })],
      },
    },
    states: {
      'sun.sun': { entity_id: 'sun.sun', state: 'above_horizon', attributes: position },
      'light.solar_reference': {
        entity_id: 'light.solar_reference',
        state: 'on',
        attributes: { brightness: 204, color_mode: 'color_temp', color_temp_kelvin: 3690 },
      },
    },
    solar: {
      epochMs,
      config: { latitude: 52.2297, longitude: 21.0122, time_zone: 'Europe/Warsaw' },
      cases: {
        'Winter 08:00': '2026-01-15T07:00Z',
        'Summer 08:00': '2026-06-21T06:00Z',
        'Summer noon': '2026-06-21T10:00Z',
        Sunset: '2026-06-21T18:55Z',
        Night: '2026-06-21T22:00Z',
      },
    },
    probes: [
      { id: 'closed', position: [2, 0.105, 2] },
      { id: 'window_near', position: [6, 0.105, 3.2] },
      { id: 'window_far', position: [6, 0.105, 1.2] },
      { id: 'lamp', position: [10, 0.105, 2.4] },
      { id: 'outside', position: [14, 0.01, -1] },
    ],
    quality: 'medium',
    cameraMode: 'perspective',
    initialPreset: 'Top',
    finalPreset: 'Top',
    synthetic: true,
  }),
)
