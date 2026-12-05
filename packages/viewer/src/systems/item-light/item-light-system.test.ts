import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { AnyNode, AnyNodeId } from '@pascal-app/core'
import { sceneRegistry, useScene } from '@pascal-app/core'
import { useThree } from '@react-three/fiber'
import { act, create } from '@react-three/test-renderer'
import { createElement } from 'react'
import { Group, type PointLight, WebGLRenderTarget } from 'three'
import { GraphicsQualityContext } from '../../components/viewer/graphics-quality-context'
import { GRAPHICS_PROFILES, type GraphicsQuality } from '../../lib/graphics-quality'
import { LOCAL_LIGHT_OCCLUDER_LAYER } from '../../lib/layers'
import { useItemLightPool } from '../../store/use-item-light-pool'
import useViewer from '../../store/use-viewer'
import { ItemLightSystem } from './item-light-system'

let previousViewerState = useViewer.getState()

for (const profile of ['low', 'medium', 'high', 'ultra'] as const)
  test(`${profile}: grouped occluded lights retain slots through orbit, zoom and projection changes`, async () => {
    const id = 'item_camera' as AnyNodeId
    sceneRegistry.nodes.set(id, new Group())
    useScene.setState({ nodes: { [id]: { id, type: 'item', parentId: null } as AnyNode } })
    useViewer.setState({
      shadows: true,
      levelMode: 'stacked',
      selection: { ...previousViewerState.selection, levelId: null },
    })
    let camera: ReturnType<typeof useThree>['camera'] | undefined
    const off = new Set<string>()
    for (let i = 0; i < 6; i++)
      useItemLightPool.getState().register({
        key: `camera:${i}`,
        allocationGroup: `group:${i}`,
        nodeId: id,
        color: '#ffffff',
        distance: 8,
        requiresOcclusion: true,
        shadowCasterLayer: LOCAL_LIGHT_OCCLUDER_LAYER,
        getWorldPosition: (out) => {
          out.set(i * 4, 2, 0)
          return true
        },
        getIntensity: () => 8,
        isEligible: () => !off.has(`camera:${i}`),
      })
    function Fixture() {
      camera = useThree((state) => state.camera)
      return createElement(ItemLightSystem)
    }
    const renderer = await create(
      createElement(
        GraphicsQualityContext.Provider,
        { value: GRAPHICS_PROFILES[profile] },
        createElement(Fixture),
      ),
    )
    try {
      const lights = renderer.scene
        .findAllByType('PointLight')
        .map((entry) => entry.instance as PointLight)
      camera!.position.set(-4, 2, 2)
      camera!.lookAt(0, 2, 0)
      camera!.updateMatrixWorld()
      await renderer.advanceFrames(30, 1 / 30)
      const assigned = () =>
        lights
          .filter((light) => light.intensity > 0)
          .map((light) => light.position.x)
          .sort((a, b) => a - b)
      const initial = assigned()
      expect(initial).toHaveLength(6)
      for (const [x, y, z, tx] of [
        [10, 2, 2, 20],
        [24, 12, 30, 20],
        [-4, 12, 30, 0],
        [10, 30, 0.01, 10],
      ]) {
        camera!.position.set(x!, y!, z!)
        camera!.lookAt(tx!, 2, 0)
        camera!.updateMatrixWorld()
        for (let i = 0; i < 30; i++) {
          await renderer.advanceFrames(1, 1 / 30)
          expect(assigned()).toEqual(initial)
          expect(
            lights
              .filter((l) => l.intensity > 0)
              .every(
                (l) =>
                  l.castShadow && l.shadow.camera.layers.mask === 1 << LOCAL_LIGHT_OCCLUDER_LAYER,
              ),
          ).toBe(true)
        }
      }
      useViewer.getState().setCameraMode('orthographic')
      await renderer.advanceFrames(30, 1 / 30)
      expect(assigned()).toEqual(initial)
      off.add(`camera:${initial[0]! / 4}`)
      await renderer.advanceFrames(1, 1 / 30)
      expect(assigned()).toHaveLength(initial.length - 1)
      expect(assigned()).not.toContain(initial[0]!)
      expect(initial.slice(1).every((x) => assigned().includes(x))).toBe(true)
    } finally {
      await renderer.unmount()
      useViewer.setState({ cameraMode: previousViewerState.cameraMode })
    }
  })

