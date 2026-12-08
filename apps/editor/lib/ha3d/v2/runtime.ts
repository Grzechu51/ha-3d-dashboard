import * as pc from 'playcanvas'
import type { AquariumState } from '../aquarium'
import type { EntityBinding } from '../entity-binding'
import type { HomeAssistantHassState } from '../hass-adapter'
import type { SprinklerSettings } from '../sprinkler-asset'
import { PreviewAquariums } from './aquariums'
import {
  type LightMode,
  type PreviewManifest,
  type PreviewQuality,
  QUALITY_PROFILES,
  validateGlb,
} from './artifact'
import { PreviewCamera } from './camera'
import { PreviewCovers } from './covers'
import { PreviewDiagnostics } from './diagnostics'
import { PreviewHighlights } from './highlights'
import { type PreviewGesture, PreviewPress, previewBindings } from './interaction'
import { PreviewLevels } from './levels'
import { type LightTest, PreviewLighting } from './lighting'
import { PreviewMarkers } from './markers'
import { PreviewOpeningContacts } from './opening-contacts'
import { PreviewPicking } from './picking'
import { PreviewPoweredDevices } from './powered-devices'
import { PreviewPresentation } from './presentation'
import type { PreviewSun } from './solar'
import { PreviewSprinklers } from './sprinklers'
import { applyStylizedMaterials, SCENE_LIGHTING, type SceneMood, type SceneStyle } from './stylized'

