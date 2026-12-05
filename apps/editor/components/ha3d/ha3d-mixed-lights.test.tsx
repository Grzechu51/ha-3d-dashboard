import { expect, test } from 'bun:test'
import { BlockNode, sceneRegistry, useScene } from '@pascal-app/core'
import { GRAPHICS_PROFILES, ItemLightSystem, useItemLightPool, useViewer } from '@pascal-app/viewer'
import { act, create } from '@react-three/test-renderer'
import { Group, type PointLight } from 'three'
import { GraphicsQualityContext } from '../../../../packages/viewer/dist/components/viewer/graphics-quality-context'
import { createEntityBinding } from '../../lib/ha3d/entity-binding'
import { HomeAssistantHassAdapter } from '../../lib/ha3d/hass-adapter'
import { resolveHomeAssistantLightVisualState } from '../../lib/ha3d/light-state'
import { removeEntityBinding, upsertEntityBinding } from '../../lib/ha3d/project-config'
import { getHomeAssistantRuntimeSnapshot, setHomeAssistantAdapter } from '../../lib/ha3d/runtime'
import Ha3dPresentation from './ha3d-presentation'

for (const profile of ['low', 'medium', 'high', 'ultra'] as const)
  for (const copies of [1, 4])
    for (const colorMode of ['rgb', 'rgbw'])
      test(`${profile}: independent ${colorMode}/CCT updates with ${copies} CCT models`, async () => {
        const originalScene = useScene.getState()
        const originalViewer = useViewer.getState()
        const originalAdapter = getHomeAssistantRuntimeSnapshot().adapter
        const nodes = Array.from({ length: copies + 1 }, (_, index) =>
          BlockNode.parse({ id: `block_mixed_${index}` }),
        )
        const attributes: Record<string, Record<string, unknown>> = {
          cct: {
            color_mode: 'color_temp',
            brightness: 34,
            color_temp_kelvin: 2000,
            rgb_color: [255, 137, 14],
          },
          rgb: {
            color_mode: colorMode,
            brightness: 255,
            rgb_color: [188, 204, 232],
            ...(colorMode === 'rgbw' ? { rgbw_color: [90, 106, 134, 98] } : {}),
          },
        }
        const on = { cct: false, rgb: false }
        const hass = () => ({
          states: Object.fromEntries(
            Object.entries(on).map(([key, enabled]) => {
              const id = `light.mixed_${key}`
              return [
                id,
                {
                  entity_id: id,
                  state: enabled ? 'on' : 'off',
                  attributes: { ...attributes[key] },
                },
              ]
            }),
          ),
          callService: async () => {
            throw new Error('Rendering must not send service calls')
          },
        })
        const adapter = new HomeAssistantHassAdapter(hass())
        useViewer.setState({
          shadows: true,
          levelMode: 'stacked',
          selection: { ...originalViewer.selection, levelId: null },
        })
        useScene.setState({ nodes: Object.fromEntries(nodes.map((node) => [node.id, node])) })
        for (const [index, node] of nodes.entries()) {
          const object = new Group()
          object.position.set(index === copies ? 20 : index * 0.05, 1, 0)
          object.updateMatrixWorld()
          sceneRegistry.nodes.set(node.id, object)
          upsertEntityBinding(
            createEntityBinding({
              nodeId: node.id,
              entityId: `light.mixed_${index === copies ? 'rgb' : 'cct'}`,
            }),
          )
        }
        setHomeAssistantAdapter(adapter)
        const renderer = await create(
          <GraphicsQualityContext.Provider value={GRAPHICS_PROFILES[profile]}>
            <Ha3dPresentation />
            <ItemLightSystem />
          </GraphicsQualityContext.Provider>,
        )
        try {
          const lights = renderer.scene
            .findAllByType('PointLight')
            .map((entry) => entry.instance as PointLight)
          const registrations = new Map(useItemLightPool.getState().registrations)
          for (const [cct, rgb, action] of [
            [true, false, 'A'],
            [true, true, 'A'],
            [false, false, 'reset'],
            [false, true, 'B'],
            [true, true, 'B'],
            [false, true, 'C'],
            [true, true, 'reset'],
            [true, false, 'D'],
            [true, true, 'reset'],
            [true, true, 'E'],
            [true, true, 'F'],
            [false, false, 'G'],
            [true, true, 'G'],
            [false, false, 'G'],
            [true, true, 'G'],
          ] as const) {
            on.cct = cct
            on.rgb = rgb
            if (action === 'E') attributes.rgb = { ...attributes.rgb, rgb_color: [30, 70, 255] }
            if (action === 'F')
              attributes.cct = {
                ...attributes.cct,
                brightness: 128,
                color_temp_kelvin: 5000,
                rgb_color: [255, 228, 206],
              }
            await act(async () => adapter.updateHass(hass()))
            await renderer.advanceFrames(1, 1 / 60)
            const active = lights.filter((light) => light.intensity > 0)
            expect(active.length).toBeLessThanOrEqual(GRAPHICS_PROFILES[profile].occludedLights)
            for (const kind of ['cct', 'rgb'] as const) {
              const owned = active.filter((light) => light.position.x > 10 === (kind === 'rgb'))
              if (!on[kind]) expect(owned).toHaveLength(0)
              else {
                expect(owned).toHaveLength(kind === 'cct' ? copies : 1)
                const visual = resolveHomeAssistantLightVisualState(
                  adapter.getEntity(`light.mixed_${kind}`),
                )
                expect(
                  owned.every(
                    (light) =>
                      light.castShadow && Math.abs(light.intensity - visual.brightness * 8) < 1e-6,
                  ),
                ).toBe(true)
                expect(
                  owned.every((light) => light.color.getHexString() === visual.color.slice(1)),
                ).toBe(true)
              }
            }
            for (const [key, registration] of registrations)
              expect(useItemLightPool.getState().registrations.get(key)).toBe(registration)
          }
        } finally {
          await renderer.unmount()
          for (const node of nodes) {
            sceneRegistry.nodes.delete(node.id)
            removeEntityBinding(node.id, 'light')
          }
          setHomeAssistantAdapter(originalAdapter)
          useScene.setState(originalScene, true)
          useViewer.setState({
            shadows: originalViewer.shadows,
            levelMode: originalViewer.levelMode,
            selection: originalViewer.selection,
          })
        }
      })
