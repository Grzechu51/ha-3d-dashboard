import * as pc from 'playcanvas'
import {
  AQUARIUM_BUBBLES,
  AQUARIUM_GLOW,
  type AquariumState,
  aquariumBinding,
  aquariumBubblePose,
} from '../aquarium'
import type { EntityBinding } from '../entity-binding'
import type { HomeAssistantHassState } from '../hass-adapter'

export class PreviewAquariums {
  private readonly entries = new Map<
    string,
    {
      state: AquariumState
      pump?: string
      light?: string
      group: pc.Entity
      glow: pc.Entity
      bubbles: pc.Entity[]
    }
  >()
  private readonly bubble: pc.StandardMaterial
  private readonly lightMaterials: pc.StandardMaterial[]
  private time = 0

  constructor(private readonly app: pc.Application) {
    this.bubble = new pc.StandardMaterial()
    this.bubble.diffuse.set(0.75, 0.95, 1)
    this.bubble.emissive.set(0.24, 0.6, 0.8)
    this.bubble.emissiveIntensity = 0.8
    this.bubble.update()
    this.lightMaterials = AQUARIUM_GLOW.map(({ color, opacity }) => {
      const material = new pc.StandardMaterial()
      material.useLighting = false
      material.useSkybox = false
      material.emissive.fromString(color)
      if (opacity < 1) {
        material.opacity = opacity
        material.depthWrite = false
        material.blendType = pc.BLEND_NORMAL
      }
      material.update()
      return material
    })
  }

  add(
    owner: pc.Entity,
    state: AquariumState,
    scale: readonly number[],
    bindings: readonly EntityBinding[],
  ) {
    const group = new pc.Entity('Aquarium bubbles', this.app)
    group.enabled = false
    group.setLocalScale(scale[0] ?? 1, scale[1] ?? 1, scale[2] ?? 1)
    const light = aquariumBinding(bindings, 'light')
    const pump = aquariumBinding(bindings, 'pump')?.entityId
    const glow = new pc.Entity('Aquarium lighting', this.app)
    glow.enabled = false
    glow.setLocalScale(group.getLocalScale())
    for (const [index, { size, position }] of AQUARIUM_GLOW.entries()) {
      const part = new pc.Entity('Aquarium light', this.app)
      part.addComponent('render', {
        type: 'box',
        material: this.lightMaterials[index],
        castShadows: false,
      })
      part.setLocalPosition(...position)
      part.setLocalScale(...size)
      glow.addChild(part)
    }
    owner.addChild(group)
    owner.addChild(glow)
    this.entries.set(owner.name, {
      state: { ...state },
      light: light?.entityId,
      pump,
      group,
      glow,
      bubbles: [],
    })
  }

  set(id: string, key: keyof AquariumState, enabled: boolean) {
    const entry = this.entries.get(id)
    if (!entry || entry[key]) return
    entry.state[key] = enabled
  }

  tick(
    delta: number,
    states: Readonly<Record<string, HomeAssistantHassState>>,
    visible: ReadonlySet<string>,
  ) {
    this.time = (this.time + delta) % 600
    for (const [id, entry] of this.entries) {
      const glowing = entry.light ? states[entry.light]?.state === 'on' : entry.state.light
      entry.glow.enabled = glowing && visible.has(id)
      const running = entry.pump ? states[entry.pump]?.state === 'on' : entry.state.pump
      entry.group.enabled = running && visible.has(id)
      if (!entry.group.enabled) continue
      if (!entry.bubbles.length) {
        for (let i = 0; i < AQUARIUM_BUBBLES; i++) {
          const bubble = new pc.Entity('Bubble', this.app)
          bubble.addComponent('render', {
            type: 'sphere',
            material: this.bubble,
            castShadows: false,
          })
          entry.group.addChild(bubble)
          entry.bubbles.push(bubble)
        }
      }
      entry.bubbles.forEach((bubble, i) => {
        const { x, y, z, diameter } = aquariumBubblePose(this.time, i)
        bubble.setLocalPosition(x, y, z)
        bubble.setLocalScale(diameter, diameter, diameter)
      })
    }
  }

  dispose() {
    for (const { group, glow } of this.entries.values()) {
      group.destroy()
      glow.destroy()
    }
    this.entries.clear()
    this.bubble.destroy()
    for (const material of this.lightMaterials) material.destroy()
  }
}
