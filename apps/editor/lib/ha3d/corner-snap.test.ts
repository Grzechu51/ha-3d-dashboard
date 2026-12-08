import { expect, test } from 'bun:test'
import { ItemNode, LevelNode, SlabNode, WallNode } from '@pascal-app/core'
import { snapPoints, snapUpdates } from './corner-snap'

test('a wall endpoint snap keeps the join to a neighboring wall', () => {
  const level = LevelNode.parse({ id: 'level_snap' })
  const first = WallNode.parse({ id: 'wall_first', parentId: level.id, start: [0, 0], end: [3, 0] })
  const joined = WallNode.parse({
    id: 'wall_joined',
    parentId: level.id,
    start: [3, 0],
    end: [3, 3],
  })
  const target = WallNode.parse({
    id: 'wall_target',
    parentId: level.id,
    start: [4, 0],
    end: [4, 4],
  })
  const nodes = { [level.id]: level, [first.id]: first, [joined.id]: joined, [target.id]: target }
  const points = snapPoints(nodes, level.id)
  const source = points.find((point) => point.id === first.id && point.index === 1)!
  const destination = points.find((point) => point.id === target.id && point.index === 0)!
  expect(snapUpdates(nodes, source, destination, true)).toEqual([
    { id: first.id, data: { start: [0, 0], end: [4, 0] } },
    { id: joined.id, data: { start: [4, 0], end: [3, 3] } },
  ])
})

test('snap points on a wall device retain its wall attachment and normal offset', () => {
  const level = LevelNode.parse({ id: 'level_snap' })
  const wall = WallNode.parse({ id: 'wall_snap', parentId: level.id, start: [0, 0], end: [0, 5] })
  const device = ItemNode.parse({
    id: 'item_snap',
    parentId: wall.id,
    position: [1, 1, 0.1],
    asset: {
      id: 'device',
      name: 'Device',
      category: 'electrical',
      dimensions: [0.2, 0.3, 0.05],
      attachTo: 'wall-side',
      thumbnail: '/device.svg',
      src: '/device.glb',
    },
  })
  const nodes = { [level.id]: level, [wall.id]: wall, [device.id]: device }
  const points = snapPoints(nodes, level.id)
  expect(points.filter((point) => point.id === device.id)).toHaveLength(4)
  const source = points.find((point) => point.id === device.id && point.index === 1)!
  const destination = points.find((point) => point.id === wall.id && point.index === 1)!
  const data = snapUpdates(nodes, source, destination, true)[0]?.data
  expect(data && 'position' in data ? data.position[0] : null).toBeCloseTo(4.9)
  expect(data && 'position' in data ? data.position[1] : null).toBeCloseTo(1)
  expect(data && 'position' in data ? data.position[2] : null).toBeCloseTo(0.1)
})

test('one-axis alignment translates a paved outline and its cutouts together', () => {
  const level = LevelNode.parse({ id: 'level_snap' })
  const path = SlabNode.parse({
    id: 'slab_path',
    parentId: level.id,
    polygon: [
      [1, 2],
      [4, 2],
      [4, 3],
      [1, 3],
    ],
    holes: [
      [
        [2, 2.2],
        [3, 2.2],
        [3, 2.8],
        [2, 2.8],
      ],
    ],
  })
  const wall = WallNode.parse({
    id: 'wall_target',
    parentId: level.id,
    start: [5, 6],
    end: [5, 9],
  })
  const nodes = { [level.id]: level, [path.id]: path, [wall.id]: wall }
  const points = snapPoints(nodes, level.id)
  const source = points.find((point) => point.id === path.id && point.index === 0)!
  const target = points.find((point) => point.id === wall.id && point.index === 0)!

  expect(snapUpdates(nodes, source, target, true, 'x')).toEqual([
    {
      id: path.id,
      data: {
        polygon: [
          [5, 2],
          [8, 2],
          [8, 3],
          [5, 3],
        ],
        holes: [
          [
            [6, 2.2],
            [7, 2.2],
            [7, 2.8],
            [6, 2.8],
          ],
        ],
      },
    },
  ])
  expect(snapUpdates(nodes, source, target, false, 'z')[0]?.data).toMatchObject({
    polygon: [
      [1, 6],
      [4, 6],
      [4, 7],
      [1, 7],
    ],
  })
})
