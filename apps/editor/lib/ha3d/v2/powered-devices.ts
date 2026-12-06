import * as pc from 'playcanvas'
import {
  AIRFLOW_COLORS,
  type Airflow,
  type AirflowDevice,
  type AirflowTone,
  airflowOpacity,
  createAirflow,
  hasAirflow,
} from '../airflow'
import type { EntityBinding } from '../entity-binding'
import type { HomeAssistantHassState } from '../hass-adapter'
import {
  advanceLouverAngle,
  type DeviceIndicatorState,
  isPoweredDeviceBinding,
  POWERED_DEVICES,
  type PoweredDeviceKind,
  poweredDeviceStatus,
} from '../powered-device'
import type { PreviewManifest } from './artifact'

export class PreviewPoweredDevices {
  private materials = new Map<DeviceIndicatorState, pc.StandardMaterial>()
  private airflowMaterials = new Map<string, pc.StandardMaterial>()
  private entries: {
    id: string
    kind: PoweredDeviceKind
    entities: string[]
    indicators: { mesh: pc.MeshInstance; original: pc.Material | null }[]
    rotor?: pc.GraphNode | null
    radiansPerSecond: number
    airflow?: {
      kind: AirflowDevice
      entity: pc.Entity
      mesh: pc.Mesh
      instance: pc.MeshInstance
      flow: ReturnType<typeof createAirflow>
      status: Airflow | null
    }
    louver?: { node: pc.GraphNode; rest: pc.Vec3; angle: number; target: number }
  }[] = []

  constructor(
    root: pc.Entity,
    manifest: PreviewManifest,
    bindings: readonly EntityBinding[],
    app?: pc.Application,
  ) {
    for (const object of manifest.objects) {
      const kind = object.poweredDevice
      if (!object.authoredVisible || !kind) continue
      const device = POWERED_DEVICES[kind]
      const model = root.findByName(object.id)
      const lens = model?.findByName(device.indicator) as pc.Entity | undefined
      if (!lens) continue
      const indicators = (lens.findComponents('render') as pc.RenderComponent[]).flatMap(
        (component) => component.meshInstances.map((mesh) => ({ mesh, original: mesh.material })),
      )
      const louver = device.louver ? model?.findByName(device.louver) : null
      const entities = bindings
        .filter((binding) => binding.nodeId === object.id && isPoweredDeviceBinding(kind, binding))
        .map((binding) => binding.entityId)
      let airflow: (typeof this.entries)[number]['airflow']
      if (app && lens.parent && entities.length > 0 && hasAirflow(kind)) {
        const flow = createAirflow(kind)
        const mesh = new pc.Mesh(app.graphicsDevice)
        mesh.clear(true, false)
        mesh.setPositions(flow.positions)
        mesh.setIndices(flow.indices)
        mesh.update()
        const entity = new pc.Entity('Airflow', app)
        entity.enabled = false
        const instance = new pc.MeshInstance(mesh, this.airflowMaterial(kind, 'neutral'), entity)
        instance.pick = false
        entity.addComponent('render', {
          meshInstances: [instance],
          castShadows: false,
          receiveShadows: false,
        })
        lens.parent.addChild(entity)
        airflow = { kind, entity, mesh, instance, flow, status: null }
      }
      this.entries.push({
        id: object.id,
        kind,
        entities,
        indicators,
        airflow,
        rotor: device.rotor ? model?.findByName(device.rotor) : null,
        radiansPerSecond: 0,
        louver: louver
          ? { node: louver, rest: louver.getLocalEulerAngles().clone(), angle: 0, target: 0 }
          : undefined,
      })
    }
    this.states({})
  }

  private airflowMaterial(kind: AirflowDevice, tone: AirflowTone) {
    const opacity = airflowOpacity(kind)
    const key = `${tone}:${opacity}`
    const existing = this.airflowMaterials.get(key)
    if (existing) return existing
    const material = new pc.StandardMaterial()
    material.useLighting = false
    material.useSkybox = false
    material.emissive.fromString(AIRFLOW_COLORS[tone])
    material.opacity = opacity
    material.blendType = pc.BLEND_NORMAL
    material.depthWrite = false
    material.cull = pc.CULLFACE_NONE
    material.update()
    this.airflowMaterials.set(key, material)
    return material
  }

  states(states: Readonly<Record<string, HomeAssistantHassState>>) {
    for (const entry of this.entries) {
      const status = poweredDeviceStatus(
        entry.kind,
        entry.entities.map((id) => states[id]),
      )
      entry.radiansPerSecond = status.radiansPerSecond
      if (entry.airflow) {
        entry.airflow.status = status.airflow
        if (status.airflow) {
          entry.airflow.instance.material = this.airflowMaterial(
            entry.airflow.kind,
            status.airflow.tone,
          )
        }
      }
      if (entry.louver) entry.louver.target = status.louverRadians
      let material = this.materials.get(status.state)
      if (!material) {
        material = new pc.StandardMaterial()
        material.useLighting = false
        material.useSkybox = false
        material.emissive.fromString(status.color)
        material.update()
        this.materials.set(status.state, material)
      }
      for (const { mesh } of entry.indicators) {
        if (mesh.material !== material) mesh.material = material
      }
    }
  }

  tick(delta: number, visibleObjects: ReadonlySet<string>) {
    for (const entry of this.entries) {
      const visible = visibleObjects.has(entry.id)
      const airflow = entry.airflow
      if (airflow) {
        if (
          airflow.flow.advance(delta, airflow.status?.strength ?? 0, visible, airflow.status?.tone)
        ) {
          airflow.mesh.setPositions(airflow.flow.positions)
          airflow.mesh.update()
        }
        airflow.entity.enabled = airflow.flow.visible
      }
      if (!visible) continue
      if (entry.radiansPerSecond > 0)
        entry.rotor?.rotateLocal((delta * entry.radiansPerSecond * 180) / Math.PI, 0, 0)
      const louver = entry.louver
      if (louver && louver.angle !== louver.target) {
        louver.angle = advanceLouverAngle(louver.angle, louver.target, delta)
        louver.node.setLocalEulerAngles(
          louver.rest.x + (louver.angle * 180) / Math.PI,
          louver.rest.y,
          louver.rest.z,
        )
      }
    }
  }

  dispose() {
    for (const entry of this.entries) {
      entry.airflow?.entity.destroy()
      for (const { mesh, original } of entry.indicators) mesh.material = original
      if (entry.louver) entry.louver.node.setLocalEulerAngles(entry.louver.rest)
    }
    for (const material of this.materials.values()) material.destroy()
    for (const material of this.airflowMaterials.values()) material.destroy()
  }
}