beforeEach(() => {
  previousViewerState = useViewer.getState()
})

afterEach(() => {
  sceneRegistry.clear()
  useItemLightPool.setState({
    registrations: new Map(),
    suppressedKeys: new Set(),
    bakedCanvases: new Set(),
  })
  useScene.setState({ nodes: {} as Record<AnyNodeId, AnyNode> })
  useViewer.setState({
    shadows: previousViewerState.shadows,
    levelMode: previousViewerState.levelMode,
    selection: previousViewerState.selection,
  })
})

test('occluded lights apply ON/OFF and live color in one frame for every quality, including rapid pulses', async () => {
  const id = 'item_immediate' as AnyNodeId
  sceneRegistry.nodes.set(id, new Group())
  useScene.setState({ nodes: { [id]: { id, type: 'item', parentId: null } as AnyNode } })
  useViewer.setState({
    shadows: true,
    levelMode: 'stacked',
    selection: { ...previousViewerState.selection, levelId: null },
  })
  let on = false
  let color = '#ffffff'
  let intensity = 8
  useItemLightPool.getState().register({
    key: 'immediate',
    nodeId: id,
    get color() {
      return color
    },
    distance: 8,
    requiresOcclusion: true,
    shadowCasterLayer: LOCAL_LIGHT_OCCLUDER_LAYER,
    getWorldPosition: (out) => {
      out.set(1, 2, -1)
      return true
    },
    getIntensity: () => (on ? intensity : 0),
    isEligible: () => on,
  })
  for (const profile of ['low', 'medium', 'high', 'ultra'] as const) {
    const renderer = await create(
      createElement(
        GraphicsQualityContext.Provider,
        { value: GRAPHICS_PROFILES[profile] },
        createElement(ItemLightSystem),
      ),
    )
    try {
      const lights = renderer.scene.findAllByType('PointLight').map((l) => l.instance as PointLight)
      await renderer.advanceFrames(1, 1 / 60)
      for (let i = 0; i < 3; i++) {
        on = true
        await renderer.advanceFrames(1, 1 / 60)
        const light = lights.find((l) => l.intensity > 0)!
        expect(light.intensity).toBe(intensity)
        expect(light.castShadow).toBe(true)
        expect(light.shadow.autoUpdate).toBe(true)
        expect(light.shadow.camera.layers.mask).toBe(1 << LOCAL_LIGHT_OCCLUDER_LAYER)
        color = '#508cff'
        intensity = 2
        await renderer.advanceFrames(1, 1 / 60)
        expect(light.color.getHexString()).toBe('508cff')
        expect(light.intensity).toBe(2)
        on = false
        await renderer.advanceFrames(1, 1 / 60)
        expect(lights.every((l) => l.intensity === 0)).toBe(true)
      }
    } finally {
      await renderer.unmount()
    }
  }
})

