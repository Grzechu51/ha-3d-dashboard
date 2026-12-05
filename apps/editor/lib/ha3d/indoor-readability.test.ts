import { expect, test } from 'bun:test'
import { LevelNode, pointInPolygon2D, WallNode, WindowNode } from '@pascal-app/core'
import { readabilityRooms } from './indoor-readability'

test('one window on a shared long wall brightens only its adjoining room', () => {
  const level = LevelNode.parse({ id: 'level_readability', children: [] })
  const nodes: Record<string, any> = { [level.id]: level }
  for (const [i, start, end] of [
    [0, [0, 0], [8, 0]],
    [1, [0, 4], [8, 4]],
    [2, [0, 0], [0, 4]],
    [3, [4, 0], [4, 4]],
    [4, [8, 0], [8, 4]],
  ] as const) {
    const wall = WallNode.parse({ id: `wall_readability_${i}`, parentId: level.id, start, end })
    nodes[wall.id] = wall
    level.children.push(wall.id)
  }
  const window = WindowNode.parse({
    id: 'window_readability',
    wallId: 'wall_readability_1',
    parentId: 'wall_readability_1',
    position: [6, 1.5, 0],
    width: 1.5,
  })
  nodes[window.id] = window
  const rooms = readabilityRooms(level.id, nodes)
  expect(rooms).toHaveLength(2)
  expect(rooms.find((room) => pointInPolygon2D([2, 2], room.polygon))!.windows).toEqual([])
  expect(rooms.find((room) => pointInPolygon2D([6, 2], room.polygon))!.windows).toEqual([[6, 4]])
  expect(rooms.some((room) => pointInPolygon2D([10, 2], room.polygon))).toBe(false)
  expect(readabilityRooms('unknown', nodes)).toEqual([])
})
