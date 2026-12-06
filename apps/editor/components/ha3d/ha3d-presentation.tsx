'use client'

import {
  type AnyNodeId,
  getEffectiveNode,
  sceneRegistry,
  useInteractive,
  useScene,
} from '@pascal-app/core'
import {
  type LightSource,
  LOCAL_LIGHT_OCCLUDER_LAYER,
  poseDoorMovingParts,
  poseWindowMovingParts,
  SCENE_LAYER,
  SHADOW_ONLY_LAYER,
  setSurfaceRaycastLayers,
  useGraphicsQuality,
  useItemLightPool,
} from '@pascal-app/viewer'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import {
  Box3,
  type Object3D,
  type OrthographicCamera,
  type PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three'
import { aquariumBinding, aquariumSettings, isAquarium } from '../../lib/ha3d/aquarium'
import { coverAssetKind } from '../../lib/ha3d/cover-assets'
import { ThreeCoverMotion } from '../../lib/ha3d/cover-presentation'
import { resolveCoverOpenOffset, stepCoverOffset } from '../../lib/ha3d/cover-state'
import { ThreeCoverWidth } from '../../lib/ha3d/cover-width'
import { isTouchPanelNode } from '../../lib/ha3d/device-assets'
import { DEFAULT_COVER_MOTION, type EntityBinding } from '../../lib/ha3d/entity-binding'
import {
  isDrivewayGate,
  isWicketGate,
  poseDrivewayGate,
  poseWicketGate,
} from '../../lib/ha3d/gate-asset'
import { isHa3dGlowOccluded } from '../../lib/ha3d/glow-occlusion'
import { irrigationPowerBindings } from '../../lib/ha3d/irrigation'
import { createHa3dLightGlow, updateHa3dLightGlow } from '../../lib/ha3d/light-glow'
import { resolveHomeAssistantLightVisualState } from '../../lib/ha3d/light-state'
import {
  type ContactOpeningKind,
  ContactOpeningMotion,
  configuredOpeningKind,
  contactOpeningKind,
  contactOpeningRestPose,
  drivewayGatePositionState,
  isGarageDoor,
  isNativeOpeningCover,
} from '../../lib/ha3d/opening-contact'
import {
  isPoweredDeviceBinding,
  poweredDeviceKindForNode,
  poweredDeviceStatus,
} from '../../lib/ha3d/powered-device'
import {
  getHa3dProjectConfigSnapshot,
  subscribeHa3dProjectConfig,
} from '../../lib/ha3d/project-config'
import {
  getHomeAssistantRuntimeSnapshot,
  subscribeHomeAssistantRuntime,
} from '../../lib/ha3d/runtime'
import { isSprinkler, sprinklerSettings } from '../../lib/ha3d/sprinkler-asset'
import { Ha3dAquariumEffects } from './ha3d-aquarium-effects'
import { Ha3dLocalLightOccluders } from './ha3d-local-light-occluders'
import { Ha3dPoweredDevice } from './ha3d-powered-device'
import { Ha3dRenderingDiagnostics } from './ha3d-rendering-diagnostics'
import { Ha3dSprinkler } from './ha3d-sprinkler'

const MAX_LIGHT_INTENSITY = 8
const LIGHT_DISTANCE = 8
const EXTERNAL_POSITION_EPSILON_SQ = 0.00000001

function nativeCatalogLightBinding(nodeId: AnyNodeId) {
  const node = useScene.getState().nodes[nodeId]
  if (node?.type !== 'item') return null

  const interactive = node.asset.interactive
  if (!interactive) return null

  const lightCount = interactive.effects.filter((effect) => effect.kind === 'light').length
  if (lightCount === 0) return null

  return {
    keys: Array.from({ length: lightCount }, (_, index) => `${nodeId}:${index}`),
    toggleIndex: interactive.controls.findIndex((control) => control.kind === 'toggle'),
  }
}

function HaLightBinding({
  binding,
  runtime,
}: {
  binding: EntityBinding
  runtime: ReturnType<typeof getHomeAssistantRuntimeSnapshot>
}) {
  const adapter = runtime.adapter
  const quality = useGraphicsQuality()
  const visual = resolveHomeAssistantLightVisualState(adapter?.getEntity(binding.entityId))
  const sourceKey = `ha3d:${binding.nodeId}:${binding.entityId}`
  const glow = useMemo(createHa3dLightGlow, [])
  const glowRoot = useRef<Object3D | null>(null)
  const glowWorldPosition = useMemo(() => new Vector3(), [])
  const glowCameraDirection = useMemo(() => new Vector3(), [])
  const glowRay = useMemo(() => {
    const ray = new Raycaster()
    setSurfaceRaycastLayers(ray.layers)
    ray.layers.enable(SHADOW_ONLY_LAYER)
    return ray
  }, [])

  useEffect(() => () => glow.dispose(), [glow])

  useFrame(({ camera, size }) => {
    const object = sceneRegistry.nodes.get(binding.nodeId as AnyNodeId)
    if (!object || !adapter || !binding.enabled) {
      glow.sprite.visible = false
      return
    }
    if (glowRoot.current !== object) {
      const bounds = new Box3().setFromObject(object)
      const node = useScene.getState().nodes[binding.nodeId as AnyNodeId]
      const effect =
        node?.type === 'item'
          ? node.asset.interactive?.effects.find((entry) => entry.kind === 'light')
          : undefined
      if (effect?.kind === 'light') glow.offset.fromArray(effect.offset)
      else if (!bounds.isEmpty()) object.worldToLocal(bounds.getCenter(glow.offset))
      else glow.offset.set(0, 0.15, 0)
      glow.radius = !bounds.isEmpty()
        ? Math.min(0.6, bounds.getSize(new Vector3()).length() / 2)
        : 0.2
      glowRoot.current = object
    }
    const current = resolveHomeAssistantLightVisualState(adapter.getEntity(binding.entityId))
    updateHa3dLightGlow(glow, current)
    let visible = object.layers.isEnabled(SCENE_LAYER)
    for (let ancestor: Object3D | null = object; ancestor; ancestor = ancestor.parent) {
      visible &&= ancestor.visible
    }
    glow.sprite.visible &&= visible
    if (!glow.sprite.visible) return
    glow.sprite.layers.mask = object.layers.mask
    glowWorldPosition.copy(glow.offset)
    object.localToWorld(glowWorldPosition)
    camera.getWorldPosition(glowCameraDirection).sub(glowWorldPosition)
    glowRay.far = glowCameraDirection.length()
    glowCameraDirection.normalize()
    glowRay.set(glowWorldPosition, glowCameraDirection)
    const barriers = ['wall', 'slab', 'ceiling', 'roof', 'door', 'window'].flatMap((kind) => {
      return [...(sceneRegistry.byType[kind] ?? [])].flatMap((id) => {
        const root = sceneRegistry.nodes.get(id)
        return root ? [root] : []
      })
    })
    if (isHa3dGlowOccluded(glowRay, barriers, object)) {
      glow.sprite.visible = false
      return
    }
    // Occlusion uses the emitter, before the camera-facing housing offset.
    glowWorldPosition.addScaledVector(glowCameraDirection, glow.radius)
    glow.sprite.position.copy(glowWorldPosition)
    if (quality && quality.dpr[1] < 1 && size.height > 0) {
      const perspective = camera as PerspectiveCamera
      const ortho = camera as OrthographicCamera
      const worldHeight = perspective.isPerspectiveCamera
        ? 2 *
          camera.position.distanceTo(glowWorldPosition) *
          Math.tan((perspective.getEffectiveFOV() * Math.PI) / 360)
        : (ortho.top - ortho.bottom) / ortho.zoom
      // Keep the depth-tested glow readable at LOW's reduced drawing resolution.
      glow.sprite.scale.setScalar(Math.max(glow.sprite.scale.x, (worldHeight * 12) / size.height))
    }
  })

  useEffect(() => {
    if (!binding.enabled) return

    const native = nativeCatalogLightBinding(binding.nodeId as AnyNodeId)
    if (!native) return

    for (const key of native.keys) useItemLightPool.getState().suppress(key)
    return () => {
      for (const key of native.keys) useItemLightPool.getState().unsuppress(key)
    }
  }, [binding.enabled, binding.nodeId])

  useEffect(() => {
    if (!binding.enabled) return

    const nodeId = binding.nodeId as AnyNodeId
    const native = nativeCatalogLightBinding(nodeId)
    if (!native || native.toggleIndex < 0) return

    const syncNativeToggle = () => {
      const item = useInteractive.getState().items[nodeId]
      if (!item) return
      if (Boolean(item.controlValues[native.toggleIndex]) === visual.on) return
      useInteractive.getState().setControlValue(nodeId, native.toggleIndex, visual.on)
    }

    syncNativeToggle()
    return useInteractive.subscribe(syncNativeToggle)
  }, [binding.enabled, binding.nodeId, visual.on])

  useEffect(() => {
    if (!adapter || !binding.enabled) return

    const nodeId = binding.nodeId as AnyNodeId
    const source: LightSource = {
      key: sourceKey,
      nodeId,
      allocationGroup: binding.entityId,
      get color() {
        return resolveHomeAssistantLightVisualState(adapter.getEntity(binding.entityId)).color
      },
      distance: LIGHT_DISTANCE,
      requiresOcclusion: true,
      shadowCasterLayer: LOCAL_LIGHT_OCCLUDER_LAYER,
      getWorldPosition: (out) => {
        const object = sceneRegistry.nodes.get(nodeId)
        if (!object) return false
        out.copy(glow.offset)
        object.localToWorld(out)
        return true
      },
      getIntensity: () => {
        const current = resolveHomeAssistantLightVisualState(adapter.getEntity(binding.entityId))
        return current.on ? current.brightness * MAX_LIGHT_INTENSITY : 0
      },
      isEligible: () =>
        resolveHomeAssistantLightVisualState(adapter.getEntity(binding.entityId)).on,
    }

    useItemLightPool.getState().register(source)
    return () => {
      useItemLightPool.getState().unregister(sourceKey)
    }
  }, [adapter, binding.enabled, binding.entityId, binding.nodeId, glow, sourceKey])

  return <primitive object={glow.sprite} />
}

function HaCoverBinding({
  binding,
  runtime,
}: {
  binding: EntityBinding
  runtime: ReturnType<typeof getHomeAssistantRuntimeSnapshot>
}) {
  const motion = binding.coverMotion ?? DEFAULT_COVER_MOTION
  const objectRef = useRef<Object3D | null>(null)
  const basePositionRef = useRef<Vector3 | null>(null)
  const expectedPositionRef = useRef<Vector3 | null>(null)
  const currentOffsetRef = useRef(0)
  const partsRef = useRef<ThreeCoverMotion | null>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: Rebinding or changing the motion frame must restore the authored pose before restarting.
  useEffect(() => {
    return () => {
      const object = objectRef.current
      const basePosition = basePositionRef.current
      if (object && basePosition) object.position.copy(basePosition)
      objectRef.current = null
      basePositionRef.current = null
      expectedPositionRef.current = null
      currentOffsetRef.current = 0
      partsRef.current?.dispose()
      partsRef.current = null
    }
  }, [motion.axis, runtime.adapter, binding.entityId])

  useFrame((_, deltaSeconds) => {
    const adapter = runtime.adapter
    if (!adapter || !binding.enabled) return

    const nodeId = binding.nodeId as AnyNodeId
    const object = sceneRegistry.nodes.get(nodeId)
    if (!object) return

    const node = useScene.getState().nodes[nodeId]
    const kind = coverAssetKind(node?.type === 'item' ? node.asset.id : undefined)
    if (kind) {
      if (partsRef.current?.root !== object || !partsRef.current.ready) {
        partsRef.current?.dispose()
        partsRef.current = new ThreeCoverMotion(object, kind)
      }
      partsRef.current.update(adapter.getEntity(binding.entityId), deltaSeconds, motion.durationMs)
      return
    }

    const targetOffset = resolveCoverOpenOffset(adapter.getEntity(binding.entityId), motion)
    if (targetOffset === null) return

    if (objectRef.current !== object) {
      objectRef.current = object
      basePositionRef.current = object.position.clone()
      expectedPositionRef.current = object.position.clone()
      currentOffsetRef.current = targetOffset
    } else {
      const expectedPosition = expectedPositionRef.current
      if (
        expectedPosition &&
        object.position.distanceToSquared(expectedPosition) > EXTERNAL_POSITION_EPSILON_SQ
      ) {
        basePositionRef.current = object.position.clone()
      }
      currentOffsetRef.current = stepCoverOffset(
        currentOffsetRef.current,
        targetOffset,
        deltaSeconds,
        motion.durationMs,
      )
    }

    const basePosition = basePositionRef.current
    if (!basePosition) return

    const nextPosition = basePosition.clone()
    nextPosition[motion.axis] += currentOffsetRef.current
    object.position.copy(nextPosition)

    if (expectedPositionRef.current) expectedPositionRef.current.copy(nextPosition)
    else expectedPositionRef.current = nextPosition.clone()
  })

  return null
}

function HaCoverWidth({ nodeId }: { nodeId: AnyNodeId }) {
  const sizing = useRef<ThreeCoverWidth | null>(null)
  useEffect(() => () => sizing.current?.dispose(), [])
  useFrame(() => {
    const stored = useScene.getState().nodes[nodeId]
    if (stored?.type !== 'item') return
    const node = getEffectiveNode(stored)
    const root = sceneRegistry.nodes.get(nodeId)
    const kind = coverAssetKind(node.asset.id)
    if (!root || !kind) return
    if (sizing.current?.root !== root || sizing.current.kind !== kind || !sizing.current.ready) {
      sizing.current?.dispose()
      sizing.current = new ThreeCoverWidth(root, kind)
    }
    sizing.current.update(node.scale[0])
  })
  return null
}

function poseOpeningContact(id: AnyNodeId, fraction: number, kind?: ContactOpeningKind) {
  const node = useScene.getState().nodes[id]
  const root = sceneRegistry.nodes.get(id)
  if (isWicketGate(node)) {
    poseWicketGate(root, fraction)
  } else if (isDrivewayGate(node)) {
    poseDrivewayGate(root, fraction)
  } else if (node?.type === 'window') {
    poseWindowMovingParts(
      getEffectiveNode(node),
      root,
      fraction,
      kind === 'tilting-casement' ? 'tilt' : 'turn',
    )
  } else if (node?.type === 'door') {
    if (contactOpeningKind(node) === 'sliding-door' || isGarageDoor(node)) {
      poseDoorMovingParts(getEffectiveNode(node), root, fraction)
      return
    }
    for (const leaf of root?.children ?? []) {
      const marker = leaf.userData.pascalSwingLeaf
      if (marker?.axis === 'y') leaf.rotation.y = marker.openRotationY * fraction
    }
  }
}

function HaOpeningContact({
  binding,
  adapter,
  kind,
  contact,
}: {
  binding: EntityBinding
  adapter: ReturnType<typeof getHomeAssistantRuntimeSnapshot>['adapter']
  kind: ContactOpeningKind
  contact?: EntityBinding
}) {
  const id = binding.nodeId as AnyNodeId
  const motion = useMemo(() => new ContactOpeningMotion(kind), [kind])
  useEffect(() => {
    return () => {
      const node = useScene.getState().nodes[id]
      const restPose = contactOpeningRestPose(node)
      if (restPose !== undefined) poseOpeningContact(id, restPose)
    }
  }, [id])

  useFrame((_, deltaSeconds) => {
    const stored = useScene.getState().nodes[id]
    const restPose = contactOpeningRestPose(stored && getEffectiveNode(stored))
    if (restPose === undefined) return
    const entity = adapter?.getEntity(binding.entityId)
    const fraction = motion.update(
      contact ? drivewayGatePositionState(entity, adapter?.getEntity(contact.entityId)) : entity,
      restPose,
      deltaSeconds,
      kind === 'door' || kind === 'wicket-gate' ? binding.doorOpenAngle : binding.windowOpenAngle,
      binding.domain === 'cover'
        ? (binding.coverMotion?.durationMs ?? DEFAULT_COVER_MOTION.durationMs)
        : undefined,
    )
    poseOpeningContact(id, fraction, motion.hasConfirmedState ? kind : undefined)
  }, 2)
  return null
}

export default function Ha3dPresentation() {
  const nodes = useScene((state) => state.nodes)
  const project = useSyncExternalStore(
    subscribeHa3dProjectConfig,
    getHa3dProjectConfigSnapshot,
    getHa3dProjectConfigSnapshot,
  )
  const runtime = useSyncExternalStore(
    subscribeHomeAssistantRuntime,
    getHomeAssistantRuntimeSnapshot,
    getHomeAssistantRuntimeSnapshot,
  )
  const irrigation = useMemo(() => irrigationPowerBindings(project.bindings), [project.bindings])

  return (
    <>
      <Ha3dLocalLightOccluders />
      <Ha3dRenderingDiagnostics />
      {Object.values(nodes).map((node) => {
        if (node.type !== 'item' || !isAquarium(node)) return null
        const bindings = project.bindings.filter(
          (entry) => entry.enabled && entry.nodeId === node.id,
        )
        const pump = aquariumBinding(bindings, 'pump')
        const light = aquariumBinding(bindings, 'light')
        const settings = aquariumSettings(node)
        return (
          <Ha3dAquariumEffects
            key={node.id}
            localLight={
              light ? runtime.adapter?.getEntity(light.entityId)?.state === 'on' : settings.light
            }
            node={node}
            pump={pump ? runtime.adapter?.getEntity(pump.entityId)?.state === 'on' : settings.pump}
          />
        )
      })}
      {[...irrigation].map(([id, entities]) => {
        const nodeId = id as AnyNodeId
        return isSprinkler(nodes[nodeId]) ? (
          <Ha3dSprinkler
            key={nodeId}
            nodeId={nodeId}
            running={entities.some((entity) => runtime.adapter?.getEntity(entity)?.state === 'on')}
            settings={sprinklerSettings(nodes[nodeId])}
          />
        ) : null
      })}
      {Object.values(nodes).map((node) => {
        const kind = poweredDeviceKindForNode(node)
        if (!kind) return null
        const status = poweredDeviceStatus(
          kind,
          project.bindings
            .filter(
              (binding) => binding.nodeId === node.id && isPoweredDeviceBinding(kind, binding),
            )
            .map((binding) => runtime.adapter?.getEntity(binding.entityId)),
        )
        return (
          <Ha3dPoweredDevice
            key={node.id}
            nodeId={node.id}
            kind={kind}
            state={status.state}
            radiansPerSecond={status.radiansPerSecond}
            louverRadians={status.louverRadians}
            airflow={status.airflow}
          />
        )
      })}
      {Object.values(nodes)
        .filter((node) => node.type === 'item' && coverAssetKind(node.asset.id))
        .map((node) => (
          <HaCoverWidth key={node.id} nodeId={node.id} />
        ))}
      {project.bindings
        .filter(
          (binding) =>
            binding.domain === 'light' &&
            binding.enabled &&
            !binding.channel &&
            !isTouchPanelNode(nodes[binding.nodeId as AnyNodeId]),
        )
        .map((binding) => (
          <HaLightBinding
            binding={binding}
            key={`${binding.nodeId}:${binding.domain}`}
            runtime={runtime}
          />
        ))}
      {project.bindings
        .filter(
          (binding) =>
            binding.domain === 'cover' &&
            binding.enabled &&
            !isNativeOpeningCover(nodes[binding.nodeId as AnyNodeId]),
        )
        .map((binding) => (
          <HaCoverBinding
            binding={binding}
            key={`${binding.nodeId}:${binding.domain}`}
            runtime={runtime}
          />
        ))}
      {Object.values(nodes).map((node) => {
        if (contactOpeningRestPose(node) === undefined) return null
        const baseKind = contactOpeningKind(node)
        const group = project.bindings.filter((entry) => entry.enabled && entry.nodeId === node.id)
        const contact =
          baseKind === 'driveway-gate'
            ? group.find(({ domain }) => domain === 'binary_sensor')
            : undefined
        const binding =
          group.find(
            ({ domain }) => domain === (isNativeOpeningCover(node) ? 'cover' : 'binary_sensor'),
          ) ?? contact
        if (!binding) return null
        const kind = configuredOpeningKind(baseKind, binding.windowOpenMode)
        return (
          <HaOpeningContact
            adapter={runtime.adapter}
            binding={binding}
            contact={contact}
            kind={kind}
            key={`${binding.nodeId}:${binding.entityId}:${kind}`}
          />
        )
      })}
    </>
  )
}
