import { afterEach, expect, test } from 'bun:test'
import {
  emitter,
  LevelNode,
  sceneRegistry,
  useScene,
  type WallEvent,
  WallNode,
} from '@pascal-app/core'
import { Object3D, Vector3 } from 'three'
import { createFloorplanWallItemPlacement } from './floorplan-wall-item-placement'

const original = useScene.getState()
let off: (() => void) | undefined
afterEach(() => {
  off?.()
  off = undefined
  sceneRegistry.nodes.delete('wall_plan_item')
  useScene.setState(original, true)
})
function setup(angle = 0) {
  const level = LevelNode.parse({ id: 'level_plan_item', children: ['wall_plan_item'] })
  const wall = WallNode.parse({
    id: 'wall_plan_item',
    parentId: level.id,
    start: [1.2, -0.7],
    end: [1.2 + 6 * Math.cos(angle), -0.7 + 6 * Math.sin(angle)],
    thickness: 0.2,
  })
  useScene.setState({ nodes: { [level.id]: level, [wall.id]: wall } })
  const building = new Object3D(),
    object = new Object3D()
  building.position.set(4, 1.5, -3)
  building.rotation.y = 0.3
  building.add(object)
  object.position.set(wall.start[0], 0, wall.start[1])
  object.rotation.y = -angle
  building.updateMatrixWorld(true)
  sceneRegistry.nodes.set(wall.id, object)
  const events: { type: string; event: WallEvent }[] = []
  const handlers = ['enter', 'move', 'leave', 'click'].map((type) => {
    const handler = (event: WallEvent) => events.push({ type, event })
    emitter.on(`wall:${type}` as 'wall:move', handler)
    return () => emitter.off(`wall:${type}` as 'wall:move', handler)
  })
  off = () =>
    handlers.forEach((remove) => {
      remove()
    })
  const point = (sign: number): [number, number] => [
    wall.start[0] + 2.5 * Math.cos(angle) - sign * 0.2 * Math.sin(angle),
    wall.start[1] + 2.5 * Math.sin(angle) + sign * 0.2 * Math.cos(angle),
  ]
  return { wall, level, object, events, point }
}

test.each([
  0,
  Math.PI / 4,
  Math.PI / 2,
])('plan placement on wall %f sends both faces in the same local frame as the 3D coordinator', (angle) => {
  const { level, object, events, point } = setup(angle)
  const placement = createFloorplanWallItemPlacement()
  for (const sign of [1, -1]) {
    placement.click(point(sign), level.id)
    const event = events.at(-1)!.event
    expect(events.at(-1)!.type).toBe('click')
    expect(event.normal).toEqual([0, 0, sign])
    expect(event.localPosition[0]).toBeCloseTo(2.5)
    expect(event.localPosition[1]).toBe(0)
    expect(event.localPosition[2]).toBeCloseTo(sign * 0.1)
    const world = object.localToWorld(new Vector3(2.5, 0, sign * 0.1))
    expect(event.position[0]).toBeCloseTo(world.x)
    expect(event.position[1]).toBeCloseTo(world.y)
    expect(event.position[2]).toBeCloseTo(world.z)
    expect(event.object).toBe(object)
  }
  expect(events.map((e) => e.type)).toEqual(['enter', 'move', 'click', 'move', 'click'])
  placement.leave()
  expect(events.at(-1)!.type).toBe('leave')
})

test('a click away from walls clears the old hover instead of committing it, and missing frames cannot place', () => {
  const { level, wall, events, point } = setup()
  const placement = createFloorplanWallItemPlacement()
  placement.move(point(1), level.id)
  placement.click([50, 50], level.id)
  expect(events.map((e) => e.type)).toEqual(['enter', 'move', 'leave'])
  sceneRegistry.nodes.delete(wall.id)
  placement.click(point(1), level.id)
  expect(events).toHaveLength(3)
  placement.leave()
  expect(events).toHaveLength(3)
})
