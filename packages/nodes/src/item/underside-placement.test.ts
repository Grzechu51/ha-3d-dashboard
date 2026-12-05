import { beforeEach, expect, test } from 'bun:test'
import {
  type AnyNode,
  type AnyNodeId,
  ItemNode,
  LevelNode,
  nodeRegistry,
  type SceneApi,
  useLiveNodeOverrides,
  useScene,
} from '@pascal-app/core'
import { nodeLevelFrame, transformPoint } from '@pascal-app/core/procedural-items'
import { useEditor } from '@pascal-app/editor'
import { Box3 } from 'three'
import { cabinetDefinition, cabinetModuleDefinition } from '../cabinet/definition'
import { buildCabinetGeometry } from '../cabinet/geometry'
import { CabinetModuleNode, CabinetNode } from '../cabinet/schema'
import { cabinetSurfaceProvider } from '../cabinet/surfaces'
import { hostedChildUpdates } from '../shared/hosted-resize'
import { itemDefinition } from './definition'
import { itemFloorplanMoveTarget } from './floorplan-move'
import { undersidePlacement, undersidePlacementInPlan } from './underside-placement'

beforeEach(() => {
  for (const definition of [cabinetDefinition, cabinetModuleDefinition, itemDefinition])
    nodeRegistry._register(definition)
})

function fixture() {
  const level = LevelNode.parse({})
  const run = CabinetNode.parse({
    runTier: 'wall',
    parentId: level.id,
    position: [2, 1.5, -1],
    rotation: Math.PI / 3,
    withCountertop: false,
  })
  const module = CabinetModuleNode.parse({
    parentId: run.id,
    width: 0.6,
    depth: 0.32,
    showPlinth: false,
    withCountertop: false,
  })
  const item = ItemNode.parse({
    parentId: run.id,
    asset: {
      id: 'test-led',
      name: 'LED',
      category: 'lighting',
      src: '/led.glb',
      thumbnail: '/led.svg',
      attachTo: 'underside',
      dimensions: [0.5, 0.015, 0.025],
    },
  })
  run.children = [module.id, item.id]
  level.children = [run.id]
  const nodes = Object.fromEntries(
    [level, run, module, item].map((node) => [node.id, node]),
  ) as Record<AnyNodeId, AnyNode>
  const scene: Pick<SceneApi, 'get' | 'nodes'> = {
    get: <N = AnyNode>(id: AnyNodeId) => nodes[id] as N,
    nodes: () => nodes,
  }
  return { level, run, module, item, scene, nodes }
}

test('under-cabinet placement seats the scaled model top on the actual bottom board', () => {
  const f = fixture()
  const surfaces = cabinetSurfaceProvider.surfaces!(f.run, { scene: f.scene })
  expect(surfaces).toHaveLength(1)
  const surface = surfaces[0]!
  expect(surface.normal).toEqual([0, -1, 0])
  const geometry = buildCabinetGeometry(
    f.module,
    { parent: f.run, resolve: f.scene.get, children: [], siblings: [] },
    'rendered',
    false,
  )
  const bottom = geometry.getObjectByName('cabinet-bottom')!
  expect(bottom).toBeDefined()
  geometry.updateMatrixWorld(true)
  const bounds = new Box3().setFromObject(bottom)
  expect(surface.position[1]).toBeCloseTo(bounds.min.y + f.module.position[1])
  const pose = undersidePlacement(f.run, f.item, [0, 0, 0.05], 0, f.scene)!
  expect(pose.parentId).toBe(f.run.id)
  expect(pose.position[1] + f.item.asset.dimensions[1]).toBeCloseTo(surface.position[1])
  const taller = { ...f.item, scale: [1, 3, 1] as [number, number, number] }
  expect(undersidePlacement(f.run, taller, [0, 0, 0.05], 0, f.scene)!.position[1]).toBeCloseTo(
    -0.045,
  )
})

test('oversized, rotated, off-board, missing-board and non-wall-cabinet drops are refused', () => {
  const f = fixture()
  expect(
    undersidePlacement(f.run, { ...f.item, scale: [2, 1, 1] }, [0, 0, 0], 0, f.scene),
  ).toBeNull()
  expect(undersidePlacement(f.run, f.item, [0, 0, 0], Math.PI / 2, f.scene)).toBeNull()
  expect(undersidePlacement(f.run, f.item, [2, 0, 0], 0, f.scene)).toBeNull()
  f.nodes[f.module.id] = { ...f.module, withBottomPanel: false }
  expect(undersidePlacement(f.run, f.item, [0, 0, 0], 0, f.scene)).toBeNull()
  f.nodes[f.module.id] = { ...f.module, withBottomPanel: true }
  expect(
    undersidePlacement({ ...f.run, runTier: 'base' }, f.item, [0, 0, 0], 0, f.scene),
  ).toBeNull()
})