test('batched ceiling lamps stay eligible; all twelve light objects remain visible across toggles and removal', async () => {
  const id = 'item_lamp' as AnyNodeId
  const ceiling = new Group()
  ceiling.layers.set(5)
  const item = new Group()
  ceiling.add(item)
  sceneRegistry.nodes.set(id, item)
  const nodes = {
    site: { id: 'site', type: 'site', visible: false, parentId: null },
    building: { id: 'building', type: 'building', visible: true, parentId: 'site' },
    level: { id: 'level', type: 'level', visible: true, parentId: 'building' },
    ceiling: { id: 'ceiling', type: 'ceiling', visible: true, parentId: 'level' },
    [id]: { id, type: 'item', visible: true, parentId: 'ceiling' },
  } as unknown as Record<AnyNodeId, AnyNode>
  useScene.setState({ nodes })
  useViewer.setState({
    levelMode: 'stacked',
    selection: { ...useViewer.getState().selection, levelId: null },
  })
  let on = true
  const pool = useItemLightPool.getState()
  pool.register({
    key: 'lamp',
    nodeId: id,
    color: '#ffffff',
    distance: 6,
    getWorldPosition: (out) => {
      out.set(1, 2, 3)
      return true
    },
    getIntensity: () => 2,
    isEligible: () => on,
  })
  const renderer = await create(createElement(ItemLightSystem))
  try {
    const lights = renderer.scene
      .findAllByType('PointLight')
      .map((entry) => entry.instance as PointLight)
    expect(lights).toHaveLength(12)
    expect(lights.every((light) => light.visible)).toBe(true)
    await renderer.advanceFrames(5, 1 / 30)
    expect(lights.some((light) => light.intensity > 0)).toBe(true)

    pool.suppress('lamp')
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.every((light) => light.intensity === 0)).toBe(true)
    pool.unsuppress('lamp')
    await renderer.advanceFrames(10, 1 / 30)
    expect(lights.some((light) => light.intensity > 0)).toBe(true)

    on = false
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.every((light) => light.intensity === 0 && light.visible)).toBe(true)
    on = true
    await renderer.advanceFrames(5, 1 / 30)
    expect(lights.some((light) => light.intensity > 0)).toBe(true)

    nodes.level!.visible = false
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.every((light) => light.intensity === 0)).toBe(true)
    nodes.level!.visible = true
    await renderer.advanceFrames(5, 1 / 30)
    expect(lights.some((light) => light.intensity > 0)).toBe(true)

    nodes[id]!.visible = false
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.every((light) => light.intensity === 0)).toBe(true)
    nodes[id]!.visible = true
    item.layers.set(5)
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.every((light) => light.intensity === 0)).toBe(true)
    item.layers.set(0)
    ceiling.visible = false
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.every((light) => light.intensity === 0)).toBe(true)
    ceiling.visible = true
    useViewer.setState({
      levelMode: 'solo',
      selection: { ...useViewer.getState().selection, levelId: 'level_other' },
    })
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.every((light) => light.intensity === 0)).toBe(true)
    useViewer.setState({
      levelMode: 'stacked',
      selection: { ...useViewer.getState().selection, levelId: null },
    })
    await renderer.advanceFrames(5, 1 / 30)

    pool.register({
      key: 'lamp-next',
      nodeId: id,
      color: '#ff0000',
      distance: 4,
      getWorldPosition: (out) => {
        out.set(4, 5, 6)
        return true
      },
      getIntensity: () => 1,
      isEligible: () => true,
    })
    pool.unregister('lamp')
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.some((light) => light.intensity > 0)).toBe(true)
    pool.unregister('lamp-next')
    await renderer.advanceFrames(30, 1 / 30)
    expect(lights.every((light) => light.intensity === 0 && light.visible)).toBe(true)
    expect(renderer.scene.findAllByType('PointLight').map((entry) => entry.instance)).toEqual(
      lights,
    )
  } finally {
    await renderer.unmount()
  }
})

test('a baked owner suppresses the native pool on its canvas', async () => {
  let canvas: Group | undefined
  function Fixture() {
    canvas = useThree((state) => state.scene) as Group
    return createElement(ItemLightSystem)
  }
  const renderer = await create(createElement(Fixture))
  try {
    expect(renderer.scene.findAllByType('PointLight')).toHaveLength(12)
    await act(async () => useItemLightPool.getState().setBakedCanvas(canvas!, true))
    expect(renderer.scene.findAllByType('PointLight')).toHaveLength(0)
    await act(async () => useItemLightPool.getState().setBakedCanvas(canvas!, false))
    expect(renderer.scene.findAllByType('PointLight')).toHaveLength(12)
  } finally {
    await renderer.unmount()
  }
})