export async function createPreviewRuntime(
  canvas: HTMLCanvasElement,
  glb: ArrayBuffer,
  manifest: PreviewManifest,
  quality: PreviewQuality,
  signal: AbortSignal,
  labelLayer?: HTMLElement,
  interaction?: {
    bindings: readonly EntityBinding[]
    authoredColors?: ReadonlySet<string>
    authoredTextures?: ReadonlySet<string>
    objectLabelFor?: (id: string) => string | undefined
    sprinklerSettingsFor?: (id: string) => SprinklerSettings
    aquariumFor?: (id: string) => { state: AquariumState; scale: readonly number[] } | undefined
    selectableFor?: (id: string) => boolean
    coverWindowFor?: (id: string) => string | undefined
    onSelect: (objectId: string, gesture: PreviewGesture) => void
    onError: (error: unknown) => void
  },
) {
  validateGlb(glb, manifest)
  signal.throwIfAborted()
  const begin = performance.now()
  const device = (await pc.createGraphicsDevice(canvas, {
    deviceTypes: [pc.DEVICETYPE_WEBGL2],
    antialias: true,
    powerPreference: 'high-performance',
  })) as pc.WebglGraphicsDevice
  if (signal.aborted) {
    device.destroy()
    signal.throwIfAborted()
  }
  const app = new pc.Application(canvas, { graphicsDevice: device })
  const debugRenderer = device.gl.getExtension('WEBGL_debug_renderer_info')
  const hardware = {
    renderer: debugRenderer ? device.gl.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL) : null,
    maxTextureSize: device.gl.getParameter(device.gl.MAX_TEXTURE_SIZE),
    userAgent: navigator.userAgent,
  }
  let asset: pc.Asset | undefined,
    root: pc.Entity | undefined,
    camera: PreviewCamera | undefined,
    lights: PreviewLighting | undefined,
    covers: PreviewCovers | undefined,
    diagnostics: PreviewDiagnostics | undefined,
    presentation: PreviewPresentation | undefined,
    picking: PreviewPicking | undefined,
    markers: PreviewMarkers | undefined,
    highlights: PreviewHighlights | undefined,
    sprinklers: PreviewSprinklers | undefined,
    poweredDevices: PreviewPoweredDevices | undefined,
    aquariums: PreviewAquariums | undefined,
    materials: ReturnType<typeof applyStylizedMaterials> | undefined
  let disposed = false,
    raf = 0,
    lost = false,
    previous: number | null = null
  let profile = quality,
    ceilingsVisible = false
  let contextRestores = 0,
    loadMs = 0,
    lastNotification = 0
  let entityStates: Readonly<Record<string, HomeAssistantHassState>> = {}
  const listeners = new AbortController()
  const subscribers = new Set<() => void>()
  const url = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }))
  const resize = () => {
    if (disposed) return
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, QUALITY_PROFILES[profile].dpr)
    app.setCanvasResolution(
      pc.RESOLUTION_FIXED,
      Math.max(1, Math.round(rect.width * dpr)),
      Math.max(1, Math.round(rect.height * dpr)),
    )
    camera?.resize()
  }
  const observer = new ResizeObserver(resize)
  const dispose = () => {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(raf)
    listeners.abort()
    observer.disconnect()
    subscribers.clear()
    diagnostics?.dispose()
    markers?.dispose()
    picking?.dispose()
    highlights?.dispose()
    sprinklers?.dispose()
    poweredDevices?.dispose()
    aquariums?.dispose()
    if (presentation && camera) {
      camera.entity.camera!.postEffects.removeEffect(presentation)
      presentation.dispose()
    }
    lights?.dispose()
    camera?.dispose()
    root?.destroy()
    materials?.dispose()
    if (asset) {
      asset.unload()
      app.assets.remove(asset)
    }
    app.destroy()
    URL.revokeObjectURL(url)
  }
  try {
    const occluders = new pc.Layer({ name: 'V2 structural occluders' })
    app.scene.layers.push(occluders)
    asset = new pc.Asset('V2 compiled scene', 'container', { url, filename: 'scene.glb' })
    app.assets.add(asset)
    await new Promise<void>((resolve, reject) => {
      const abort = () => reject(new DOMException('Preview closed', 'AbortError'))
      signal.addEventListener('abort', abort, { once: true })
      asset!.ready(() => {
        signal.removeEventListener('abort', abort)
        resolve()
      })
      asset!.once('error', (error: unknown) => {
        signal.removeEventListener('abort', abort)
        reject(new Error(String(error)))
      })
      app.assets.load(asset!)
    })
    signal.throwIfAborted()
    const resource = asset.resource as pc.ContainerResource
    root = resource.instantiateRenderEntity()
    app.root.addChild(root)
    const kinds = new Map(manifest.objects.map((object) => [object.id, object]))
    const cutawayComponents: pc.RenderComponent[] = []
    for (const component of root.findComponents('render') as pc.RenderComponent[]) {
      let owner: pc.Entity | null = component.entity
      while (owner && !kinds.has(owner.name)) owner = owner.parent as pc.Entity | null
      const semantic = owner ? kinds.get(owner.name) : undefined
      component.castShadows = true
      component.receiveShadows = true
      for (const instance of component.meshInstances)
        instance.castShadow = !((instance.material as pc.StandardMaterial).refraction >= 0.95)
      if (semantic?.authoredVisible === false) component.entity.enabled = false
      if (semantic?.type === 'ceiling') {
        component.layers = [occluders.id]
      } else if (semantic?.type === 'roof' || semantic?.type === 'roof-segment') {
        component.layers = [occluders.id]
        cutawayComponents.push(component)
      }
    }
    const levels = new PreviewLevels(root, manifest)
    const bindings = previewBindings(
      manifest,
      interaction?.bindings ?? [],
      interaction?.coverWindowFor,
    )
    covers = new PreviewCovers(root, manifest, interaction?.bindings ?? [])
    const openingContacts = new PreviewOpeningContacts(
      root,
      manifest,
      interaction?.bindings ?? [],
      resource.animations
        .map((animation) => animation.resource)
        .filter((track) => track instanceof pc.AnimTrack),
    )
    const press = new PreviewPress()
    const select = (id: string, gesture: PreviewGesture) => {
      if (
        (!bindings.has(id) && !interaction?.selectableFor?.(id)) ||
        !levels.includes(id) ||
        disposed ||
        lost ||
        document.hidden
      )
        return
      markers?.select(id)
      highlights?.selection(id)
      interaction?.onSelect(id, gesture)
    }
    camera = new PreviewCamera(
      canvas,
      manifest,
      app,
      (x, y, gesture) => {
        if (!interaction || disposed || lost || document.hidden) return
        try {
          const id = picking?.pick(x, y)
          if (id) select(id, gesture)
        } catch (error) {
          interaction.onError(error)
        }
      },
      press,
    )
    camera.entity.camera!.clearColor = new pc.Color().fromString(SCENE_LIGHTING.Day.background)
    materials = applyStylizedMaterials(
      root,
      manifest,
      interaction?.authoredColors,
      interaction?.authoredTextures,
    )
    const tanks = new PreviewAquariums(app)
    aquariums = tanks
    for (const object of manifest.objects) {
      const aquarium = interaction?.aquariumFor?.(object.id)
      const owner = aquarium && root.findByName(object.id)
      if (aquarium && owner)
        tanks.add(owner as pc.Entity, aquarium.state, aquarium.scale, bindings.get(object.id) ?? [])
    }
    const devices = new PreviewPoweredDevices(root, manifest, interaction?.bindings ?? [], app)
    poweredDevices = devices
    lights = new PreviewLighting(app, root, manifest, materials.fixtures, labelLayer, !!interaction)
    if (interaction) {
      const selectable = new Set(bindings.keys())
      for (const object of manifest.objects)
        if (object.authoredVisible && interaction.selectableFor?.(object.id))
          selectable.add(object.id)
      const throughWalls = new Set(
        manifest.objects
          .filter(
            (object) =>
              selectable.has(object.id) &&
              (object.type === 'window' ||
                bindings.get(object.id)?.some(({ domain }) => domain === 'cover')),
          )
          .map(({ id }) => id),
      )
      picking = new PreviewPicking(
        app,
        camera.entity.camera!,
        canvas,
        root,
        manifest,
        selectable,
        throughWalls,
      )
      if (labelLayer)
        markers = new PreviewMarkers(
          root,
          manifest,
          bindings,
          labelLayer,
          select,
          (start, end, cutaway) => lights!.blocks(start, end, cutaway),
          press,
          interaction.objectLabelFor,
        )
    }
    lights.quality(profile)
    presentation = new PreviewPresentation(device, camera.entity.camera!)
    camera.entity.camera!.postEffects.addEffect(presentation)
    if (interaction && bindings.size)
      highlights = new PreviewHighlights(
        app,
        camera.entity.camera!,
        canvas,
        root,
        new Set([
          ...bindings.keys(),
          ...manifest.objects
            .filter((object) => interaction.selectableFor?.(object.id))
            .map(({ id }) => id),
        ]),
      )
    const irrigation = new PreviewSprinklers(
      app,
      root,
      manifest,
      interaction?.bindings ?? [],
      interaction?.sprinklerSettingsFor,
    )
    sprinklers = irrigation
    for (const texture of (asset.resource as pc.ContainerResource & { textures: pc.Asset[] })
      .textures) {
      if (!texture.resource || !materials.preservedTextures.has(texture.resource)) texture.unload()
    }
    diagnostics = new PreviewDiagnostics(device.gl)
    observer.observe(canvas)
    for (const event of ['resize', 'orientationchange'])
      window.addEventListener(event, resize, { signal: listeners.signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        previous = null
        if (document.hidden) diagnostics!.interrupt('page hidden')
        else resize()
      },
      { signal: listeners.signal },
    )
    device.on('devicelost', () => {
      lost = true
      previous = null
      diagnostics!.interrupt('WebGL context lost')
      subscribers.forEach((f) => {
        f()
      })
    })
    device.on('devicerestored', () => {
      lost = false
      contextRestores++
      previous = null
      lights!.contextRestored()
      resize()
      subscribers.forEach((f) => {
        f()
      })
    })
    resize()
    const render = (delta = 1 / 60) => {
      diagnostics!.begin()
      lights!.tick(delta)
      covers!.tick(delta)
      openingContacts.tick(entityStates, delta)
      const visibleObjects = levels.visibleObjects()
      irrigation.tick(entityStates, delta, visibleObjects)
      devices.tick(delta, visibleObjects)
      tanks.tick(delta, entityStates, visibleObjects)
      camera!.entity.camera!.clearColor.copy(lights!.background)
      highlights?.sync(profile)
      app.update(delta)
      app.render()
      // PlayCanvas refreshes its camera matrices in prerender; labels must use that same frame.
      lights!.projectLabels(camera!.entity.camera!, !ceilingsVisible)
      markers?.project(camera!.entity.camera!, canvas, !ceilingsVisible)
    }
    render()
    loadMs = performance.now() - begin
    const loop = (timestamp: number) => {
      if (disposed) return
      raf = requestAnimationFrame(loop)
      if (lost || document.hidden) {
        previous = null
        return
      }
      const start = performance.now()
      render(previous === null ? 1 / 60 : Math.min(0.1, (timestamp - previous) / 1000))
      if (previous !== null)
        diagnostics!.frame(timestamp - previous, performance.now() - start, timestamp)
      previous = timestamp
      if (timestamp - lastNotification > 1000) {
        lastNotification = timestamp
        subscribers.forEach((f) => {
          f()
        })
      }
    }
    raf = requestAnimationFrame(loop)
    const snapshot = () => ({
      ...diagnostics!.snapshot(),
      lights: lights!.snapshot(),
      quality: profile,
      presentation: {
        style: presentation!.style,
        enabled: presentation!.enabled,
        passes: 1,
        aoSamples: 16,
      },
      backend: 'WebGL2',
      engine: `PlayCanvas ${pc.version}`,
      resolution: [canvas.width, canvas.height],
      lightingModel: 'stylized bounded surface response',
      memory: {
        bytes: app.stats.vramTotalBytes,
        provenance: 'engine allocation estimate; not device VRAM',
      },
      loadMs,
      sceneHash: manifest.glb.sha256,
      objects: manifest.objects.length,
      covers: covers!.snapshot(),
      openingContacts: openingContacts.snapshot(),
      sprinklers: irrigation.snapshot(),
      context: lost ? 'lost' : 'ready',
      contextRestores,
      camera: camera!.snapshot(),
      highlights: highlights?.snapshot() ?? null,
      level: levels.snapshot(),
      antialias: device.samples > 1,
      antialiasSamples: device.samples,
      gpuMs: null,
      gpuProvenance: 'not measured',
      hardware,
    })
    return {
      snapshot,
      dispose,
      aquarium(id: string, key: keyof AquariumState, enabled: boolean) {
        tanks.set(id, key, enabled)
      },
      subscribe(callback: () => void) {
        subscribers.add(callback)
        return () => {
          subscribers.delete(callback)
        }
      },
      states(states: Readonly<Record<string, HomeAssistantHassState>>) {
        entityStates = states
        lights!.updateStates(states)
        covers!.updateStates(states)
        devices.states(states)
        markers?.states(states)
      },
      lights(mode: LightMode, test: LightTest, single = 0) {
        lights!.configure(mode, test, single)
      },
      quality(next: PreviewQuality) {
        profile = next
        lights!.quality(next)
        resize()
      },
      style(next: SceneStyle) {
        materials!.style(next)
        presentation!.style = next
      },
      presentationEffects(enabled: boolean) {
        presentation!.enabled = enabled
      },
      camera(view: 'top' | 'iso' | 'fit' | 'front' | 'right') {
        camera!.preset(view)
      },
      projection(orthographic: boolean) {
        camera!.projection(orthographic)
      },
      level(id: string | null) {
        const selected = levels.select(id)
        lights!.level(selected, levels.visibleObjects())
        markers?.select(null)
        highlights?.selection(null)
        press.cancel()
        camera!.frame(levels.bounds())
        return selected
      },
      ceilings(visible: boolean) {
        ceilingsVisible = visible
        for (const component of cutawayComponents)
          component.layers = visible ? [pc.LAYERID_WORLD] : [occluders.id]
      },
      environment(mood: SceneMood) {
        lights!.environment(mood)
        camera!.entity.camera!.clearColor = new pc.Color().fromString(
          SCENE_LIGHTING[mood].background,
        )
      },
      sun(target: PreviewSun) {
        lights!.sun(target)
      },
      labels(visible: boolean) {
        lights!.labels(visible)
        markers?.labels(visible)
      },
      selection(id: string | null) {
        markers?.select(id)
        highlights?.selection(id)
      },
      highlights(enabled: boolean) {
        highlights?.enabled(enabled)
      },
      indicators(visible: boolean) {
        lights!.indicators(visible)
      },
      windowLight(visible: boolean) {
        lights!.windowLight(visible)
      },
      refreshResponse() {
        lights!.refresh()
      },
      invalidateGeometry() {
        lights!.refresh(true)
      },
      moveSource(index: number, position: [number, number, number]) {
        lights!.moveSource(index, position)
      },
      surfaceEvidence() {
        return lights!.evidence()
      },
      surfaceRegions() {
        return lights!.regions(camera!.entity.camera!)
      },
      sourcePositions() {
        return lights!.sources.map((source) => [...source.position])
      },
      async measure(durationMs = 10000) {
        if (lost || document.hidden)
          throw new Error('Measurement requires a visible preview and a ready context')
        const settings = snapshot()
        const result = await diagnostics!.measure(durationMs)
        return {
          ...settings,
          ...result,
          durationMs,
          measuredAt: new Date().toISOString(),
          userAgent: navigator.userAgent,
        }
      },
      pixels() {
        render()
        const pixels = new Uint8Array(canvas.width * canvas.height * 4)
        const gl = device.gl
        const previousReadBuffer = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
        // PlayCanvas resolves MSAA to the canvas; readPixels cannot read the multisample target.
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
        try {
          gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          if (gl.getError() !== gl.NO_ERROR) throw new Error('Preview pixel readback failed')
        } finally {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previousReadBuffer)
        }
        return pixels
      },
      simulateContextLoss() {
        const extension = device.gl.getExtension('WEBGL_lose_context')
        if (!extension) throw new Error('WEBGL_lose_context unavailable')
        extension.loseContext()
        setTimeout(() => {
          if (!disposed) extension.restoreContext()
        }, 1000)
      },
    }
  } catch (error) {
    dispose()
    throw error
  } finally {
    URL.revokeObjectURL(url)
  }
}
export type PreviewRuntime = Awaited<ReturnType<typeof createPreviewRuntime>>
