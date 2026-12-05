import { expect, test } from 'bun:test'
import {
  createSceneApi,
  getEffectiveNode,
  getScaledDimensions,
  ItemNode,
  useLiveNodeOverrides,
  useScene,
} from '@pascal-app/core'
import { itemDefinition } from './definition'
import {
  buildResizableItemFloorplan,
  itemResizeAffordance,
  itemResizeHandles,
  resizeItem,
} from './resize'

globalThis.requestAnimationFrame ??= () => 1
globalThis.cancelAnimationFrame ??= () => {}

const item = (attachTo?: 'wall' | 'wall-side' | 'ceiling' | 'underside') =>
  ItemNode.parse({
    position: [2, 3, 4],
    rotation: [0, 0.8, 0],
    scale: [1.5, 0.8, 2],
    asset: {
      id: 'arbitrary-library-model',
      name: 'Model',
      category: 'furniture',
      src: '/model.glb',
      thumbnail: '',
      dimensions: [1.2, 1.7, 0.2],
      attachTo,
    },
  })

test('every catalog attachment exposes width, height and depth through the registered handle path', () => {
  for (const attachTo of [undefined, 'wall', 'wall-side', 'ceiling', 'underside'] as const) {
    const node = item(attachTo)
    const all =
      typeof itemDefinition.handles === 'function'
        ? itemDefinition.handles(node)
        : itemDefinition.handles!
    const handles = all.filter((h) => h.kind === 'linear-resize')
    expect(handles.map((h) => h.axis)).toEqual(['x', 'y', 'z'])
    for (const handle of handles) {
      expect(handle.placement.position(node, createSceneApi(useScene)).every(Number.isFinite)).toBe(
        true,
      )
    }
  }
})

test('axis resize keeps the anchor, other dimensions, host, rotation and authored asset intact', () => {
  const node = item('wall-side')
  for (const [axis, index] of [
    ['x', 0],
    ['y', 1],
    ['z', 2],
  ] as const) {
    const patch = resizeItem(node, axis, 2.4)
    const next = ItemNode.parse({ ...node, ...patch })
    expect(getScaledDimensions(next)[index]).toBeCloseTo(2.4)
    for (let i = 0; i < 3; i++) if (i !== index) expect(next.scale[i]).toBe(node.scale[i])
    expect(next.position).toEqual(node.position)
    expect(next.rotation).toEqual(node.rotation)
    expect(next.asset).toEqual(node.asset)
    expect(patch.position).toBeUndefined()
  }
  expect(resizeItem(node, 'x', NaN)).toEqual({})
  expect(resizeItem(node, 'x', -1).scale![0]).toBeGreaterThan(0)
})

test('plan resize matches the 3D scalar, previews without persistence and commits as one undo step', () => {
  const node = item()
  useScene.getState().setScene({ [node.id]: node }, [node.id])
  useScene.temporal.getState().clear()
  const direction: [number, number] = [Math.cos(0.8), -Math.sin(0.8)]
  const start: [number, number] = [2, 4]
  const session = itemResizeAffordance.start({
    node,
    nodes: { [node.id]: node },
    initialPlanPoint: start,
    gridSnapStep: 0.1,
    payload: { axis: 'x', planAxis: direction },
  })
  session.apply({
    planPoint: [2 + direction[0] * 0.3, 4 + direction[1] * 0.3],
    modifiers: { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false },
  })
  const handle = itemResizeHandles(node)[0]
  const expected = handle.apply(node, handle.currentValue(node) + 0.6, createSceneApi(useScene))
  expect(getEffectiveNode(node).scale[0]).toBeCloseTo(expected.scale![0])
  expect(useScene.getState().nodes[node.id]).toEqual(node)
  session.commit!()
  expect(useScene.getState().nodes[node.id].scale[0]).toBeCloseTo(expected.scale![0])
  expect(useLiveNodeOverrides.getState().get(node.id)).toBeUndefined()
  useScene.temporal.getState().undo()
  expect(useScene.getState().nodes[node.id]).toEqual(node)
})

test('plan view exposes the same horizontal axes and omits the vertical height axis', () => {
  const node = item()
  const shape = buildResizableItemFloorplan(node, {
    resolve: () => undefined,
    viewState: { selected: true },
  } as never)!
  expect(shape.kind).toBe('group')
  const arrows = shape.kind === 'group' ? shape.children.filter((c) => c.kind === 'move-arrow') : []
  expect(arrows).toHaveLength(2)
  expect(arrows.map((a) => (a as any).payload.axis)).toEqual(['x', 'z'])
})
