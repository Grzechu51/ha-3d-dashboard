import { expect, test } from 'bun:test'
import { WallNode, WindowNode } from '@pascal-app/core'
import { coverWindowId, HA3D_COVER_ASSETS } from './cover-assets'
import { fitWindowCover } from './window-cover'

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
