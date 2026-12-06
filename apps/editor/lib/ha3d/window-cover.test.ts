import { expect, test } from 'bun:test'
import { useScene, WallNode, WindowNode } from '@pascal-app/core'
import { coverWindowId, HA3D_COVER_ASSETS } from './cover-assets'
import { fitWindowCover, syncWindowCoverSizes } from './window-cover'

test('fitting a window covering sets its wall-local position and preserves the existing device', () => {
  const wall = WallNode.parse({ start: [0, 0], end: [0, -6], thickness: 0.3 })
  const window = WindowNode.parse({
    parentId: wall.id,
    position: [2, 1.5, 0],
    width: 1.8,
    height: 1.3,
    side: 'back',
  })
  const blind = HA3D_COVER_ASSETS.find(({ id }) => id === 'ha3d-venetian-blind')!
  const fitted = fitWindowCover(window, wall, blind)
  expect(fitted.parentId).toBe(wall.id)
  expect(fitted.position[0]).toBe(2)
  expect(fitted.position[1]).toBeCloseTo(0.82)
  expect(fitted.position[2]).toBeCloseTo(-0.15)
  expect(fitted.rotation[1]).toBe(Math.PI)
  expect(fitted.asset.dimensions[0] * fitted.scale[0]).toBeCloseTo(1.84)
  expect(coverWindowId(fitted)).toBe(window.id)
  const shutter = HA3D_COVER_ASSETS.find(({ id }) => id === 'ha3d-roller-shutter')!
  const refitted = fitWindowCover(window, wall, shutter, { ...fitted, name: 'Living room' })
  expect(refitted.id).toBe(fitted.id)
  expect(refitted.name).toBe('Living room')
  expect(refitted.position[2]).toBeCloseTo(0.15)
  expect(refitted.rotation[1]).toBe(0)
})

test('resizing a linked window resizes its covering in the same undo step', () => {
  const wall = WallNode.parse({ start: [0, 0], end: [0, -6], thickness: 0.3 })
  const window = WindowNode.parse({
    parentId: wall.id,
    position: [2, 1.5, 0],
    width: 1.8,
    height: 1.3,
    side: 'back',
  })
  const asset = HA3D_COVER_ASSETS.find(({ id }) => id === 'ha3d-venetian-blind')!
  const linked = {
    ...fitWindowCover(window, wall, asset, undefined, 'exterior'),
    name: 'Living room',
  }
  const independent = { ...fitWindowCover(window, wall, asset), metadata: {} }
  const initial = useScene.getState()
  const history = useScene.temporal.getState()
  const savedHistory = { pastStates: history.pastStates, futureStates: history.futureStates }
  const { requestAnimationFrame, cancelAnimationFrame } = globalThis
  globalThis.requestAnimationFrame = () => 1
  globalThis.cancelAnimationFrame = () => {}
  useScene.setState({
    nodes: {
      [wall.id]: { ...wall, children: [window.id, linked.id, independent.id] },
      [window.id]: window,
      [linked.id]: linked,
      [independent.id]: independent,
    },
    readOnly: false,
  })
  history.clear()
  const stop = syncWindowCoverSizes(useScene)
  try {
    useScene.getState().updateNode(window.id, { width: 2.4, height: 1.8 })
    const updated = useScene.getState().nodes[linked.id]
    if (updated?.type !== 'item') throw new Error('Missing linked cover')

    expect(updated.asset.dimensions[0] * updated.scale[0]).toBeCloseTo(2.44)
    expect(updated.asset.dimensions[1] * updated.scale[1]).toBeCloseTo(1.86)
    expect(updated.position[1]).toBeCloseTo(0.57)
    expect(updated.position[2]).toBe(linked.position[2])
    expect(updated.name).toBe(linked.name)
    expect(coverWindowId(updated)).toBe(window.id)
    expect(useScene.getState().nodes[independent.id]).toBe(independent)
    expect(useScene.temporal.getState().pastStates).toHaveLength(1)
    history.undo()
    expect(useScene.getState().nodes[linked.id]).toEqual(linked)
    expect(useScene.getState().nodes[window.id]).toEqual(window)
    history.redo()
    expect(useScene.getState().nodes[linked.id]).toEqual(updated)
  } finally {
    stop()
    useScene.setState(initial)
    useScene.temporal.setState(savedHistory)
    globalThis.requestAnimationFrame = requestAnimationFrame
    globalThis.cancelAnimationFrame = cancelAnimationFrame
  }
})
