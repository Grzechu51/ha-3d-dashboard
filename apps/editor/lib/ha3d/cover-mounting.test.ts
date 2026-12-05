import { afterEach, beforeEach, expect, test } from 'bun:test'
import {
  ItemNode,
  LevelNode,
  useLiveNodeOverrides,
  useScene,
  type WallEvent,
  WallNode,
} from '@pascal-app/core'
import { Object3D, Vector3 } from 'three'
import { wallStrategy } from '../../../../packages/editor/src/components/tools/item/placement-strategies'
import type {
  PlacementContext,
  SpatialValidators,
} from '../../../../packages/editor/src/components/tools/item/placement-types'
import { resolveItemTransform } from '../../../../packages/nodes/src/item/floorplan'
import { itemFloorplanMoveTarget } from '../../../../packages/nodes/src/item/floorplan-move'
import { HA3D_COVER_ASSETS } from './cover-assets'

const original = useScene.getState()
const animationGlobals = ['requestAnimationFrame', 'cancelAnimationFrame'] as const
let globals: PropertyDescriptor[]
beforeEach(() => {
  globals = animationGlobals.map((name) => Object.getOwnPropertyDescriptor(globalThis, name)!)
  for (const name of animationGlobals)
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: () => 0 })
})
afterEach(() => {
  useLiveNodeOverrides.getState().clearAll()
  useScene.setState(original, true)
  animationGlobals.forEach((name, i) => {
    if (globals[i]) Object.defineProperty(globalThis, name, globals[i])
    else Reflect.deleteProperty(globalThis, name)
  })
})
const validators: SpatialValidators = {
  canPlaceOnFloor: () => ({ valid: true }),
  canPlaceOnWall: () => ({ valid: true }),
  canPlaceOnCeiling: () => ({ valid: true }),
}

test.each(
  HA3D_COVER_ASSETS,
)('$name has the same outward pose on both wall faces in 2D and 3D', (asset) => {
  for (const angle of [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2])
    for (const sign of [1, -1]) {
      const level = LevelNode.parse({ id: 'level_mount', children: ['wall_mount'] })
      const wall = WallNode.parse({
        id: 'wall_mount',
        parentId: level.id,
        start: [1.3, -2.1],
        end: [1.3 + 8 * Math.cos(angle), -2.1 + 8 * Math.sin(angle)],
        height: 3,
        thickness: 0.2,
        children: ['item_mount'],
      })
      const node = ItemNode.parse({
        id: 'item_mount',
        asset,
        parentId: wall.id,
        position: [1.5, 0.3, 0.1],
        side: 'front',
        scale: [1.25, 1, 1],
      })
      const nodes = { [level.id]: level, [wall.id]: wall, [node.id]: node }
      useScene.setState({ nodes })
      const frame = new Object3D()
      frame.position.set(wall.start[0], 0, wall.start[1])
      frame.rotation.y = -angle
      frame.updateMatrixWorld(true)
      const local = new Vector3(2.5, 0.3, sign * 0.1)
      const world = frame.localToWorld(local.clone())
      const event = {
        node: wall,
        object: frame,
        localPosition: local.toArray(),
        position: world.toArray(),
        normal: [0, 0, sign],
        stopPropagation() {},
      } as WallEvent
      const context: PlacementContext = {
        asset,
        levelId: level.id,
        draftItem: node,
        gridPosition: new Vector3(),
        currentCursorRotationY: 0,
        state: {
          surface: 'wall',
          wallId: wall.id,
          roofSegmentId: null,
          ceilingId: null,
          surfaceItemId: null,
          shelfId: null,
        },
      }
      const result = wallStrategy.move(context, event, validators)!
      expect(result).not.toBeNull()
      const origin = resolveItemTransform(node, { resolve: (id: string) => nodes[id] } as never)!
      const session = itemFloorplanMoveTarget({ node, nodes } as never)!
      session.apply({ planPoint: [origin.x, origin.y] } as never)
      const cursor = frame.localToWorld(new Vector3(2.5, 0.3, sign * 0.2))
      session.apply({ planPoint: [cursor.x, cursor.z] } as never)
      expect(session.canCommit?.()).toBe(true)
      expect(useScene.getState().nodes[node.id]).toBe(node)
      const patch = useLiveNodeOverrides.getState().get(node.id)!
      const preview = { ...node, ...patch } as typeof node
      const plan = resolveItemTransform(preview, { resolve: (id: string) => nodes[id] } as never)!
      expect(plan.x).toBeCloseTo(result.cursorPosition[0])
      expect(plan.y).toBeCloseTo(result.cursorPosition[2])
      expect(plan.rotation).toBeCloseTo(result.cursorRotationY)
      expect(preview.position[1]).toBe(node.position[1])
      expect(preview.side).toBe(sign > 0 ? 'front' : 'back')
      const outward = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), plan.rotation)
      const expected = new Vector3(0, 0, sign).transformDirection(frame.matrixWorld)
      expect(outward.dot(expected)).toBeCloseTo(1)
      session.commit?.()
      expect(useLiveNodeOverrides.getState().get(node.id)).toBeUndefined()
      const committed = ItemNode.parse(
        JSON.parse(JSON.stringify(useScene.getState().nodes[node.id])),
      )
      expect(committed.position).toEqual(preview.position)
      expect(committed.rotation).toEqual(result.nodeUpdate!.rotation!)
      expect(committed.scale).toEqual([1.25, 1, 1])
    }
})
