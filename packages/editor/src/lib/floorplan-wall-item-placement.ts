import {
  type AnyNodeId,
  collectLevelWallSegments,
  emitter,
  nearestWallSegment,
  sceneRegistry,
  useScene,
  WALL_SNAP_DISTANCE_M,
  type WallEvent,
} from '@pascal-app/core'
import { Vector3 } from 'three'

export function createFloorplanWallItemPlacement() {
  let previous: WallEvent | null = null
  const leave = () => {
    if (previous) emitter.emit('wall:leave', previous)
    previous = null
  }
  const resolve = (
    point: readonly [number, number],
    levelId: AnyNodeId | null,
    nativeEvent?: MouseEvent,
  ): WallEvent | null => {
    const nodes = useScene.getState().nodes
    const hit = nearestWallSegment(
      collectLevelWallSegments(nodes, levelId),
      point[0],
      point[1],
      WALL_SNAP_DISTANCE_M,
    )
    if (!hit) return null
    const wall = hit.segment.wall
    const object = sceneRegistry.nodes.get(wall.id)
    if (!object) return null
    const sign = hit.perp >= 0 ? 1 : -1
    const local = new Vector3(hit.along, 0, (sign * (wall.thickness ?? 0.1)) / 2)
    object.updateWorldMatrix(true, false)
    return {
      node: wall,
      object,
      localPosition: local.toArray(),
      position: object.localToWorld(local.clone()).toArray(),
      normal: [0, 0, sign],
      nativeEvent: nativeEvent as unknown as WallEvent['nativeEvent'],
      stopPropagation() {},
    }
  }
  const move = (
    point: readonly [number, number],
    levelId: AnyNodeId | null,
    nativeEvent?: MouseEvent,
  ) => {
    const event = resolve(point, levelId, nativeEvent)
    if (!event) {
      leave()
      return null
    }
    if (previous?.node.id !== event.node.id) {
      leave()
      emitter.emit('wall:enter', event)
    }
    previous = event
    emitter.emit('wall:move', event)
    return event
  }
  return {
    move,
    leave,
    click(point: readonly [number, number], levelId: AnyNodeId | null, nativeEvent?: MouseEvent) {
      // Re-resolve the click so a stale valid hover cannot commit an off-wall drop.
      const event = move(point, levelId, nativeEvent)
      if (event) emitter.emit('wall:click', event)
    },
  }
}
