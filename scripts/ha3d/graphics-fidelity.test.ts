import { expect, test } from 'bun:test'
import { type AnyNode, type AnyNodeId, sceneRegistry, useScene } from '@pascal-app/core'
import { useThree } from '@react-three/fiber'
import { create } from '@react-three/test-renderer'
import { createElement } from 'react'
import { Group, type PointLight } from 'three'
import { GraphicsQualityContext } from '../../packages/viewer/src/components/viewer/graphics-quality-context'
import { GRAPHICS_PROFILES } from '../../packages/viewer/src/lib/graphics-quality'
import { LOCAL_LIGHT_OCCLUDER_LAYER } from '../../packages/viewer/src/lib/layers'
import { useItemLightPool } from '../../packages/viewer/src/store/use-item-light-pool'
import useViewer from '../../packages/viewer/src/store/use-viewer'
import { ItemLightSystem } from '../../packages/viewer/src/systems/item-light/item-light-system'

async function run(
  profile: keyof typeof GRAPHICS_PROFILES,
  initial: 'west' | 'east',
  order: number[],
) {
  const viewer = useViewer.getState()
  const scene = useScene.getState()
  const pool = useItemLightPool.getState()
  const id = 'block_fidelity_test' as AnyNodeId
  const previousObject = sceneRegistry.nodes.get(id)
  const on = new Set<number>()
  const assigned = () =>
    lights
      .filter((l) => l.intensity > 0)
      .map((l) => l.position.x / 4)
      .sort((a, b) => a - b)
  let camera: ReturnType<typeof useThree>['camera'] | undefined
  let lights: PointLight[] = []
  useScene.setState({ nodes: { [id]: { id, type: 'block', parentId: null } as AnyNode } })
  sceneRegistry.nodes.set(id, new Group())
  useViewer.setState({
    shadows: true,
    levelMode: 'stacked',
    selection: { ...viewer.selection, levelId: null },
  })
  useItemLightPool.setState({
    registrations: new Map(),
    suppressedKeys: new Set(),
    bakedCanvases: new Set(),
  })
  for (let i = 0; i < 6; i++)
    useItemLightPool.getState().register({
      key: `source:${i}`,
      nodeId: id,
      allocationGroup: i === 1 || i === 2 ? 'entity:cct' : `entity:${i}`,
      color: '#ffffff',
      requiresOcclusion: true,
      shadowCasterLayer: LOCAL_LIGHT_OCCLUDER_LAYER,
      distance: 8,
      getWorldPosition: (out) => {
        out.set(i * 4, 2, 0)
        return true
      },
      getIntensity: () => (on.has(i) ? 8 : 0),
      isEligible: () => on.has(i),
    })
  function Fixture() {
    camera = useThree((s) => s.camera)
    return createElement(ItemLightSystem)
  }
  const renderer = await create(
    createElement(
      GraphicsQualityContext.Provider,
      { value: GRAPHICS_PROFILES[profile] },
      createElement(Fixture),
    ),
  )
  const aim = (east: boolean) => {
    camera!.position.set(east ? 24 : -4, 2, 2)
    camera!.lookAt(east ? 20 : 0, 2, 0)
    camera!.updateMatrixWorld()
  }
  try {
    lights = renderer.scene.findAllByType('PointLight').map((l) => l.instance as PointLight)
    aim(initial === 'east')
    if (order.length)
      for (const i of order) {
        on.add(i)
        await renderer.advanceFrames(15, 1 / 30)
      }
    else {
      for (let i = 0; i < 6; i++) on.add(i)
      await renderer.advanceFrames(30, 1 / 30)
    }
    aim(false)
    await renderer.advanceFrames(300, 1 / 30)
    const active = assigned()
    return {
      active,
      omitted: [...on].filter((i) => !active.includes(i)).sort(),
      camera: camera!.matrixWorld.toArray(),
      on: [...on].sort(),
    }
  } finally {
    await renderer.unmount()
    if (previousObject) sceneRegistry.nodes.set(id, previousObject)
    else sceneRegistry.nodes.delete(id)
    useScene.setState(scene, true)
    useViewer.setState(viewer, true)
    useItemLightPool.setState({
      registrations: pool.registrations,
      suppressedKeys: pool.suppressedKeys,
      bakedCanvases: pool.bakedCanvases,
    })
  }
}

test('all physical emitters survive different initial cameras with identical final inputs', async () => {
  for (const profile of ['low', 'medium', 'high', 'ultra'] as const) {
    const west = await run(profile, 'west', [])
    const east = await run(profile, 'east', [])
    expect(west.camera).toEqual(east.camera)
    expect(west.on).toEqual(east.on)
    expect(west.active).toEqual(east.active)
    expect(west.active).toEqual([0, 1, 2, 3, 4, 5])
    expect(west.omitted).toHaveLength(0)
    expect(east.omitted).toHaveLength(west.omitted.length)
  }
})

test('all physical emitters converge without starvation regardless of activation order', async () => {
  for (const profile of ['low', 'medium', 'high', 'ultra'] as const) {
    const forward = await run(profile, 'west', [0, 1, 2, 3, 4, 5])
    const reverse = await run(profile, 'west', [5, 4, 3, 2, 1, 0])
    expect(forward.camera).toEqual(reverse.camera)
    expect(forward.on).toEqual(reverse.on)
    expect(forward.active).toEqual(reverse.active)
    expect(forward.active).toEqual([0, 1, 2, 3, 4, 5])
    expect(reverse.omitted).toHaveLength(0)
  }
})