test('2D acquisition composes a rotated elevated host without registered meshes and matches 3D storage', () => {
  const f = fixture()
  const direct = undersidePlacement(f.run, f.item, [0, 0, 0.05], 0, f.scene)!
  f.nodes[f.item.id] = { ...f.item, ...direct }
  const point = transformPoint(nodeLevelFrame(f.run.id, f.scene.nodes()), direct.position)
  const plan = undersidePlacementInPlan(
    f.scene.get(f.item.id)!,
    [point[0], point[2]],
    f.level.id,
    f.scene,
  )!
  expect(plan.parentId).toBe(direct.parentId)
  plan.position.forEach((value, axis) => {
    expect(value).toBeCloseTo(direct.position[axis]!)
  })
  expect(undersidePlacementInPlan(f.item, [100, 100], f.level.id, f.scene)).toBeNull()
})

test('cabinet edits carry underside children and refuse removing or shrinking their occupied board', () => {
  const f = fixture()
  const pose = undersidePlacement(f.run, f.item, [0, 0, 0.05], 0, f.scene)!
  f.nodes[f.item.id] = { ...f.item, ...pose }
  const before = f.scene.nodes()
  const policy = {
    host: (node: AnyNode) => node.type === 'cabinet',
    child: (node: AnyNode) => node.type === 'item',
  }
  const raised = {
    ...before,
    [f.module.id]: { ...f.module, position: [0, 0.2, 0] },
  } as typeof before
  const carried = hostedChildUpdates(before, raised, policy)!
  expect(carried).toHaveLength(1)
  expect((carried[0]![1] as ItemNode).position[1]).toBeCloseTo(0.185)
  expect(
    hostedChildUpdates(
      before,
      { ...before, [f.module.id]: { ...f.module, withBottomPanel: false } },
      policy,
    ),
  ).toBeNull()
  expect(
    hostedChildUpdates(before, { ...before, [f.module.id]: { ...f.module, width: 0.3 } }, policy),
  ).toBeNull()
})

test('plan rotation applies before a draft exists and overrides its previous preview orientation', () => {
  const f = fixture()
  delete f.nodes[f.item.id]
  const point = transformPoint(nodeLevelFrame(f.run.id, f.nodes), [0, 0, 0.05])
  const angle = Math.PI / 4
  const pose = undersidePlacementInPlan(
    f.item,
    [point[0], point[2]],
    f.level.id,
    f.scene,
    undefined,
    angle,
  )!
  expect(pose).not.toBeNull()
  expect(pose.rotation[1]).toBeCloseTo(angle - f.run.rotation)
  f.nodes[f.item.id] = { ...f.item, ...pose, rotation: [0, 0, 0] }
  const next = undersidePlacementInPlan(
    f.item,
    [point[0], point[2]],
    f.level.id,
    f.scene,
    undefined,
    angle,
  )!
  expect(next.rotation[1]).toBeCloseTo(pose.rotation[1])
})

test('plan move preserves mounting and authored metadata while clearing the draft flag on commit', () => {
  const f = fixture()
  const previous = useScene.getState()
  const snapModes = useEditor.getState().snappingModeByContext
  const raf = globalThis.requestAnimationFrame
  const cancelRaf = globalThis.cancelAnimationFrame
  globalThis.requestAnimationFrame = () => 1
  globalThis.cancelAnimationFrame = () => {}
  const pose = undersidePlacement(f.run, f.item, [0, 0, 0.05], 0, f.scene)!
  const item = { ...f.item, ...pose, metadata: { label: 'authored', isTransient: true } }
  f.nodes[item.id] = item
  useScene.setState({ nodes: f.nodes, rootNodeIds: [f.level.id] })
  useEditor.setState({
    snappingModeByContext: Object.fromEntries(
      Object.keys(snapModes).map((context) => [context, 'off']),
    ) as typeof snapModes,
  })
  try {
    const point = transformPoint(nodeLevelFrame(item.id, f.nodes), [0, 0, 0])
    const session = itemFloorplanMoveTarget({ node: item, nodes: f.nodes })
    const modifiers = { shiftKey: false, altKey: false, ctrlKey: false, metaKey: false }
    session.apply({ planPoint: [point[0], point[2]], modifiers })
    session.apply({ planPoint: [point[0] + 0.03, point[2]], modifiers })
    expect(session.canCommit()).toBe(true)
    session.commit!()
    const saved = useScene.getState().nodes[item.id] as ItemNode
    expect(saved.parentId).toBe(f.run.id)
    expect(saved.position[1]).toBeCloseTo(pose.position[1])
    expect(saved.position).not.toEqual(pose.position)
    expect(saved.rotation).toEqual(pose.rotation)
    expect(saved.metadata).toEqual({ label: 'authored' })
  } finally {
    useLiveNodeOverrides.getState().clearAll()
    useScene.setState({ nodes: previous.nodes, rootNodeIds: previous.rootNodeIds })
    useEditor.setState({ snappingModeByContext: snapModes })
    globalThis.requestAnimationFrame = raf
    globalThis.cancelAnimationFrame = cancelRaf
  }
})
