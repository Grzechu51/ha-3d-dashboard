import {
  type FloorplanAffordance,
  type FloorplanGeometry,
  type GeometryContext,
  getScaledDimensions,
  type ItemNode,
  type LinearResizeHandle,
  snapScalar,
  useLiveNodeOverrides,
  useScene,
} from '@pascal-app/core'
import { isAngleSnapActive, isGridSnapActive, readFloorplanContext } from '@pascal-app/editor'
import { rotateAffordanceDelta } from '../shared/rotate-affordance'
import { buildItemFloorplan, resolveItemTransform } from './floorplan'

type Axis = 'x' | 'y' | 'z'
const axisIndex = { x: 0, y: 1, z: 2 } as const

export function resizeItem(node: ItemNode, axis: Axis, size: number): Partial<ItemNode> {
  const index = axisIndex[axis]
  const base = node.asset.dimensions[index]
  if (!Number.isFinite(size) || !Number.isFinite(base) || base <= 0) return {}
  const scale: ItemNode['scale'] = [...node.scale]
  scale[index] = Math.max(0.001, size) / base
  return { scale }
}

export function itemResizeHandles(node: ItemNode): LinearResizeHandle<ItemNode>[] {
  const wall = node.asset.attachTo === 'wall' || node.asset.attachTo === 'wall-side'
  return (['x', 'y', 'z'] as const).flatMap((axis) => {
    const index = axisIndex[axis]
    if (!(node.asset.dimensions[index] > 0)) return []
    return [
      {
        kind: 'linear-resize' as const,
        axis,
        anchor: axis === 'y' || (axis === 'z' && wall) ? ('min' as const) : ('center' as const),
        min: 0.001,
        gridSnap: true,
        faceNormal: wall,
        currentValue: (n: ItemNode) => getScaledDimensions(n)[index],
        apply: (n: ItemNode, size: number) => resizeItem(n, axis, size),
        placement: {
          position: (n: ItemNode): [number, number, number] => {
            const [w, h, d] = getScaledDimensions(n)
            const front = wall ? d : d / 2
            if (axis === 'x') return [w / 2 + 0.18, h / 2, front + 0.12]
            if (axis === 'y') return [0, h + 0.2, front + 0.12]
            return [0, h / 2, front + 0.25]
          },
        },
      },
    ]
  })
}

type ResizePayload = { axis: 'x' | 'z'; planAxis: [number, number] }

export function buildResizableItemFloorplan(
  node: ItemNode,
  ctx: GeometryContext,
): FloorplanGeometry | null {
  const base = buildItemFloorplan(node, ctx)
  if (
    !base ||
    !ctx.viewState?.selected ||
    ctx.viewState.moving ||
    readFloorplanContext(ctx).drafting
  )
    return base
  const frame = resolveItemTransform(node, ctx)
  if (!frame) return base
  const [w, , d] = getScaledDimensions(node)
  const c = Math.cos(frame.rotation),
    s = Math.sin(frame.rotation)
  const front = node.asset.attachTo === 'wall-side' ? d : d / 2
  const arrows: FloorplanGeometry[] = (['x', 'z'] as const).map((axis) => {
    const planAxis: [number, number] = axis === 'x' ? [c, -s] : [s, c]
    const x = axis === 'x' ? w / 2 + 0.18 : 0
    const z = axis === 'x' ? front : front + 0.25
    return {
      kind: 'move-arrow',
      point: [frame.x + x * c + z * s, frame.y - x * s + z * c],
      angle: Math.atan2(planAxis[1], planAxis[0]),
      affordance: 'item-resize',
      payload: { axis, planAxis } satisfies ResizePayload,
    }
  })
  if (node.asset.attachTo !== 'wall' && node.asset.attachTo !== 'wall-side') {
    const x = w / 2 + 0.32
    const z = front + 0.32
    const pivot: [number, number] = [frame.x, frame.y]
    arrows.push({
      kind: 'rotate-arrow',
      point: [frame.x + x * c + z * s, frame.y - x * s + z * c],
      angle: Math.atan2(-s + c, c + s),
      affordance: 'item-rotate',
      pivot,
      payload: pivot,
    })
  }
  return { kind: 'group', children: [base, ...arrows] }
}

export const itemRotateAffordance: FloorplanAffordance<ItemNode> = {
  start({ node, initialPlanPoint, payload }) {
    const center = payload as [number, number]
    const initialAngle = Math.atan2(
      initialPlanPoint[1] - center[1],
      initialPlanPoint[0] - center[0],
    )
    const [x, y, z] = node.rotation
    let rotation = node.rotation
    return {
      affectedIds: [node.id],
      apply({ planPoint }) {
        const delta = rotateAffordanceDelta({
          center,
          initialAngle,
          planPoint,
          free: !isAngleSnapActive(),
        })
        rotation = [x, y - delta, z]
        useLiveNodeOverrides.getState().set(node.id, { rotation })
        useScene.getState().markDirty(node.id)
      },
      canCommit: () => true,
      commit() {
        useLiveNodeOverrides.getState().clear(node.id)
        if (rotation !== node.rotation) useScene.getState().updateNode(node.id, { rotation })
      },
    }
  },
}

export const itemResizeAffordance: FloorplanAffordance<ItemNode> = {
  start({ node, payload, initialPlanPoint, gridSnapStep }) {
    const { axis, planAxis } = payload as ResizePayload
    const initial = getScaledDimensions(node)[axisIndex[axis]]
    const factor = axis === 'z' && ['wall', 'wall-side'].includes(node.asset.attachTo ?? '') ? 1 : 2
    let patch: Partial<ItemNode> = {}
    return {
      affectedIds: [node.id],
      apply({ planPoint, modifiers }) {
        const delta =
          (planPoint[0] - initialPlanPoint[0]) * planAxis[0] +
          (planPoint[1] - initialPlanPoint[1]) * planAxis[1]
        const raw = initial + delta * factor
        const value = isGridSnapActive() && !modifiers.altKey ? snapScalar(raw, gridSnapStep) : raw
        patch = resizeItem(node, axis, value)
        useLiveNodeOverrides.getState().set(node.id, patch)
        useScene.getState().markDirty(node.id)
      },
      canCommit: () => true,
      commit() {
        useLiveNodeOverrides.getState().clear(node.id)
        if (patch.scale) useScene.getState().updateNode(node.id, patch)
      },
    }
  },
}
