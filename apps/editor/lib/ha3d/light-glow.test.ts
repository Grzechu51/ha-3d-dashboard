import { expect, test } from 'bun:test'
import { createHa3dLightGlow, updateHa3dLightGlow } from './light-glow'
import { resolveHomeAssistantLightVisualState } from './light-state'

test('HA glow follows on, brightness and unavailable without writing entity state', () => {
  const glow = createHa3dLightGlow()
  const entity = {
    entityId: 'light.lamp',
    state: 'on',
    attributes: { brightness: 128, rgb_color: [255, 128, 0] },
  }
  updateHa3dLightGlow(glow, resolveHomeAssistantLightVisualState(entity))
  expect(glow.sprite.visible).toBe(true)
  expect(glow.sprite.material.opacity).toBeCloseTo((128 / 255) * 0.4)
  expect(glow.sprite.material.color.getHexString()).toBe('ff8000')
  expect(glow.emissionColor.value.getHexString()).toBe('ff8000')
  expect(glow.emissionStrength.value).toBeCloseTo((128 / 255) * 0.75)
  updateHa3dLightGlow(glow, resolveHomeAssistantLightVisualState({ ...entity, state: 'off' }))
  expect(glow.sprite.visible).toBe(false)
  expect(glow.sprite.material.opacity).toBe(0)
  expect(glow.emissionStrength.value).toBe(0)
  updateHa3dLightGlow(glow, resolveHomeAssistantLightVisualState(undefined))
  expect(glow.sprite.visible).toBe(false)
  expect(entity.state).toBe('on')
  expect(glow.sprite.material.depthTest).toBe(true)
  let textureDisposed = false
  let materialDisposed = false
  glow.sprite.material.map!.addEventListener('dispose', () => {
    textureDisposed = true
  })
  glow.sprite.material.addEventListener('dispose', () => {
    materialDisposed = true
  })
  glow.dispose()
  expect(textureDisposed && materialDisposed).toBe(true)
})