test('HA sources are bounded to eight shadow-casting slots and never fall into unshadowed slots', async () => {
  useViewer.setState({
    shadows: true,
    levelMode: 'stacked',
    selection: { ...useViewer.getState().selection, levelId: null },
  })
  const nodes: Record<AnyNodeId, AnyNode> = {}
  for (let i = 0; i < 9; i++) {
    const id = `item_shadow_${i}` as AnyNodeId
    nodes[id] = { id, type: 'item', visible: true, parentId: null } as AnyNode
    sceneRegistry.nodes.set(id, new Group())
    useItemLightPool.getState().register({
      key: id,
      nodeId: id,
      color: '#ffffff',
      distance: 8,
      requiresOcclusion: true,
      shadowCasterLayer: LOCAL_LIGHT_OCCLUDER_LAYER,
      getWorldPosition: (out) => {
        out.set(i / 10, 1, 0)
        return true
      },
      getIntensity: () => 8,
      isEligible: () => true,
    })
  }
  useScene.setState({ nodes })
  const renderer = await create(createElement(ItemLightSystem))
  try {
    await renderer.advanceFrames(30, 1 / 30)
    const lights = renderer.scene
      .findAllByType('PointLight')
      .map((entry) => entry.instance as PointLight)
    const active = lights.filter((light) => light.intensity > 0)
    expect(active).toHaveLength(8)
    expect(active.every((light) => light.castShadow)).toBe(true)
    expect(lights.filter((light) => light.castShadow)).toHaveLength(8)
    expect(
      active.every((light) => light.shadow.mapSize.x === 512 && light.shadow.camera.far === 8),
    ).toBe(true)
    expect(
      active.every((light) => light.shadow.camera.layers.mask === 1 << LOCAL_LIGHT_OCCLUDER_LAYER),
    ).toBe(true)
    useViewer.setState({ shadows: false })
    await renderer.advanceFrames(1, 1 / 30)
    expect(lights.every((light) => light.intensity === 0)).toBe(true)
  } finally {
    await renderer.unmount()
    useViewer.setState({ shadows: previousViewerState.shadows })
  }
})

test('a newly enabled occluded source reserves a shadow slot even when native lights already occupy it', async () => {
  const id = 'item_mixed' as AnyNodeId
  useViewer.setState({
    shadows: true,
    levelMode: 'stacked',
    selection: { ...previousViewerState.selection, levelId: null },
  })
  useScene.setState({
    nodes: { [id]: { id, type: 'item', visible: true, parentId: null } as AnyNode },
  })
  sceneRegistry.nodes.set(id, new Group())
  const pool = useItemLightPool.getState()
  const register = (key: string, requiresOcclusion: boolean, x: number) =>
    pool.register({
      key,
      nodeId: id,
      color: '#ffffff',
      distance: 8,
      requiresOcclusion,
      shadowCasterLayer: requiresOcclusion ? LOCAL_LIGHT_OCCLUDER_LAYER : undefined,
      getWorldPosition: (out) => {
        out.set(x, 1, 0)
        return true
      },
      getIntensity: () => 2,
      isEligible: () => true,
    })
  register('native-a', false, 0)
  register('native-b', false, 1)
  const renderer = await create(createElement(ItemLightSystem))
  try {
    await renderer.advanceFrames(30, 1 / 30)
    register('occluded', true, 2)
    await renderer.advanceFrames(40, 1 / 30)
    const active = renderer.scene
      .findAllByType('PointLight')
      .map((entry) => entry.instance as PointLight)
      .filter((light) => light.intensity > 0)
    expect(active).toHaveLength(3)
    const occluded = active.find((light) => light.position.x === 2)!
    expect(occluded.castShadow).toBe(true)
    expect(occluded.shadow.camera.layers.mask).toBe(1 << LOCAL_LIGHT_OCCLUDER_LAYER)
    expect(active.map((light) => light.position.x).sort()).toEqual([0, 1, 2])
  } finally {
    await renderer.unmount()
    useViewer.setState({ shadows: previousViewerState.shadows })
  }
})

