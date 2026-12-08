import { sceneRegistry, useScene } from '@pascal-app/core'
import * as pc from 'playcanvas'
import type { Mesh, Object3D } from 'three'
import { readGraphicsPreference } from '../graphics-preferences'
import type { HomeAssistantHassState } from '../hass-adapter'
import { getHa3dProjectConfigSnapshot } from '../project-config'
import { getHomeAssistantRuntimeSnapshot } from '../runtime'
import { getSolarPreference } from '../solar-preferences'
import type { PreviewManifest, PreviewQuality } from './artifact'
import { authoredColorObjects, authoredTextureObjects } from './authored-colors'
import { buildManifest } from './compiler-scene'
import { PreviewLighting } from './lighting'
import { PreviewPresentation } from './presentation'
import { previewSolar } from './solar'
import { applyStylizedMaterials } from './stylized'

export type EditorSurface = {
  source: Mesh
  entity: pc.Entity
  semantic: string | null
  instances: pc.MeshInstance[]
  bases: pc.Material[]
  ranges: { start: number; count: number }[]
  highlight: 'selected' | 'hovered' | null
}

export function livePresentationManifest(root: Object3D) {
  const state = useScene.getState()
  const project = {
    graph: {
      nodes: state.nodes,
      rootNodeIds: state.rootNodeIds,
      collections: state.collections,
      materials: state.materials,
      installedPlugins: state.installedPlugins,
    },
    config: getHa3dProjectConfigSnapshot(),
    identity: { id: 'live-editor', name: 'Live editor', revision: 0 },
    warnings: [],
    missingBindings: [],
  }
  return {
    ...buildManifest(root, project, '', sceneRegistry.nodes),
    // This in-memory presentation has no serialized GLB and is never installed as an artifact.
    glb: { bytes: 0, sha256: '' },
  } as PreviewManifest
}

export class EditorPresentation {
  readonly root: pc.Entity
  private effect: PreviewPresentation
  private effectActive = false
  private style?: ReturnType<typeof applyStylizedMaterials>
  private retiredStyles: ReturnType<typeof applyStylizedMaterials>[] = []
  private rebuildWork = { manifest: 0, materials: 0, occlusion: 0 }
  private lights?: PreviewLighting
  private nodes: unknown
  private config: unknown
  private pending = true
  private changedAt = 0
  private rebuiltAt = -Infinity
  private solarAt = -Infinity
  private runtimeRevision = -1
  private quality = ''
  private rebuilds = 0
  private highlights = new Map<pc.StandardMaterial, pc.StandardMaterial>()
  private styled = new Map<pc.MeshInstance, pc.StandardMaterial>()

  constructor(
    private app: pc.Application,
    private camera: pc.CameraComponent,
  ) {
    this.root = new pc.Entity('Live Soft Premium scene', app)
    app.root.addChild(this.root)
    this.effect = new PreviewPresentation(app.graphicsDevice, camera)
    app.scene.exposure = 1.05
    app.scene.physicalUnits = false
    app.scene.clusteredLightingEnabled = false
  }

