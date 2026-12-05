import * as pc from 'playcanvas'
import type { EntityBinding } from '../entity-binding'
import type { HomeAssistantHassState } from '../hass-adapter'
import { irrigationPowerBindings } from '../irrigation'
import {
  SPRINKLER_EXTENSION_METERS,
  SPRINKLER_HEAD,
  type SprinklerSettings,
  sprinklerSettings,
} from '../sprinkler-asset'
import {
  createSprinklerWater,
  SPRINKLER_WATER_COLOR,
  SPRINKLER_WATER_OPACITY,
  SprinklerMotion,
  sprinklerYaw,
} from '../sprinkler-water'
import type { PreviewManifest } from './artifact'

export class PreviewSprinklers {
  private material?: pc.StandardMaterial
  private entries: {
    id: string
    entities: string[]
    head: pc.GraphNode
    rest: pc.Vec3
    water: pc.Entity
    mesh: pc.Mesh
    spray: ReturnType<typeof createSprinklerWater>
    motion: SprinklerMotion
    settings: SprinklerSettings
  }[] = []

  constructor(
    app: pc.Application,
    root: pc.Entity,
    manifest: PreviewManifest,
    bindings: readonly EntityBinding[],
    settingsFor: (id: string) => SprinklerSettings = () => sprinklerSettings(undefined),
  ) {
    const byNode = irrigationPowerBindings(bindings)
    for (const object of manifest.objects) {
      const entities = byNode.get(object.id)
      if (!object.sprinkler || !object.authoredVisible || !entities) continue
      const head = root.findByName(object.id)?.findByName(SPRINKLER_HEAD)
      if (!head) continue
      if (!this.material) {
        this.material = new pc.StandardMaterial()
        this.material.useLighting = false
        this.material.emissive.fromString(SPRINKLER_WATER_COLOR)
        this.material.opacity = SPRINKLER_WATER_OPACITY
        this.material.blendType = pc.BLEND_NORMAL
        this.material.depthWrite = false
        this.material.cull = pc.CULLFACE_NONE
        this.material.update()
      }
      const spray = createSprinklerWater()
      const mesh = new pc.Mesh(app.graphicsDevice)
      mesh.clear(true, false)
      mesh.setPositions(spray.positions)
      mesh.setIndices(spray.indices)
      mesh.update()
      const water = new pc.Entity('Sprinkler water', app)
      water.enabled = false
      const instance = new pc.MeshInstance(mesh, this.material, water)
      instance.pick = false
      water.addComponent('render', {
        meshInstances: [instance],
        castShadows: false,
        receiveShadows: false,
      })
      head.addChild(water)
      this.entries.push({
        id: object.id,
        entities,
        head,
        rest: head.getLocalPosition().clone(),
        water,
        mesh,
        spray,
        motion: new SprinklerMotion(),
        settings: settingsFor(object.id),
      })
    }
  }

  tick(
    states: Readonly<Record<string, HomeAssistantHassState>>,
    delta: number,
    visible: ReadonlySet<string>,
  ) {
    for (const entry of this.entries) {
      const running = entry.entities.some((entity) => states[entity]?.state === 'on')
      const upload = entry.motion.advance(running, delta, visible.has(entry.id))
      const y = entry.rest.y + entry.motion.extension * SPRINKLER_EXTENSION_METERS
      if (entry.head.getLocalPosition().y !== y)
        entry.head.setLocalPosition(entry.rest.x, y, entry.rest.z)
      if (upload) {
        entry.spray.update(entry.motion.time, entry.settings)
        entry.mesh.setPositions(entry.spray.positions)
        entry.mesh.update()
      }
      entry.water.enabled = entry.motion.spraying
    }
  }

  snapshot() {
    return this.entries.map(({ id, water, motion, settings }) => ({
      objectId: id,
      spraying: water.enabled,
      angle: water.enabled ? (sprinklerYaw(motion.time, settings) * 180) / Math.PI : 0,
      sector: settings.sector,
    }))
  }

  dispose() {
    for (const entry of this.entries) {
      entry.water.destroy()
      entry.head.setLocalPosition(entry.rest)
    }
    this.material?.destroy()
  }
}