test('repeated profile changes preserve shadow objects, cap HA direct lights and leave scene/selection untouched', async () => {
  const id = 'item_quality' as AnyNodeId
  useViewer.setState({
    shadows: true,
    levelMode: 'stacked',
    selection: { ...previousViewerState.selection, levelId: null },
  })
  useScene.setState({
    nodes: { [id]: { id, type: 'item', visible: true, parentId: null } as AnyNode },
  })
  sceneRegistry.nodes.set(id, new Group())
  for (let i = 0; i < 9; i++)
    useItemLightPool.getState().register({
      key: `quality:${i}`,
      nodeId: id,
      color: '#ff8800',
      distance: 8,
      requiresOcclusion: true,
      shadowCasterLayer: LOCAL_LIGHT_OCCLUDER_LAYER,
      getWorldPosition: (out) => {
        out.set(i / 10, 1, 0)
        return true
      },
      getIntensity: () => 4,
      isEligible: () => true,
    })
  const make = (profile: GraphicsQuality) =>
    createElement(
      GraphicsQualityContext.Provider,
      { value: GRAPHICS_PROFILES[profile] },
      createElement(ItemLightSystem),
    )
  const renderer = await create(make('medium'))
  const nodes = useScene.getState().nodes
  const selection = useViewer.getState().selection
  try {
    const shadowObjects = renderer.scene
      .findAllByType('PointLight')
      .map((e) => e.instance as PointLight)
      .filter((l) => l.castShadow)
    const maps = shadowObjects.map((light) => {
      const size = GRAPHICS_PROFILES.medium.localShadowSize
      const map = new WebGLRenderTarget(size, size)
      light.shadow.map = map
      return map
    })
    for (const profile of ['low', 'ultra', 'medium', 'high', 'low', 'medium'] as const) {
      await renderer.update(make(profile))
      expect(shadowObjects.map((light) => light.shadow.map)).toEqual(maps)
      expect(maps.every((map) => map.width === GRAPHICS_PROFILES[profile].localShadowSize)).toBe(
        true,
      )
      await renderer.advanceFrames(40, 1 / 30)
      const lights = renderer.scene.findAllByType('PointLight').map((e) => e.instance as PointLight)
      expect(lights.filter((l) => l.castShadow)).toHaveLength(
        GRAPHICS_PROFILES[profile].occludedLights,
      )
      expect(lights.filter((l) => l.intensity > 0)).toHaveLength(
        GRAPHICS_PROFILES[profile].occludedLights,
      )
      expect(lights.filter((l) => l.castShadow && l.shadow.autoUpdate)).toHaveLength(
        GRAPHICS_PROFILES[profile].occludedLights,
      )
      expect(
        lights
          .filter((l) => l.intensity > 0)
          .every(
            (l) => l.castShadow && l.shadow.camera.layers.mask === 1 << LOCAL_LIGHT_OCCLUDER_LAYER,
          ),
      ).toBe(true)
      expect(
        shadowObjects.every(
          (l) => l.shadow.mapSize.x === GRAPHICS_PROFILES[profile].localShadowSize,
        ),
      ).toBe(true)
      expect(useScene.getState().nodes).toBe(nodes)
      expect(useViewer.getState().selection).toBe(selection)
    }
    useViewer.setState({ shadows: false })
    await renderer.advanceFrames(1, 1 / 30)
    expect(
      renderer.scene
        .findAllByType('PointLight')
        .every((l) => (l.instance as PointLight).intensity === 0),
    ).toBe(true)
    expect(shadowObjects.every((l) => !l.shadow.autoUpdate)).toBe(true)
  } finally {
    await renderer.unmount()
    useViewer.setState({ shadows: previousViewerState.shadows })
  }
})
