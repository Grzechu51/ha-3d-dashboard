import { expect, test } from 'bun:test'
import { create } from '@react-three/test-renderer'
import type { DirectionalLight } from 'three'
import { LOCAL_LIGHT_OCCLUDER_LAYER } from '../../lib/layers'
import { Lights } from './lights'
import { SceneEnvironment } from './scene-environment'
import { SceneKeyLight } from './scene-key-light'

test('occluded sky fill stays mounted across time changes, suppresses unshadowed fill and restores IBL on release', async () => {
  const source = {
    direction: [1, 0.5, 0] as [number, number, number],
    color: '#fff3d2',
    intensity: 1.8,
    fill: {
      direction: [0.4, 0.8, 0.3] as [number, number, number],
      color: '#c9ddff',
      intensity: 0.4,
    },
    shadowCasterLayer: LOCAL_LIGHT_OCCLUDER_LAYER,
    ambientIntensity: 0,
    hemisphereIntensity: 0,
    environmentIntensity: 0,
  }
  const renderer = await create(
    <>
      <Lights />
      <SceneEnvironment />
      <SceneKeyLight source={source} />
    </>,
  )
  try {
    await renderer.advanceFrames(2, 1 / 60)
    const scene = renderer.scene.instance
    const lights = scene.children.filter(
      (o) => (o as DirectionalLight).isDirectionalLight,
    ) as DirectionalLight[]
    expect(lights).toHaveLength(2)
    for (const light of lights) {
      expect(light.castShadow).toBe(true)
      expect(light.shadow.intensity).toBe(1)
      expect(light.shadow.camera.layers.isEnabled(LOCAL_LIGHT_OCCLUDER_LAYER)).toBe(true)
    }
    expect(
      scene.children
        .filter((o) => (o as any).isAmbientLight || (o as any).isHemisphereLight)
        .every((o) => (o as any).intensity === 0),
    ).toBe(true)
    expect(scene.environmentIntensity).toBe(0)
    source.direction = [-1, 0.4, 0]
    source.intensity = 0
    source.fill.intensity = 0.065
    await renderer.advanceFrames(2, 1 / 60)
    expect(scene.children.filter((o) => (o as DirectionalLight).isDirectionalLight)).toEqual(lights)
    expect(lights[0]!.intensity).toBe(0)
    expect(lights[1]!.intensity).toBe(0.065)
    expect(lights[0]!.position.x).toBeLessThan(lights[0]!.target.position.x)
    await renderer.update(
      <>
        <Lights />
        <SceneEnvironment />
      </>,
    )
    await renderer.advanceFrames(2, 1 / 60)
    expect(scene.environmentIntensity).toBeGreaterThan(0)
  } finally {
    await renderer.unmount()
  }
})

test('an injected key replaces theme directions and blocks its whole direct contribution in shadow', async () => {
  const source = { direction: [1, 0.5, 0], color: '#fff3d2', intensity: 1.8 } as const
  const renderer = await create(
    <>
      <Lights />
      <SceneKeyLight source={source} />
    </>,
  )
  try {
    await renderer.advanceFrames(2, 1 / 60)
    const lights = renderer.scene.instance.children.filter(
      (object) => (object as DirectionalLight).isDirectionalLight,
    ) as DirectionalLight[]
    expect(lights).toHaveLength(1)
    expect(lights[0]!.intensity).toBe(1.8)
    expect(lights[0]!.shadow.intensity).toBe(1)
    expect(lights[0]!.castShadow).toBe(true)
    expect(lights[0]!.position.x - lights[0]!.target.position.x).toBeCloseTo(
      2 * (lights[0]!.position.y - lights[0]!.target.position.y),
    )
    await renderer.update(<Lights />)
    await renderer.advanceFrames(1, 1 / 60)
    expect(
      renderer.scene.instance.children.filter(
        (object) => (object as DirectionalLight).isDirectionalLight,
      ),
    ).toHaveLength(2)
  } finally {
    await renderer.unmount()
  }
})
