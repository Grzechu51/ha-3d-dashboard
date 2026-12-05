import {
  AdditiveBlending,
  Color,
  DataTexture,
  LinearFilter,
  RGBAFormat,
  Sprite,
  Vector3,
} from 'three'
import { texture as textureNode, uniform } from 'three/tsl'
import { SpriteNodeMaterial } from 'three/webgpu'
import type { HomeAssistantLightVisualState } from './light-state'

export function createHa3dLightGlow() {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1)
      const index = (y * size + x) * 4
      pixels[index] = pixels[index + 1] = pixels[index + 2] = 255
      pixels[index + 3] = Math.round(255 * Math.max(0, 1 - radius) ** 3)
    }
  }
  const texture = new DataTexture(pixels, size, size, RGBAFormat)
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  const material = new SpriteNodeMaterial({
    map: texture,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  })
  const emissionColor = uniform(new Color('#ffffff'))
  const emissionStrength = uniform(0)
  ;(material as SpriteNodeMaterial & { emissiveNode: unknown }).emissiveNode = textureNode(texture)
    .a.mul(emissionColor)
    .mul(emissionStrength)
  const sprite = new Sprite(material)
  sprite.raycast = () => {}
  sprite.visible = false
  return {
    sprite,
    emissionColor,
    emissionStrength,
    offset: new Vector3(),
    radius: 0.2,
    dispose: () => {
      sprite.removeFromParent()
      material.dispose()
      texture.dispose()
    },
  }
}

export function updateHa3dLightGlow(
  glow: ReturnType<typeof createHa3dLightGlow>,
  visual: HomeAssistantLightVisualState,
) {
  glow.emissionColor.value.set(visual.color)
  glow.emissionStrength.value = visual.on ? visual.brightness * 0.75 : 0
  glow.sprite.visible = visual.on && visual.brightness > 0
  glow.sprite.material.color.set(visual.color)
  glow.sprite.material.opacity = visual.brightness * 0.4
  glow.sprite.scale.setScalar(Math.max(0.3, glow.radius * 1.8) * (0.65 + visual.brightness * 0.35))
}
