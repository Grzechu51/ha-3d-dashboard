import { afterEach, expect, test } from 'bun:test'
import { BlockNode, sceneRegistry, useScene } from '@pascal-app/core'
import { useItemLightPool } from '@pascal-app/viewer'
import { act, create } from '@react-three/test-renderer'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Sprite, Vector3 } from 'three'
import { createEntityBinding } from '../../lib/ha3d/entity-binding'
import { HomeAssistantHassAdapter } from '../../lib/ha3d/hass-adapter'
import { removeEntityBinding, upsertEntityBinding } from '../../lib/ha3d/project-config'
import { getHomeAssistantRuntimeSnapshot, setHomeAssistantAdapter } from '../../lib/ha3d/runtime'
import Ha3dPresentation from './ha3d-presentation'

const originalScene = useScene.getState()
const originalAdapter = getHomeAssistantRuntimeSnapshot().adapter
let renderer: Awaited<ReturnType<typeof create>> | undefined
const node = BlockNode.parse({ id: 'block_glow_test' })
const geometry = new BoxGeometry(0.3, 0.3, 0.3)
const material = new MeshBasicMaterial()

afterEach(async () => {
  await renderer?.unmount()
  sceneRegistry.nodes.delete(node.id)
  removeEntityBinding(node.id, 'light')
  setHomeAssistantAdapter(originalAdapter)
  useScene.setState(originalScene, true)
  geometry.dispose()
  material.dispose()
})

test('HA lamp glow stays outside camera bounds, follows visibility and releases its resources', async () => {
  const source = new Mesh(geometry, material)
  source.position.set(2, 1, 3)
  const level = new Group()
  level.add(source)
  sceneRegistry.nodes.set(node.id, source)
  useScene.setState({ nodes: { [node.id]: node } })
  upsertEntityBinding(createEntityBinding({ nodeId: node.id, entityId: 'light.glow_test' }))
  let state = 'on'
  const hass = () => ({
    states: {
      'light.glow_test': { entity_id: 'light.glow_test', state, attributes: { brightness: 128 } },
    },
    callService: async () => {
      throw new Error('Presentation must not send HA service calls')
    },
  })
  const adapter = new HomeAssistantHassAdapter(hass())
  setHomeAssistantAdapter(adapter)
  renderer = await create(<Ha3dPresentation />)
  await renderer.advanceFrames(2, 1 / 60)
  const glow = renderer.scene.instance.children.find(
    (child) => (child as Sprite).isSprite,
  ) as Sprite
  expect(glow).toBeDefined()
  expect(source.children).toHaveLength(0)
  expect(glow.visible).toBe(true)
  expect(glow.material.opacity).toBeCloseTo((128 / 255) * 0.4)
  const registration = [...useItemLightPool.getState().registrations.values()].find(
    (entry) => entry.nodeId === node.id,
  )!
  const position = new Vector3()
  expect(registration.getWorldPosition(position)).toBe(true)
  expect(position.toArray()).toEqual([2, 1, 3])
  expect(registration.getIntensity()).toBeCloseTo((128 / 255) * 8)
  await act(async () =>
    adapter.updateHass({
      ...hass(),
      states: {
        'light.glow_test': {
          entity_id: 'light.glow_test',
          state: 'on',
          attributes: { brightness: 255, rgb_color: [80, 140, 255] },
        },
      },
    }),
  )
  await renderer.advanceFrames(1, 1 / 60)
  expect(useItemLightPool.getState().registrations.get(registration.key)).toBe(registration)
  expect(registration.color).toBe('#508cff')
  expect(registration.getIntensity()).toBe(8)
  level.visible = false
  await renderer.advanceFrames(1, 1 / 60)
  expect(glow.visible).toBe(false)
  level.visible = true
  state = 'off'
  await act(async () => {
    adapter.updateHass(hass())
  })
  await renderer.advanceFrames(1, 1 / 60)
  expect(glow.visible).toBe(false)
  expect(registration.getIntensity()).toBe(0)
  let disposed = false
  glow.material.addEventListener('dispose', () => {
    disposed = true
  })
  await renderer.unmount()
  renderer = undefined
  expect(disposed).toBe(true)
  expect(useItemLightPool.getState().registrations.has(registration.key)).toBe(false)
})
