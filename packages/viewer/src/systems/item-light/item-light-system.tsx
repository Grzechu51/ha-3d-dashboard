import type { AnyNodeId, LevelNode } from '@pascal-app/core'
import { findLevelAncestorId, sceneRegistry, useScene } from '@pascal-app/core'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, type PointLight, Vector3 } from 'three'
import { useGraphicsQuality } from '../../components/viewer/graphics-quality-context'
import { SCENE_LAYER, SHADOW_ONLY_LAYER } from '../../lib/layers'
import { type LightSource, useItemLightPool } from '../../store/use-item-light-pool'
import useViewer from '../../store/use-viewer'

const POOL_SIZE = 12
const SHADOW_SLOTS = 8
// How often (in seconds) to re-evaluate which items have lights assigned (fallback timer)
const REASSIGN_INTERVAL = 0.2

// Hysteresis: a currently-assigned slot keeps its key unless an unassigned
// candidate beats it by at least this much (prevents flickering at the boundary)
const HYSTERESIS = 0.15

// Camera movement thresholds that trigger an early re-evaluation
const CAM_MOVE_DIST = 0.5 // units
const CAM_ROT_DOT = 0.995 // cos(~5.7°)

type SlotRuntime = {
  // The key currently driving this slot (null = idle)
  key: string | null
  // A pending reassignment waiting for the fade-out to finish
  pendingKey: string | null
  isFadingOut: boolean
}

// Module-level temp vectors reused every frame (avoids GC pressure)
const _dir = new Vector3()
const _camPos = new Vector3()
const _camFwd = new Vector3()
const _itemPos = new Vector3()

type SceneNodes = ReturnType<typeof useScene.getState>['nodes']

function isRendered(nodeId: AnyNodeId): boolean {
  let object: ReturnType<typeof sceneRegistry.nodes.get> | null = sceneRegistry.nodes.get(nodeId)
  if (!object?.layers.isEnabled(SCENE_LAYER)) return false
  while (object) {
    if (!object.visible) return false
    object = object.parent
  }
  return true
}

function scoreRegistration(
  reg: LightSource,
  nodes: SceneNodes,
  selectedLevelId: string | null,
  levelMode: string,
): number {
  if (!reg.isEligible() || !isRendered(reg.nodeId) || !reg.getWorldPosition(_itemPos))
    return Number.POSITIVE_INFINITY
  const { nodeId } = reg
  let current: SceneNodes[AnyNodeId] | undefined = nodes[nodeId]
  while (current) {
    if (current.type !== 'site' && current.visible === false) return Number.POSITIVE_INFINITY
    current = current.parentId ? nodes[current.parentId as AnyNodeId] : undefined
  }
  const itemLevelId = findLevelAncestorId(nodeId, nodes)
  if (selectedLevelId && itemLevelId !== selectedLevelId && levelMode === 'solo')
    return Number.POSITIVE_INFINITY

  _dir.copy(_itemPos).sub(_camPos).normalize()
  const dot = _camFwd.dot(_dir) // 1 = ahead, -1 = behind

  // Angular component (0 = dead ahead, 2 = directly behind)
  const angular = 1 - dot
  // Normalised distance component (assumes scenes < 200 units)
  const dist = _camPos.distanceTo(_itemPos) / 200

  // ── Level factor ──────────────────────────────────────────────────────────
  let levelPenalty = 0
  if (selectedLevelId) {
    if (itemLevelId !== selectedLevelId) {
      // In solo mode items on other levels are invisible — deprioritize strongly
      levelPenalty = levelMode === 'solo' ? 100 : 0.8
    }
  } else if (itemLevelId) {
    // No level selected — lightly prefer items on level index 0
    const levelNode = nodes[itemLevelId as AnyNodeId] as LevelNode | undefined
    const levelIndex = levelNode?.level ?? 0
    if (levelIndex !== 0) levelPenalty = 0.3
  }

  return angular * 0.7 + dist * 0.3 + levelPenalty
}