  update(scene: Object3D, surfaces: Iterable<EditorSurface>, changed: boolean, capture = false) {
    const all = [...surfaces]
    const drawable = all.some(
      (surface) =>
        surface.semantic &&
        surface.entity.enabled &&
        surface.instances.some((instance) => instance.visible),
    )
    if (drawable !== this.effectActive) {
      if (drawable) this.camera.postEffects.addEffect(this.effect)
      else this.camera.postEffects.removeEffect(this.effect)
      this.effectActive = drawable
    }
    const now = performance.now()
    const nodes = useScene.getState().nodes
    const config = getHa3dProjectConfigSnapshot()
    if (changed || this.nodes !== nodes || this.config !== config) {
      this.nodes = nodes
      this.config = config
      this.pending = true
      this.changedAt = now
    }
    if (this.pending && (now - this.changedAt > 100 || now - this.rebuiltAt > 750 || capture)) {
      this.rebuild(scene, all)
      this.pending = false
      this.rebuiltAt = now
    }
    const runtime = getHomeAssistantRuntimeSnapshot()
    const quality = readGraphicsPreference()
    if (this.lights && this.quality !== quality) {
      this.quality = quality
      this.lights.quality((quality.charAt(0).toUpperCase() + quality.slice(1)) as PreviewQuality)
    }
    if (this.lights && runtime.revision !== this.runtimeRevision) {
      this.runtimeRevision = runtime.revision
      const states: Record<string, HomeAssistantHassState> = {}
      for (const source of this.lights.sources) {
        const state = runtime.adapter?.getEntity(source.entityId)
        if (state)
          states[state.entityId] = {
            entity_id: state.entityId,
            state: state.state,
            attributes: state.attributes,
          }
      }
      this.lights.updateStates(states)
    }
    if (this.lights && now - this.solarAt > 1000) {
      this.solarAt = now
      const site = Object.values(nodes).find((node) => node.type === 'site')
      this.lights.sun(
        previewSolar(
          runtime.adapter?.getSolarContext?.(),
          getSolarPreference(),
          Date.now(),
          site?.type === 'site' ? (site.northRotation ?? 0) : 0,
        ),
      )
    }
    this.lights?.tick(1 / 50)
    const alpha = this.camera.clearColor.a
    if (this.lights) this.camera.clearColor.copy(this.lights.background)
    this.camera.clearColor.a = capture ? alpha : 1
    this.app.scene.exposure = 1.05
    for (const surface of all) {
      if (!surface.semantic) continue
      for (const instance of surface.instances) {
        const base = this.styled.get(instance)
        if (!base) continue
        if (!surface.highlight || capture) {
          instance.material = base
          continue
        }
        let highlighted = this.highlights.get(base)
        if (!highlighted) {
          highlighted = base.clone()
          this.highlights.set(base, highlighted)
        }
        highlighted.emissive.copy(base.emissive)
        const tint =
          surface.highlight === 'selected'
            ? ([0.1, 0.07, 0.02] as const)
            : ([0.02, 0.08, 0.1] as const)
        highlighted.emissive.r += tint[0]
        highlighted.emissive.g += tint[1]
        highlighted.emissive.b += tint[2]
        highlighted.update()
        instance.material = highlighted
      }
    }
  }

  private rebuild(scene: Object3D, surfaces: EditorSurface[]) {
    const start = performance.now()
    this.rebuilds++
    this.lights?.dispose()
    for (const material of this.highlights.values()) material.destroy()
    this.highlights.clear()
    this.styled.clear()
    if (this.style) this.retiredStyles.push(this.style)
    const ranges = new Map<pc.MeshInstance, { start: number; count: number }>()
    for (const surface of surfaces) {
      if (!surface.semantic) continue
      surface.instances.forEach((instance, i) => {
        instance.material = surface.bases[i]!
        ranges.set(instance, surface.ranges[i]!)
      })
    }
    const manifest = livePresentationManifest(scene.getObjectByName('scene-renderer') ?? scene)
    const manifestAt = performance.now()
    const nodes = useScene.getState().nodes
    this.style = applyStylizedMaterials(
      this.root,
      manifest,
      authoredColorObjects(nodes),
      authoredTextureObjects(nodes),
    )
    this.style.style('Soft')
    const materialsAt = performance.now()
    for (const surface of surfaces)
      if (surface.semantic)
        for (const instance of surface.instances)
          this.styled.set(instance, instance.material as pc.StandardMaterial)
    this.lights = new PreviewLighting(
      this.app,
      this.root,
      manifest,
      this.style.fixtures,
      undefined,
      false,
      { ranges, realSourcesOnly: true },
    )
    this.rebuildWork = {
      manifest: manifestAt - start,
      materials: materialsAt - manifestAt,
      occlusion: performance.now() - materialsAt,
    }
    this.quality = ''
    this.runtimeRevision = -1
    this.solarAt = -Infinity
  }

  snapshot() {
    return this.lights
      ? {
          ...this.lights.snapshot(),
          presentationRebuilds: this.rebuilds,
          rebuildWorkMs: this.rebuildWork,
        }
      : null
  }

  finishFrame() {
    // Keep shader variants alive until their replacement materials have rendered once.
    for (const style of this.retiredStyles) style.dispose()
    this.retiredStyles = []
  }

  renderTo<T>(target: pc.RenderTarget, render: () => T): T {
    const queue = this.camera.postEffects
    const previousTarget = this.camera.renderTarget
    const previousDestination = queue.destinationRenderTarget
    if (queue.enabled) {
      queue.destinationRenderTarget = target
      queue.resizeRenderTargets()
    } else this.camera.renderTarget = target
    try {
      return render()
    } finally {
      if (queue.enabled) {
        queue.destinationRenderTarget = previousDestination
        queue.resizeRenderTargets()
      } else this.camera.renderTarget = previousTarget
    }
  }

  dispose() {
    this.lights?.dispose()
    for (const material of this.highlights.values()) material.destroy()
    this.style?.dispose()
    this.finishFrame()
    if (this.effectActive) this.camera.postEffects.removeEffect(this.effect)
    this.effect.dispose()
    this.root.destroy()
  }
}
