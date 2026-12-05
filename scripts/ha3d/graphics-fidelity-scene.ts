import {
  BlockNode,
  BuildingNode,
  createBoxBlockTopology,
  LevelNode,
  SiteNode,
  SlabNode,
  WallNode,
} from '@pascal-app/core'
import { createEntityBinding } from '../../apps/editor/lib/ha3d/entity-binding'

const site = SiteNode.parse({ id: 'site_fidelity', children: ['building_fidelity'] })
const building = BuildingNode.parse({
  id: 'building_fidelity',
  parentId: site.id,
  children: ['level_fidelity'],
})
const level = LevelNode.parse({ id: 'level_fidelity', parentId: building.id, children: [] })
const nodes: any[] = [site, building, level]
const add = (node: any) => {
  nodes.push(node)
  level.children.push(node.id)
}
add(
  SlabNode.parse({
    id: 'slab_fidelity',
    parentId: level.id,
    polygon: [
      [0, 0],
      [8, 0],
      [8, 4],
      [0, 4],
    ],
    slots: { top: 'library:preset-white' },
  }),
)
for (const [i, start, end] of [
  [0, [0, 0], [8, 0]],
  [1, [0, 0], [0, 4]],
  [2, [8, 0], [8, 4]],
  [3, [0, 4], [8, 4]],
  [4, [4, 0], [4, 4]],
] as const)
  add(WallNode.parse({ id: `wall_fidelity_${i}`, parentId: level.id, start, end, height: 2.7 }))
const layout = [
  ['rgbw', 1, 1],
  ['cct', 3, 1],
  ['cct', 5, 1],
  ['extra_a', 1, 3],
  ['extra_b', 5, 3],
  ['extra_c', 7, 3],
] as const
const bindings = layout.map(([entity, x, z], i) => {
  const node = BlockNode.parse({
    id: `block_fidelity_${i}`,
    parentId: level.id,
    position: [x, 2.3, z],
    topology: createBoxBlockTopology(0.12, 0.12, 0.12),
  })
  add(node)
  return createEntityBinding({ nodeId: node.id, entityId: `light.${entity}` })
})
const states = Object.fromEntries(
  layout.map(([entity]) => {
    const id = `light.${entity}`
    return [
      id,
      {
        entity_id: id,
        state: 'off',
        attributes:
          entity === 'rgbw'
            ? {
                brightness: 255,
                color_mode: 'rgbw',
                rgb_color: [188, 204, 232],
                rgbw_color: [90, 106, 134, 98],
              }
            : {
                brightness: 204,
                color_mode: 'color_temp',
                color_temp_kelvin: 3690,
                rgb_color: [255, 198, 151],
              },
      },
    ]
  }),
)
states['sun.sun'] = {
  entity_id: 'sun.sun',
  state: 'below_horizon',
  attributes: { elevation: -15, azimuth: 120 },
} as any
const project = {
  schema_version: 1,
  id: 'fidelity',
  name: 'R1-TEST fidelity',
  revision: 1,
  created_at: '2026-10-10',
  updated_at: '2026-10-10',
  scene: { nodes: Object.fromEntries(nodes.map((n) => [n.id, n])), rootNodeIds: [site.id] },
  ha_config: { version: 1, bindings },
}
const probes = layout.flatMap(([, x, z], i) => [
  { id: `floor_${i}`, position: [x, 0.105, z + 0.3] },
  { id: `wall_${i}`, position: [x, 1.2, z < 2 ? 0.11 : 3.89] },
])
console.log(
  JSON.stringify({
    project,
    states,
    probes,
    quality: 'medium',
    cameraMode: 'perspective',
    initialPreset: 'Top',
    finalPreset: 'Iso',
    synthetic: true,
  }),
)
