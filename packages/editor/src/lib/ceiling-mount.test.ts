import { expect, test } from 'bun:test'
import { BuildingNode, LevelNode, SlabNode, useScene } from '@pascal-app/core'
import { canMountAt, createCeilingMount } from './ceiling-mount'

test('a floor without a ceiling can support lighting while preserving openings', () => {
  const initial = useScene.getState()
  const building = BuildingNode.parse({ id: 'building_mount', children: ['level_mount'] })
  const level = LevelNode.parse({
    id: 'level_mount',
    parentId: building.id,
    children: ['slab_mount'],
  })
  const slab = SlabNode.parse({
    id: 'slab_mount',
    parentId: level.id,
    polygon: [
      [0, 0],
      [8, 0],
      [8, 6],
      [0, 6],
    ],
    holes: [
      [
        [1, 1],
        [2, 1],
        [2, 2],
        [1, 2],
      ],
    ],
  })
  useScene.temporal.getState().pause()
  useScene.setState({
    nodes: { [building.id]: building, [level.id]: level, [slab.id]: slab },
    dirtyNodes: new Set(),
    readOnly: false,
  })
  try {
    expect(createCeilingMount(level.id, 1.5, 1.5)).toBeNull()
    const ceiling = createCeilingMount(level.id, 4, 3)!
    expect(ceiling.parentId).toBe(level.id)
    expect(canMountAt(ceiling, 4, 3)).toBe(true)
    expect(canMountAt(ceiling, 1.5, 1.5)).toBe(false)
    expect(createCeilingMount(level.id, 4, 3)).toBeNull()
  } finally {
    useScene.setState(initial, true)
    useScene.temporal.getState().resume()
  }
})
