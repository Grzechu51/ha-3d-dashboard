'use client'

import { emitter, type NodeEvent, sceneRegistry } from '@pascal-app/core'
import { EDITOR_LAYER } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Group } from 'three'
import { resolveHomeAssistantCoverServiceCall } from '../../lib/ha3d/cover-state'
import {
  getHa3dDashboardAppearanceServerSnapshot,
  getHa3dDashboardAppearanceSnapshot,
  subscribeHa3dDashboardAppearance,
} from '../../lib/ha3d/dashboard-appearance'
import {
  type EntityBinding,
  homeAssistantPowerToggleService,
  isPowerToggleDomain,
  resolveDashboardInteractionAction,
} from '../../lib/ha3d/entity-binding'
import { entityFriendlyName, formatHomeAssistantEntityValue } from '../../lib/ha3d/entity-display'

import {
  getHa3dProjectConfigSnapshot,
  subscribeHa3dProjectConfig,
} from '../../lib/ha3d/project-config'
import {
  getHomeAssistantRuntimeSnapshot,
  subscribeHomeAssistantRuntime,
} from '../../lib/ha3d/runtime'

import { Ha3dSilhouetteHighlights } from './ha3d-silhouette-highlights'

const HOLD_THRESHOLD_MS = 520
const CLICK_SUPPRESS_MS = 450
const MAX_GESTURE_MOVE_PX = 8

export const HA3D_INTERACTIVE_HOVER_STYLES = {
  default: {
    visibleColor: 0xff_b000,
    hiddenColor: 0xff_b000,
    strength: 5.5,
    pulse: true,
  },
}

function bindingsForNode(nodeId: string) {
  return getHa3dProjectConfigSnapshot().bindings.filter(
    (binding) => binding.enabled && binding.nodeId === nodeId,
  )
}

function actionableBindingForNode(nodeId: string): EntityBinding | null {
  const bindings = bindingsForNode(nodeId)
  return (
    bindings.find((binding) => binding.domain === 'light') ??
    bindings.find((binding) => binding.domain === 'switch') ??
    bindings.find((binding) => binding.domain === 'cover') ??
    bindings[0] ??
    null
  )
}

async function toggleBinding(binding: EntityBinding): Promise<boolean> {
  const adapter = getHomeAssistantRuntimeSnapshot().adapter
  if (!adapter) return false
  const entity = adapter.getEntity(binding.entityId)
  if (!entity) return false

  if (isPowerToggleDomain(binding.domain)) {
    const service = homeAssistantPowerToggleService(entity.state)
    if (!service) return false
    await adapter.callService({
      domain: binding.domain,
      service,
      target: { entityId: binding.entityId },
    })
    return true
  }

  if (binding.domain === 'cover') {
    const shouldOpen = entity.state === 'closed' || entity.state === 'closing'
    const call = resolveHomeAssistantCoverServiceCall(
      entity,
      shouldOpen ? 'open_cover' : 'close_cover',
    )
    if (!call) return false
    await adapter.callService(call)
    return true
  }

  return false
}

