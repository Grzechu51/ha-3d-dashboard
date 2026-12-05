import * as pc from 'playcanvas'
import type { HomeAssistantHassState } from '../hass-adapter'
import {
  type LightMode,
  lightSourceCount,
  type PreviewEmitter,
  type PreviewManifest,
  type PreviewQuality,
  previewEmitters,
  QUALITY_PROFILES,
  type Vec3Tuple,
} from './artifact'
import { normalizePreviewLight, previewLightStateSignature } from './light-input'
import { type PreviewSun, previewEnvironment } from './solar'
import { SCENE_LIGHTING, type SceneMood } from './stylized'
import { type LampResponse, type SurfaceRanges, SurfaceResponse } from './surface-response'

export type LightTest = 'HA' | 'ON' | 'OFF' | 'single' | 'RGB' | 'RGBW' | 'warm' | 'cool' | 'dim'
const pointVertices = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, 0, -1],
  [0, -1, 0],
] as const
const pointFaces = [
  [0, 1, 2],
  [0, 2, 3],
  [0, 3, 4],
  [0, 4, 1],
  [5, 2, 1],
  [5, 3, 2],
  [5, 4, 3],
  [5, 1, 4],
] as const

export class PreviewLighting {
  readonly sources: PreviewEmitter[]
  mode: LightMode = 'REAL'
  test: LightTest = 'HA'
  single = 0
  mood: SceneMood = 'Day'
  private states: Readonly<Record<string, HomeAssistantHassState>> = {}
  private rig = new pc.Entity('V2 architectural key')
  private points = new pc.Entity('V2 lamp points')
  private pointMesh: pc.Mesh
  private pointColors: Float32Array
  private pointMaterial = new pc.StandardMaterial()
  private surface: SurfaceResponse
  private lamps: LampResponse[] = []
  private count = 0
  private labelNodes: (HTMLDivElement | null)[] = []
  private labelSignature = ''
  private labelsEnabled = true
  private indicatorsEnabled = true
  private windowLightEnabled = true
  private stateSignature = ''
  private stateApplications = 0
  private sunTarget: PreviewSun | null = null
  private sunCurrent: PreviewSun | null = null
  private daylight = 1
  private visibleObjects: ReadonlySet<string> | null = null
  readonly background = new pc.Color().fromString(SCENE_LIGHTING.Day.background)
  constructor(
    private app: pc.Application,
    root: pc.Entity,
    manifest: PreviewManifest,
    private fixtures: Map<string, pc.StandardMaterial[]>,
    private labelLayer?: HTMLElement,
    interactiveLabels = false,
    liveScene?: { ranges: SurfaceRanges; realSourcesOnly: boolean },
  ) {
    this.sources = previewEmitters(
      manifest,
      liveScene?.realSourcesOnly ? manifest.emitters.length : 100,
    )
    app.scene.clusteredLightingEnabled = false
    app.scene.physicalUnits = false
    app.scene.exposure = 1.05
    this.rig.addComponent('light', { type: 'directional', intensity: 1, castShadows: false })
    this.rig.setEulerAngles(48, 32, 0)
    app.root.addChild(this.rig)
    Object.assign(this.pointMaterial, {
      name: 'V2 emissive lamp indicators',
      emissiveVertexColor: true,
      opacityVertexColor: true,
      useLighting: false,
      blendType: pc.BLEND_NORMAL,
      depthWrite: false,
      alphaTest: 0.01,
    })
    this.pointMaterial.diffuse.set(0, 0, 0)
    this.pointMaterial.emissive.set(1, 1, 1)
    this.pointMaterial.update()
    this.pointMesh = new pc.Mesh(app.graphicsDevice)
    this.pointColors = new Float32Array(this.sources.length * 24 * 4)
    if (this.sources.length) {
      this.pointMesh.clear(true, false)
      this.pointMesh.setPositions(this.pointPositions())
      this.pointMesh.setColors(this.pointColors)
      this.pointMesh.update(pc.PRIMITIVE_TRIANGLES)
      this.points.addComponent('render', {
        meshInstances: [new pc.MeshInstance(this.pointMesh, this.pointMaterial, this.points)],
        castShadows: false,
      })
    }
    app.root.addChild(this.points)
    this.surface = new SurfaceResponse(app, root, manifest, this.sources, liveScene?.ranges)
    if (labelLayer)
      this.labelNodes = this.sources.map((source, index) => {
        if (interactiveLabels && !source.testOnly) return null
        const node = document.createElement('div')
        node.style.cssText =
          'position:absolute;left:0;top:0;white-space:nowrap;pointer-events:none;padding:5px 9px;border-radius:12px;font:500 11px system-ui;letter-spacing:.02em;background:#27352feb;color:#f0f2e9;border:1px solid #c4d1bf40;box-shadow:0 2px 6px #101c1820;transform:translate(-10000px,-10000px)'
        node.textContent = `Lamp ${index + 1}`
        labelLayer.append(node)
        return node
      })
    this.environment('Day')
  }
  private pointPositions() {
    return new Float32Array(
      this.sources.flatMap((source) =>
        pointFaces.flatMap((face) =>
          face.flatMap((vertex) =>
            ([0, 1, 2] as const).map(
              (axis) => source.position[axis] + pointVertices[vertex][axis] * 0.065,
            ),
          ),
        ),
      ),
    )
  }
  quality(quality: PreviewQuality) {
    this.surface.rebuild(QUALITY_PROFILES[quality].responseCellMeters)
    if (this.sources.length) this.pointMesh.setPositions(this.pointPositions())
    this.apply()
  }
  environment(mood: SceneMood) {
    this.sunTarget = null
    this.sunCurrent = null
    this.daylight = mood === 'Day' ? 1 : 0
    this.mood = mood
    const base = SCENE_LIGHTING[mood]
    this.app.scene.ambientLight.set(base.ambient[0], base.ambient[1], base.ambient[2])
    this.rig.light!.intensity = base.key
    this.rig.light!.color = new pc.Color().fromString(mood === 'Day' ? '#fff5e6' : '#cedde4')
    this.rig.setEulerAngles(48, 32, 0)
    this.background.fromString(base.background)
    this.apply()
  }
  sun(target: PreviewSun) {
    this.sunTarget = target
  }
  tick(delta: number) {
    const target = this.sunTarget
    if (!target) return
    const current = this.sunCurrent
    const t = current ? 1 - Math.exp(-Math.min(delta, 0.1) * 5) : 1
    const daylight = current
      ? current.daylight + (target.daylight - current.daylight) * t
      : target.daylight
    const direction = new pc.Vec3()
      .lerp(
        new pc.Vec3(...(current?.direction ?? target.direction)),
        new pc.Vec3(...target.direction),
        t,
      )
      .normalize()
    if (
      current &&
      Math.abs(daylight - current.daylight) < 1e-6 &&
      direction
        .clone()
        .sub(new pc.Vec3(...current.direction))
        .lengthSq() < 1e-10
    )
      return
    this.sunCurrent = { daylight, direction: direction.toArray() as Vec3Tuple }
    this.daylight = daylight
    this.mood = daylight >= 0.5 ? 'Day' : 'Night'
    const base = previewEnvironment(daylight)
    this.app.scene.ambientLight.set(...base.ambient)
    this.rig.light!.intensity = base.key
    this.rig.light!.color = new pc.Color(...base.keyColor)
    this.rig.setRotation(new pc.Quat().setFromDirections(pc.Vec3.UP, direction))
    this.background.set(...base.background)
    this.apply()
  }
  updateStates(states: Readonly<Record<string, HomeAssistantHassState>>) {
    this.states = states
    const signature = JSON.stringify(
      this.sources
        .filter((s) => !s.testOnly)
        .map((source) => {
          const state = states[source.entityId]
          return previewLightStateSignature(
            state
              ? { entityId: source.entityId, state: state.state, attributes: state.attributes }
              : undefined,
          )
        }),
    )
    if (signature === this.stateSignature) return
    this.stateSignature = signature
    this.stateApplications++
    this.apply()
  }
  configure(mode: LightMode, test: LightTest, single = 0) {
    this.mode = mode
    this.test = test
    const real = this.sources.filter((s) => !s.testOnly).length
    this.single = Math.max(
      0,
      Math.min(Number.isFinite(single) ? Math.trunc(single) : 0, lightSourceCount(mode, real) - 1),
    )
    this.surface.ensureSources(lightSourceCount(mode, real))
    this.apply()
  }
  private apply(forceSurface = false) {
    const colors = this.pointColors
    this.count = 0
    const limit = lightSourceCount(this.mode, this.sources.filter((s) => !s.testOnly).length)
    for (const materials of this.fixtures.values())
      for (const material of materials) material.emissive.set(0, 0, 0)
    this.lamps = this.sources.map((source, index) => {
      const included = !source.testOnly || index < limit
      const attributes: Record<string, unknown> = { brightness: this.test === 'dim' ? 64 : 255 }
      if (this.test === 'RGB') attributes.rgb_color = [20, 80, 255]
      if (this.test === 'RGBW') attributes.rgbw_color = [20, 80, 255, 80]
      if (this.test === 'warm' || this.test === 'cool')
        attributes.color_temp_kelvin = this.test === 'warm' ? 2700 : 6500
      const state = this.states[source.entityId]
      const visual =
        this.test === 'HA' && !source.testOnly
          ? normalizePreviewLight(
              state
                ? { entityId: state.entity_id, state: state.state, attributes: state.attributes }
                : undefined,
            )
          : normalizePreviewLight({ entityId: source.entityId, state: 'on', attributes })
      const enabled =
        included && this.test !== 'OFF' && (this.test !== 'single' || index === this.single)
      const energy = enabled ? Math.min(2, visual.brightness) : 0,
        color = new pc.Color().fromString(visual.color)
      if (energy > 0) this.count++
      for (let vertex = 0; vertex < 24; vertex++) {
        const shade = energy > 0 ? Math.min(0.85, 0.3 + energy * 0.55) : 0.12
        colors.set(
          [
            color.r * shade,
            color.g * shade,
            color.b * shade,
            included && this.sourceVisible(source) ? 1 : 0,
          ],
          (index * 24 + vertex) * 4,
        )
      }
      if (source.objectId && this.indicatorsEnabled)
        for (const material of this.fixtures.get(source.objectId) ?? []) {
          const emission = material.name === 'ha3d_emitter' ? (source.path ? 3 : 1.5) : 0.42
          material.emissive.r = Math.max(
            material.emissive.r,
            color.r * Math.min(emission, energy * emission),
          )
          material.emissive.g = Math.max(
            material.emissive.g,
            color.g * Math.min(emission, energy * emission),
          )
          material.emissive.b = Math.max(
            material.emissive.b,
            color.b * Math.min(emission, energy * emission),
          )
        }
      const label = this.labelNodes[index]
      if (label) {
        const friendly = state?.attributes?.friendly_name
        label.textContent =
          (source.testOnly
            ? `Test ${index + 1}`
            : typeof friendly === 'string'
              ? friendly
              : `Lamp ${index + 1}`) + (energy > 0 ? ' · ON' : ' · OFF')
        label.style.borderColor = energy > 0 ? '#b5c7b4aa' : '#b2c5c133'
      }
      return { energy, color: [color.r, color.g, color.b] as Vec3Tuple }
    })
    for (const materials of this.fixtures.values())
      for (const material of materials) material.update()
    if (this.sources.length) {
      this.pointMesh.setColors(colors)
      this.pointMesh.update(pc.PRIMITIVE_TRIANGLES, false)
    }
    this.surface.update(
      this.lamps,
      this.mood,
      this.windowLightEnabled,
      this.sunCurrent ? previewEnvironment(this.daylight) : undefined,
      forceSurface,
    )
    this.labelSignature = ''
  }
  refresh(geometryChanged = false) {
    this.surface.rebuild(undefined, geometryChanged)
    if (this.sources.length) this.pointMesh.setPositions(this.pointPositions())
    this.apply()
  }
  moveSource(index: number, position: Vec3Tuple) {
    if (!position.every(Number.isFinite) || !this.sources[index])
      throw new Error('Invalid light position')
    this.sources[index].position = [...position]
    this.refresh()
  }
  labels(enabled: boolean) {
    this.labelsEnabled = enabled
    this.labelSignature = ''
  }
  private sourceVisible(source: PreviewEmitter) {
    return !this.visibleObjects || (!!source.objectId && this.visibleObjects.has(source.objectId))
  }
  level(id: string | null, visibleObjects: ReadonlySet<string>) {
    this.visibleObjects = id ? visibleObjects : null
    this.surface.level(id)
    this.apply()
  }
  contextRestored() {
    this.apply(true)
  }
  indicators(enabled: boolean) {
    this.indicatorsEnabled = enabled
    this.points.enabled = enabled
    this.apply()
  }
  windowLight(enabled: boolean) {
    this.windowLightEnabled = enabled
    this.apply()
  }
  projectLabels(camera: pc.CameraComponent, cutaway: boolean) {
    if (!this.labelLayer) return
    const eye = camera.entity.getPosition().toArray() as Vec3Tuple
    const forward = camera.entity.forward
    const signature =
      eye.join(',') +
      ':' +
      camera.projection +
      ':' +
      camera.orthoHeight +
      ':' +
      this.labelLayer.clientWidth +
      ':' +
      this.labelLayer.clientHeight +
      ':' +
      cutaway +
      ':' +
      this.labelsEnabled
    if (signature === this.labelSignature) return
    this.labelSignature = signature
    const point = new pc.Vec3()
    const limit = lightSourceCount(this.mode, this.sources.filter((s) => !s.testOnly).length)
    this.sources.forEach((source, i) => {
      const label = this.labelNodes[i],
        included = !source.testOnly || i < limit
      if (!label) return
      const projected = camera.worldToScreen(new pc.Vec3(...source.position), point)
      const device = this.app.graphicsDevice,
        width = this.labelLayer!.clientWidth,
        height = this.labelLayer!.clientHeight
      const x = (projected.x * width) / device.clientRect.width,
        y = (projected.y * height) / device.clientRect.height
      const depth =
        (source.position[0] - eye[0]) * forward.x +
        (source.position[1] - eye[1]) * forward.y +
        (source.position[2] - eye[2]) * forward.z
      const rayStart: Vec3Tuple =
        camera.projection === pc.PROJECTION_ORTHOGRAPHIC
          ? [
              source.position[0] - forward.x * depth,
              source.position[1] - forward.y * depth,
              source.position[2] - forward.z * depth,
            ]
          : eye
      const visible =
        this.labelsEnabled &&
        included &&
        this.sourceVisible(source) &&
        depth > camera.nearClip &&
        depth < camera.farClip &&
        x >= 0 &&
        x < width &&
        y >= 0 &&
        y < height &&
        !this.surface.blocks(rayStart, source.position, cutaway)
      label.style.display = visible ? 'block' : 'none'
      if (visible) label.style.transform = `translate(${x + 8}px,${y - 18}px)`
    })
  }
  evidence() {
    return this.surface.evidence()
  }
  blocks(start: Vec3Tuple, end: Vec3Tuple, cutaway: boolean) {
    return this.surface.blocks(start, end, cutaway)
  }
  regions(camera: pc.CameraComponent) {
    const regions = this.surface.regions()
    return {
      sourceRooms: regions.sourceRooms,
      polygons: regions.polygons.map((polygon) =>
        polygon.map((p) => {
          const projected = camera.worldToScreen(new pc.Vec3(p[0], p[1] + 0.008, p[2]))
          const device = this.app.graphicsDevice
          return [
            (projected.x * device.width) / device.clientRect.width,
            device.height - (projected.y * device.height) / device.clientRect.height,
          ]
        }),
      ),
    }
  }
  snapshot() {
    const real = this.sources.filter((s) => !s.testOnly).length
    return {
      mode: this.mode,
      test: this.test,
      singleIndex: this.single,
      active: this.count,
      real,
      visibleReal: this.sources.filter((s) => !s.testOnly && this.sourceVisible(s)).length,
      testSources: lightSourceCount(this.mode, real) - real,
      localShadowLights: 0,
      nativeLights: 1,
      shadowMaps: 0,
      mood: this.mood,
      daylight: this.daylight,
      sunDirection: this.sunCurrent?.direction ?? null,
      windowLight: this.windowLightEnabled,
      stateApplications: this.stateApplications,
      response: this.surface.snapshot(),
    }
  }
  dispose() {
    this.surface.dispose()
    this.rig.destroy()
    this.points.destroy()
    if (!this.sources.length) this.pointMesh.destroy()
    this.pointMaterial.destroy()
    for (const label of this.labelNodes) label?.remove()
  }
}
