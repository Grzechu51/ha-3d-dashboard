import { afterEach, expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { ItemNode, sceneRegistry, useLiveNodeOverrides, useScene } from '@pascal-app/core'
import { act, create } from '@react-three/test-renderer'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HA3D_COVER_ASSETS } from '../../lib/ha3d/cover-assets'
import { createEntityBinding } from '../../lib/ha3d/entity-binding'
import { HomeAssistantHassAdapter } from '../../lib/ha3d/hass-adapter'
import {
  getHa3dProjectConfigSnapshot,
  ha3dProjectConfiguration,
  removeEntityBinding,
  upsertEntityBinding,
} from '../../lib/ha3d/project-config'
import { getHomeAssistantRuntimeSnapshot, setHomeAssistantAdapter } from '../../lib/ha3d/runtime'
import Ha3dPresentation from './ha3d-presentation'

const originalScene = useScene.getState()
const originalAdapter = getHomeAssistantRuntimeSnapshot().adapter
const originalConfig = getHa3dProjectConfigSnapshot()
let renderer: Awaited<ReturnType<typeof create>> | undefined
let nodeId: ReturnType<typeof ItemNode.parse>['id'] | undefined

afterEach(async () => {
  await renderer?.unmount()
  renderer = undefined
  if (nodeId) sceneRegistry.nodes.delete(nodeId)
  if (nodeId) useLiveNodeOverrides.getState().clear(nodeId)
  ha3dProjectConfiguration.restore(originalConfig)
  setHomeAssistantAdapter(originalAdapter)
  useScene.setState(originalScene, true)
})

test.each([
  0, 4,
])('live cover %i handles late model arrival, state updates, rebind and removal without persisting motion or calling HA', async (index) => {
  const asset = HA3D_COVER_ASSETS[index]
  const curtain = index === 4
  const axis = curtain ? 'x' : 'y'
  const scaleAt = (position: number) => 1 - (position / 100) * (curtain ? 0.84 : 1)
  const node = ItemNode.parse({ asset, position: [1, 2, 3] })
  nodeId = node.id
  useScene.setState({ nodes: { [node.id]: node } })
  upsertEntityBinding(
    createEntityBinding({
      nodeId: node.id,
      entityId: 'cover.test',
      coverMotion: { axis: 'y', openOffsetMeters: 50, durationMs: 0 },
    }),
  )
  let position = 20
  const hass = () => ({
    states: {
      'cover.test': {
        entity_id: 'cover.test',
        state: 'open',
        attributes: { current_position: position },
      },
      'cover.other': {
        entity_id: 'cover.other',
        state: 'open',
        attributes: { current_position: 70 },
      },
    },
    callService: async () => {
      throw new Error('Presentation must not call services')
    },
  })
  const adapter = new HomeAssistantHassAdapter(hass())
  setHomeAssistantAdapter(adapter)
  renderer = await create(<Ha3dPresentation />)
  await renderer.advanceFrames(1, 1 / 60)
  const bytes = await readFile(new URL(`../../public${asset.src}`, import.meta.url))
  const source = (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
  ).scene
  source.position.fromArray(node.position)
  sceneRegistry.nodes.set(node.id, source)
  await renderer.advanceFrames(1, 1 / 60)
  const fabric = source.getObjectByName(curtain ? 'CoverCurtainLeft' : 'CoverFabric')!
  expect(fabric.scale[axis]).toBeCloseTo(scaleAt(20))
  position = 90
  await act(async () => adapter.updateHass(hass()))
  await renderer.advanceFrames(1, 1 / 60)
  expect(fabric.scale[axis]).toBeCloseTo(scaleAt(90))
  await act(async () =>
    upsertEntityBinding(createEntityBinding({ nodeId: node.id, entityId: 'cover.other' })),
  )
  await renderer.advanceFrames(1, 1 / 60)
  expect(fabric.scale[axis]).toBeCloseTo(scaleAt(70))
  expect(useScene.getState().nodes[node.id]).toBe(node)
  expect(source.position.toArray()).toEqual(node.position)
  await act(async () => removeEntityBinding(node.id, 'cover'))
  expect(fabric.scale[axis]).toBe(1)
  expect(fabric.userData.ha3dCoverPart).toBeUndefined()
})

test('unbound cover width follows live resize overrides after late loading without changing scene data', async () => {
  const asset = HA3D_COVER_ASSETS[2]
  const node = ItemNode.parse({ asset, scale: [2, 1, 1] })
  nodeId = node.id
  useScene.setState({ nodes: { [node.id]: node } })
  ha3dProjectConfiguration.restore({ version: 1, bindings: [] })
  setHomeAssistantAdapter(null)
  renderer = await create(<Ha3dPresentation />)
  await renderer.advanceFrames(1, 1 / 60)
  const bytes = await readFile(new URL(`../../public${asset.src}`, import.meta.url))
  const source = (
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
  ).scene
  sceneRegistry.nodes.set(node.id, source)
  const guide = source.getObjectByName('CoverGuideLeft')!
  for (const scale of [2, 0.5, 1.5]) {
    source.scale.x = scale
    useLiveNodeOverrides.getState().set(node.id, { scale: [scale, 1, 1] })
    await renderer.advanceFrames(1, 1 / 60)
    source.updateMatrixWorld(true)
    expect(new Box3().setFromObject(guide).getSize(new Vector3()).x).toBeCloseTo(0.05)
    expect(useScene.getState().nodes[node.id]).toBe(node)
  }
})