function InteractiveEntityMarker({
  binding,
  selected,
}: {
  binding: EntityBinding
  selected: boolean
}) {
  const groupRef = useRef<Group | null>(null)
  const [located, setLocated] = useState(false)
  const runtime = useSyncExternalStore(
    subscribeHomeAssistantRuntime,
    getHomeAssistantRuntimeSnapshot,
    getHomeAssistantRuntimeSnapshot,
  )
  const appearance = useSyncExternalStore(
    subscribeHa3dDashboardAppearance,
    getHa3dDashboardAppearanceSnapshot,
    getHa3dDashboardAppearanceServerSnapshot,
  )
  const entity = runtime.adapter?.getEntity(binding.entityId)

  useFrame(() => {
    const group = groupRef.current
    if (!group) return
    const object = sceneRegistry.nodes.get(binding.nodeId)
    if (!object) {
      if (located) setLocated(false)
      return
    }

    object.getWorldPosition(group.position)
    group.position.y += 0.42
    if (!located) setLocated(true)
  })

  if (!entity) return null

  const active = !['off', 'closed', 'idle', 'unavailable', 'unknown'].includes(entity.state)

  return (
    <group ref={groupRef} visible={located}>
      <Html center distanceFactor={9} style={{ pointerEvents: 'none' }}>
        <div
          className={
            selected
              ? 'relative whitespace-nowrap border border-cyan-300/90 px-3 py-2 text-white shadow-2xl ring-1 ring-cyan-300/35 backdrop-blur-md'
              : 'relative whitespace-nowrap border border-white/15 px-3 py-2 text-white shadow-xl backdrop-blur-md'
          }
          style={{
            borderRadius: `${appearance.labelRadiusPx}px`,
            backgroundColor: selected
              ? `rgba(8, 47, 73, ${Math.min(0.95, appearance.labelOpacity + 0.08)})`
              : `rgba(2, 6, 23, ${appearance.labelOpacity})`,
          }}
        >
          <div className="max-w-44 truncate font-medium text-[11px] leading-none">
            {entityFriendlyName(entity)}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-white/75">
            <span
              className={
                active
                  ? 'inline-block size-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.9)]'
                  : 'inline-block size-1.5 rounded-full bg-slate-400'
              }
            />
            {formatHomeAssistantEntityValue(entity)}
          </div>
          <span className="absolute top-full left-1/2 h-3 w-px -translate-x-1/2 bg-white/30" />
          <span className="absolute top-[calc(100%+0.7rem)] left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-white/60" />
        </div>
      </Html>
    </group>
  )
}