export function ItemLightSystem() {
  const quality = useGraphicsQuality()
  const poolSize = quality?.localLights ?? POOL_SIZE
  const shadowBudget = quality?.occludedLights ?? SHADOW_SLOTS
  const scene = useThree((state) => state.scene)
  const bakedOwner = useItemLightPool((state) => state.bakedCanvases.has(scene))
  const lightRefs = useRef<Array<PointLight | null>>(Array.from({ length: POOL_SIZE }, () => null))
  const slots = useRef<SlotRuntime[]>(
    Array.from({ length: POOL_SIZE }, () => ({ key: null, pendingKey: null, isFadingOut: false })),
  )
  const reassignTimer = useRef(0)
  const warnedOverflow = useRef('')
  const assignmentInputs = useRef({
    registrations: useItemLightPool.getState().registrations,
    suppressedKeys: useItemLightPool.getState().suppressedKeys,
    eligibility: new Map<string, boolean>(),
    poolSize: -1,
    shadowBudget: -1,
    shadows: false,
  })

  // Track camera state at last reassignment to detect meaningful movement
  const prevReassignCamPos = useRef(new Vector3())
  const prevReassignCamFwd = useRef(new Vector3(0, 0, -1))

  useEffect(() => {
    const size = quality?.localShadowSize ?? 512
    for (const light of lightRefs.current.slice(0, SHADOW_SLOTS)) {
      const map = light?.shadow.map
      if (!map || (map.width === size && map.height === size)) continue
      // Resize before encoding a frame, rather than destroying a texture in ShadowNode's render.
      map.setSize(size, size)
      light!.shadow.needsUpdate = true
    }
  }, [quality?.localShadowSize])

  useFrame(({ camera }, delta) => {
    if (bakedOwner) return
    const dt = Math.min(delta, 0.1)
    const { registrations, suppressedKeys } = useItemLightPool.getState()
    const viewerState = useViewer.getState()
    const previous = assignmentInputs.current
    let sourcesChanged =
      registrations !== previous.registrations ||
      suppressedKeys !== previous.suppressedKeys ||
      poolSize !== previous.poolSize ||
      shadowBudget !== previous.shadowBudget ||
      viewerState.shadows !== previous.shadows
    for (const [key, reg] of registrations) {
      const eligible = reg.isEligible() && isRendered(reg.nodeId)
      if (previous.eligibility.get(key) !== eligible) sourcesChanged = true
      previous.eligibility.set(key, eligible)
    }
    if (registrations !== previous.registrations)
      for (const key of previous.eligibility.keys())
        if (!registrations.has(key)) previous.eligibility.delete(key)
    previous.registrations = registrations
    previous.suppressedKeys = suppressedKeys
    previous.poolSize = poolSize
    previous.shadowBudget = shadowBudget
    previous.shadows = viewerState.shadows

    // ── 1. Throttled priority reassignment ──────────────────────────────────
    camera.getWorldPosition(_camPos)
    camera.getWorldDirection(_camFwd)

    const camMoved =
      _camPos.distanceTo(prevReassignCamPos.current) > CAM_MOVE_DIST ||
      _camFwd.dot(prevReassignCamFwd.current) < CAM_ROT_DOT

    reassignTimer.current -= delta
    const shouldReassign = sourcesChanged || reassignTimer.current <= 0 || camMoved

    if (shouldReassign) {
      reassignTimer.current = REASSIGN_INTERVAL
      prevReassignCamPos.current.copy(_camPos)
      prevReassignCamFwd.current.copy(_camFwd)

      // Read level/scene state once for the whole tick
      const nodes = useScene.getState().nodes
      const selectedLevelId = viewerState.selection.levelId
      const levelMode = viewerState.levelMode

      // Score every registration
      const scored: Array<{ key: string; score: number }> = []
      for (const [key, reg] of registrations) {
        scored.push({
          key,
          score:
            suppressedKeys.has(key) || (reg.requiresOcclusion && !viewerState.shadows)
              ? Number.POSITIVE_INFINITY
              : scoreRegistration(reg, nodes, selectedLevelId, levelMode),
        })
      }
      scored.sort((a, b) => a.score - b.score)

      // Build the desired assignment (top POOL_SIZE keys)
      const eligible = scored.filter((s) => Number.isFinite(s.score))
      const currentlyAssigned = new Map<string, number>()
      for (let i = 0; i < POOL_SIZE; i++) {
        const slot = slots.current[i]
        const key = slot?.key ?? slot?.pendingKey
        if (key) currentlyAssigned.set(key, i)
      }
      const occludedCandidates = eligible.filter((s) => registrations.get(s.key)?.requiresOcclusion)
      // Physical emitters keep canonical slots; neither camera nor controller grouping
      // may decide which room remains illuminated after identical HA updates.
      occludedCandidates.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      const occluded = occludedCandidates.slice(0, shadowBudget)
      const omitted = occludedCandidates.slice(shadowBudget).map((s) => s.key)
      const overflow = omitted.join('\n')
      if (overflow && overflow !== warnedOverflow.current)
        console.warn(
          '[viewer] Occluded light capacity exceeded; omitted physical emitters:',
          omitted,
        )
      warnedOverflow.current = overflow
      const desired = [
        ...occluded,
        ...eligible
          .filter((s) => !registrations.get(s.key)?.requiresOcclusion)
          .slice(0, poolSize - occluded.length),
      ].map((s) => s.key)

      // Assign desired keys to slots — prefer keeping existing assignments
      const usedSlots = new Set<number>()
      const assignedKeys = new Set<string>()
      for (const [i, source] of occluded.entries()) {
        const slot = slots.current[i]!
        slot.key = source.key
        slot.pendingKey = null
        slot.isFadingOut = false
        usedSlots.add(i)
        assignedKeys.add(source.key)
      }

      // Pass 1: keep existing slots where the key is still in desired
      for (const key of desired) {
        if (assignedKeys.has(key)) continue
        const existingSlot = currentlyAssigned.get(key)
        if (
          existingSlot !== undefined &&
          existingSlot < poolSize &&
          !usedSlots.has(existingSlot) &&
          existingSlot >= occluded.length
        ) {
          usedSlots.add(existingSlot)
          assignedKeys.add(key)
        }
      }

      // Pass 2: assign remaining desired keys to free slots
      for (const key of desired) {
        if (assignedKeys.has(key)) continue
        let freeSlot = 0
        while (freeSlot < poolSize && usedSlots.has(freeSlot)) freeSlot++
        if (freeSlot >= poolSize) break

        // Hysteresis: only evict the current occupant if the new key scores
        // meaningfully better than it
        const freeSlotData = slots.current[freeSlot]
        const currentKey = freeSlotData ? (freeSlotData.key ?? freeSlotData.pendingKey) : null
        if (currentKey && !desired.includes(currentKey)) {
          const currentScore =
            scored.find((s) => s.key === currentKey)?.score ?? Number.POSITIVE_INFINITY
          const newScore = scored.find((s) => s.key === key)?.score ?? 0
          if (
            !registrations.get(currentKey)?.requiresOcclusion &&
            currentScore - newScore < HYSTERESIS
          ) {
            usedSlots.add(freeSlot)
            continue
          }
        }

        usedSlots.add(freeSlot)
        assignedKeys.add(key)

        const slot = slots.current[freeSlot]
        if (slot && slot.key !== key) {
          slot.pendingKey = key
          slot.isFadingOut = slot.key !== null && !registrations.get(slot.key)?.requiresOcclusion
          if (!slot.isFadingOut) {
            // Slot was idle — skip fade-out, assign immediately
            slot.key = key
            slot.pendingKey = null
            const light = lightRefs.current[freeSlot]
            const reg = registrations.get(key)
            if (light && reg) {
              light.color.set(reg.color)
              light.distance = reg.distance
            }
          }
        }
      }

      // Clear slots whose key is no longer in desired and not pending
      for (let i = 0; i < POOL_SIZE; i++) {
        if (!usedSlots.has(i)) {
          const slot = slots.current[i]
          if (slot?.key) {
            slot.pendingKey = null
            if (!registrations.has(slot.key) || registrations.get(slot.key)?.requiresOcclusion) {
              slot.key = null
              slot.isFadingOut = false
              const light = lightRefs.current[i]
              if (light) light.intensity = 0
            } else slot.isFadingOut = true
          }
        }
      }
    }

    // ── 2. Per-frame light updates ───────────────────────────────────────────
    for (let i = 0; i < POOL_SIZE; i++) {
      const light = lightRefs.current[i]
      if (!light) continue

      const slot = slots.current[i]
      if (!slot) continue
      light.userData.itemLightSourceKey = slot.key

      if (
        i >= poolSize ||
        (registrations.get(slot.key ?? '')?.requiresOcclusion &&
          (i >= shadowBudget || !useViewer.getState().shadows))
      ) {
        light.intensity = 0
        slot.key = null
        slot.pendingKey = null
        slot.isFadingOut = false
        continue
      }

      // Fade-out phase: lerp intensity → 0, then complete the transition
      if (slot.isFadingOut) {
        light.intensity = MathUtils.lerp(light.intensity, 0, dt * 12)
        if (light.intensity < 0.01) {
          light.intensity = 0
          slot.isFadingOut = false
          slot.key = slot.pendingKey
          slot.pendingKey = null

          if (slot.key) {
            const reg = registrations.get(slot.key)
            if (reg) {
              light.color.set(reg.color)
              light.distance = reg.distance
            }
          }
        }
        continue
      }

      if (!slot.key) {
        // Idle slot — keep dark
        light.intensity = 0
        continue
      }

      const reg = registrations.get(slot.key)
      if (!reg) {
        slot.key = null
        light.intensity = 0
        continue
      }

      if (i < SHADOW_SLOTS) {
        light.shadow.normalBias = reg.requiresOcclusion ? 0.002 : 0.015
        light.shadow.bias = reg.requiresOcclusion ? -0.00002 : -0.0001
        light.shadow.camera.layers.set(reg.shadowCasterLayer ?? SCENE_LAYER)
        if (reg.shadowCasterLayer === undefined)
          light.shadow.camera.layers.enable(SHADOW_ONLY_LAYER)
      }
      if (reg.getWorldPosition(_itemPos)) light.position.copy(_itemPos)
      light.color.set(reg.color)
      light.distance = reg.distance
      const targetIntensity =
        !suppressedKeys.has(slot.key) &&
        reg.isEligible() &&
        isRendered(reg.nodeId) &&
        (!reg.requiresOcclusion || (i < shadowBudget && useViewer.getState().shadows))
          ? reg.getIntensity()
          : 0

      light.intensity = reg.requiresOcclusion
        ? targetIntensity
        : MathUtils.lerp(light.intensity, targetIntensity, dt * 12)
      if (i < SHADOW_SLOTS && reg.distance > 0 && light.shadow.camera.far !== reg.distance) {
        light.shadow.camera.far = reg.distance
        light.shadow.camera.updateProjectionMatrix()
      }
      if (targetIntensity <= 0 && light.intensity < 0.01) {
        light.intensity = 0
      }
    }
    if (quality) {
      for (let i = 0; i < SHADOW_SLOTS; i++) {
        const light = lightRefs.current[i]
        if (!light) continue
        // Keep cached shadow resources alive, but skip six cube faces for idle slots.
        light.shadow.autoUpdate = light.intensity > 0
        if (!light.shadow.autoUpdate) light.shadow.needsUpdate = false
      }
    }
  }, 6)

  if (bakedOwner) return null

  return (
    <>
      {Array.from({ length: poolSize }, (_, i) => (
        <pointLight
          castShadow={i < shadowBudget}
          shadow-mapSize={[quality?.localShadowSize ?? 512, quality?.localShadowSize ?? 512]}
          shadow-radius={quality?.shadowRadius ?? 2}
          shadow-camera-near={0.03}
          shadow-bias={-0.0001}
          shadow-normalBias={0.015}
          intensity={0}
          key={i}
          visible
          ref={(el: any) => {
            lightRefs.current[i] = el
            if (el && i < SHADOW_SLOTS) el.shadow.camera.layers.enable(SHADOW_ONLY_LAYER)
          }}
        />
      ))}
    </>
  )
}