export function Ha3dDashboardInteractions({
  selectedNodeId,
  expandedNodeId,
  highlightsEnabled,
  markersEnabled,
  onSelectedNodeIdChange,
  onExpandedNodeIdChange,
  onShowMoreInfo,
}: {
  selectedNodeId: string | null
  expandedNodeId?: string | null
  highlightsEnabled: boolean
  markersEnabled: boolean
  onSelectedNodeIdChange: (nodeId: string | null) => void
  onExpandedNodeIdChange?: (nodeId: string | null) => void
  onShowMoreInfo?: (entityId: string) => void
}) {
  const camera = useThree((state) => state.camera)

  useEffect(() => {
    const previousMask = camera.layers.mask
    camera.layers.enable(EDITOR_LAYER)
    return () => {
      camera.layers.mask = previousMask
    }
  }, [camera])

  const project = useSyncExternalStore(
    subscribeHa3dProjectConfig,
    getHa3dProjectConfigSnapshot,
    getHa3dProjectConfigSnapshot,
  )
  const interactiveNodeIds = useMemo(
    () =>
      Array.from(
        new Set(
          project.bindings.filter((binding) => binding.enabled).map((binding) => binding.nodeId),
        ),
      ),
    [project.bindings],
  )
  const markerBindings = useMemo(
    () =>
      interactiveNodeIds.flatMap((nodeId) => {
        const binding =
          project.bindings.find(
            (candidate) =>
              candidate.enabled && candidate.nodeId === nodeId && candidate.domain === 'light',
          ) ??
          project.bindings.find(
            (candidate) =>
              candidate.enabled && candidate.nodeId === nodeId && candidate.domain === 'switch',
          ) ??
          project.bindings.find(
            (candidate) =>
              candidate.enabled && candidate.nodeId === nodeId && candidate.domain === 'cover',
          ) ??
          project.bindings.find((candidate) => candidate.enabled && candidate.nodeId === nodeId)
        return binding ? [binding] : []
      }),
    [interactiveNodeIds, project.bindings],
  )

  const pressRef = useRef<{
    nodeId: string
    startedAt: number
    pointerId: number | undefined
    clientX: number
    clientY: number
  } | null>(null)
  const recentPointerActionRef = useRef<{ nodeId: string; at: number } | null>(null)

  const clearOutliner = useCallback(() => {
    const outliner = useViewer.getState().outliner
    outliner.selectedObjects.length = 0
    outliner.hoveredObjects.length = 0
  }, [])
  useFrame(clearOutliner)
  useEffect(() => {
    clearOutliner()
    return clearOutliner
  }, [clearOutliner])

  const executeGesture = useCallback(
    (nodeId: string, gesture: 'tap' | 'hold') => {
      const binding = actionableBindingForNode(nodeId)
      if (!binding) return

      onSelectedNodeIdChange(nodeId)
      const showMoreInfo = () => {
        if (onShowMoreInfo) {
          onShowMoreInfo(binding.entityId)
          return
        }
        onExpandedNodeIdChange?.(nodeId)
      }
      const action = resolveDashboardInteractionAction(binding, gesture)

      if (action === 'none') return
      if (action === 'more-info') {
        showMoreInfo()
        return
      }

      onExpandedNodeIdChange?.(null)
      void toggleBinding(binding)
        .then((handled) => {
          if (!handled) showMoreInfo()
        })
        .catch((error) => {
          console.error('[ha3d] dashboard entity action failed', error)
        })
    },
    [onExpandedNodeIdChange, onSelectedNodeIdChange, onShowMoreInfo],
  )

  useEffect(() => {
    const onNodePointerDown = (event: NodeEvent) => {
      const nodeId = event.node.id
      if (!actionableBindingForNode(nodeId)) return
      const native = event.nativeEvent
      pressRef.current = {
        nodeId,
        startedAt: performance.now(),
        pointerId: native.pointerId,
        clientX: native.clientX,
        clientY: native.clientY,
      }
    }

    const onNodePointerUp = (event: NodeEvent) => {
      const press = pressRef.current
      pressRef.current = null
      if (!(press && press.nodeId === event.node.id)) return
      if (
        press.pointerId !== undefined &&
        event.nativeEvent.pointerId !== undefined &&
        press.pointerId !== event.nativeEvent.pointerId
      ) {
        return
      }

      const moved = Math.hypot(
        event.nativeEvent.clientX - press.clientX,
        event.nativeEvent.clientY - press.clientY,
      )
      if (moved > MAX_GESTURE_MOVE_PX) return

      event.stopPropagation()
      event.nativeEvent.stopPropagation()
      const gesture = performance.now() - press.startedAt >= HOLD_THRESHOLD_MS ? 'hold' : 'tap'
      recentPointerActionRef.current = { nodeId: press.nodeId, at: performance.now() }
      executeGesture(press.nodeId, gesture)
    }

    const onNodeClick = (event: NodeEvent) => {
      const nodeId = event.node.id
      if (!actionableBindingForNode(nodeId)) return

      event.stopPropagation()
      const recent = recentPointerActionRef.current
      if (recent && recent.nodeId === nodeId && performance.now() - recent.at < CLICK_SUPPRESS_MS) {
        return
      }

      executeGesture(nodeId, 'tap')
    }

    emitter.on('node:pointerdown', onNodePointerDown)
    emitter.on('node:pointerup', onNodePointerUp)
    emitter.on('node:click', onNodeClick)
    return () => {
      emitter.off('node:pointerdown', onNodePointerDown)
      emitter.off('node:pointerup', onNodePointerUp)
      emitter.off('node:click', onNodeClick)
    }
  }, [executeGesture])

  return (
    <>
      {highlightsEnabled ? (
        <Ha3dSilhouetteHighlights nodeIds={interactiveNodeIds} selectedNodeId={selectedNodeId} />
      ) : null}
      {markersEnabled
        ? markerBindings.map((binding) => (
            <InteractiveEntityMarker
              binding={binding}
              key={`${binding.nodeId}:${binding.entityId}:dashboard-marker`}
              selected={binding.nodeId === selectedNodeId || binding.nodeId === expandedNodeId}
            />
          ))
        : null}
    </>
  )
}
