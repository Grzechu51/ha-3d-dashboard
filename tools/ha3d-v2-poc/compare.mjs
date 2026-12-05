import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import * as pc from 'playcanvas'
import { normalizeLightInput } from './light-input.ts'

const params = new URLSearchParams(location.search)
const engine = params.get('engine') ?? 'playcanvas'
const width = Number(params.get('width') ?? 1280), height = Number(params.get('height') ?? 720)
const canvas = document.querySelector('#canvas')
canvas.width = width; canvas.height = height
const uv2 = params.get('uv2') === '1'
const manifest = await (await fetch(uv2 ? '/output/manifest-uv2.json' : '/manifest.json')).json()
const glb = await (await fetch(uv2 ? '/output/scene-uv2.glb' : '/scene.glb')).arrayBuffer()
const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', glb)), (byte) => byte.toString(16).padStart(2, '0')).join('')
if (hash !== manifest.glb.sha256) throw new Error('GLB hash mismatch')
const errors = []
window.addEventListener('error', (event) => errors.push(event.message))
const nativeConsoleError = console.error.bind(console)
console.error = (...args) => { errors.push(args.map(String).join(' ')); nativeConsoleError(...args) }
const loadStart = performance.now()
const emitters = manifest.emitters.map((source) => ({ ...source, testOnly: false }))
for (let index = emitters.length; index < 16; index++) {
  const room = manifest.rooms[(index - manifest.emitters.length) % manifest.rooms.length]
  const points = room.polygon
  const center = points.reduce((sum, point) => [sum[0] + point[0] / points.length, sum[1] + point[1] / points.length], [0, 0])
  const position = new THREE.Vector3(center[0] + 0.12 * Math.floor(index / manifest.rooms.length), 2.1, center[1]).applyMatrix4(new THREE.Matrix4().fromArray(room.matrix))
  emitters.push({ id: `stress:${index}`, entityId: `test.stress_${index}`, position: position.toArray(), intensityCandela: 50, rangeMeters: 8, testOnly: true })
}
const objectKinds = new Map(manifest.objects.map((object) => [object.id, object.type]))
const cutaway = new Set(['ceiling', 'roof'])
const COLOR_LAYER = 0, OCCLUDER_LAYER = 1
let renderer, scene, camera, app, sun, gl, sceneRoot, containerAsset
const lights = []
let drawCalls = null, renderedTriangles = null, memory = null
if (engine === 'three') {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1); renderer.setSize(width, height, false)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = manifest.lighting.exposure
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  gl = renderer.getContext()
  scene = new THREE.Scene()
  const asset = await new GLTFLoader().parseAsync(glb, location.href)
  asset.scene.traverse((object) => {
    if (!object.isMesh) return
    let owner = object
    while (owner && !owner.userData.pascalId) owner = owner.parent
    object.castShadow = !(object.material.transmission >= 0.95); object.receiveShadow = true
    if (cutaway.has(objectKinds.get(owner?.userData.pascalId))) object.layers.set(OCCLUDER_LAYER)
  })
  scene.add(asset.scene)
  sceneRoot = asset.scene
  camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 150)
  sun = new THREE.DirectionalLight(0xffffff, 0)
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.1, far: 80 })
  sun.shadow.camera.layers.enable(OCCLUDER_LAYER); sun.shadow.bias = -0.0001
  scene.add(sun, sun.target)
  for (const source of emitters) {
    const light = new THREE.PointLight(0xffffff, 0, source.rangeMeters, 2)
    light.position.fromArray(source.position)
    light.shadow.mapSize.set(256, 256); light.shadow.camera.near = 0.05; light.shadow.camera.far = source.rangeMeters
    light.shadow.camera.layers.enable(OCCLUDER_LAYER); light.shadow.bias = -0.001
    scene.add(light); lights.push(light)
  }
} else if (engine === 'playcanvas') {
  const device = await pc.createGraphicsDevice(canvas, { deviceTypes: [pc.DEVICETYPE_WEBGL2], antialias: false, powerPreference: 'high-performance' })
  app = new pc.Application(canvas, { graphicsDevice: device })
  app.setCanvasResolution(pc.RESOLUTION_FIXED, width, height)
  app.scene.clusteredLightingEnabled = true
  app.scene.physicalUnits = true; app.scene.exposure = manifest.lighting.exposure
  app.scene.ambientLight.set(0, 0, 0)
  Object.assign(app.scene.lighting, { cells: new pc.Vec3(12, 3, 12), maxLightsPerCell: 32, maxLights: 32, shadowAtlasResolution: 3072, atlasSplit: [4], shadowType: pc.SHADOW_PCF3_32F, cookiesEnabled: false, areaLightsEnabled: false })
  const occluders = new pc.Layer({ name: 'POC structural occluders' })
  app.scene.layers.push(occluders)
  const url = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }))
  const asset = new pc.Asset('shared scene', 'container', { url, filename: 'scene.glb' })
  app.assets.add(asset)
  await new Promise((resolve, reject) => { asset.ready(resolve); asset.on('error', reject); app.assets.load(asset) })
  URL.revokeObjectURL(url)
  const root = asset.resource.instantiateRenderEntity()
  app.root.addChild(root)
  sceneRoot = root; containerAsset = asset
  for (const component of root.findComponents('render')) {
    let owner = component.entity
    while (owner && !objectKinds.has(owner.name)) owner = owner.parent
    component.castShadows = true; component.receiveShadows = true
    for (const instance of component.meshInstances) instance.castShadow = !(instance.material.refraction >= 0.95)
    if (cutaway.has(objectKinds.get(owner?.name))) component.layers = [occluders.id]
  }
  const entity = new pc.Entity('POC camera')
  entity.addComponent('camera', { fov: 45, nearClip: 0.1, farClip: 150, toneMapping: pc.TONEMAP_ACES, gammaCorrection: pc.GAMMA_SRGB, aperture: 1, shutter: 1.2, sensitivity: 100 })
  entity.camera.renderSceneColorMap = true
  app.root.addChild(entity); camera = entity
  sun = new pc.Entity('POC sun')
  sun.addComponent('light', { type: 'directional', color: new pc.Color(1, 1, 1), luminance: 0, castShadows: true, shadowResolution: 2048, shadowDistance: 30, normalOffsetBias: 0.02, shadowBias: 0.1, layers: [pc.LAYERID_WORLD, occluders.id] })
  app.root.addChild(sun)
  for (const source of emitters) {
    const light = new pc.Entity(source.id)
    light.setPosition(...source.position)
    light.addComponent('light', { type: 'omni', luminance: 0, range: source.rangeMeters, falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED, shadowResolution: 256, normalOffsetBias: 0.02, shadowBias: 0.1, layers: [pc.LAYERID_WORLD, occluders.id] })
    app.root.addChild(light); lights.push(light)
  }
  gl = device.gl
} else throw new Error(`Unknown engine ${engine}`)

const roomBounds = new THREE.Box3()
for (const room of manifest.rooms) for (const point of room.polygon) roomBounds.expandByPoint(new THREE.Vector3(point[0], 0, point[1]).applyMatrix4(new THREE.Matrix4().fromArray(room.matrix)))
const target = roomBounds.getCenter(new THREE.Vector3()).toArray()
target[1] = 0.8
let current = { count: 6, time: 'night', color: 'white', shadows: 'all', view: 'perspective' }
function setCamera(view = current.view) {
  current.view = view
  const position = view === 'top' ? [target[0], 17, target[2] + 0.001] : [target[0] + 9, 11, target[2] + 11]
  if (renderer) { camera.position.fromArray(position); camera.lookAt(...target); camera.updateMatrixWorld() }
  else { camera.setPosition(...position); camera.lookAt(...target) }
  if (renderer) sun.shadow.needsUpdate = true
  else if (current.shadows === 'cached') sun.light.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME
  return { position, target, fov: 45, projection: 'perspective' }
}
function apply(input = {}) {
  current = { ...current, ...input }
  const count = Number(current.count)
  const shadowBudget = ['all', 'cached'].includes(current.shadows) ? count : Number(current.shadows)
  let rgb = [255, 255, 255], kelvin
  if (current.color === 'rgb') rgb = [20, 80, 255]
  if (current.color === 'rgbw') rgb = undefined
  if (current.color === 'warm') { rgb = undefined; kelvin = 2700 }
  if (current.color === 'cool') { rgb = undefined; kelvin = 6500 }
  const visual = normalizeLightInput({ brightness: current.color === 'dim' ? 64 : 255, rgb_color: rgb, rgbw_color: current.color === 'rgbw' ? [20, 80, 255, 80] : undefined, color_temp_kelvin: kelvin })
  const color = new THREE.Color(visual.color)
  lights.forEach((light, index) => {
    const intensity = index < count ? emitters[index].intensityCandela * visual.brightness : 0
    if (renderer) { light.visible = index < count; light.intensity = intensity; light.color.copy(color); light.castShadow = index < shadowBudget }
    else { light.enabled = index < count; light.light.luminance = intensity * 4 * Math.PI; light.light.color = new pc.Color().fromString(visual.color); light.light.castShadows = index < shadowBudget }
    if (renderer) { light.shadow.autoUpdate = current.shadows !== 'cached'; light.shadow.needsUpdate = true }
    else { light.light.shadowUpdateMode = current.shadows === 'cached' ? pc.SHADOWUPDATE_THISFRAME : pc.SHADOWUPDATE_REALTIME; light.light.affectLightmapped = true }
  })
  const daylight = current.time === 'day' ? 3 : current.time === 'dusk' ? 0.35 : 0.015
  const direction = current.time === 'dusk' ? [-1, 0.12, -0.6] : [-0.7, 1, -0.6]
  const sunColor = current.time === 'day' ? 0xfff1d6 : current.time === 'dusk' ? 0xffa050 : 0x7589b3
  if (renderer) {
    sun.intensity = daylight; sun.color.setHex(sunColor)
    sun.position.copy(new THREE.Vector3().fromArray(target).add(new THREE.Vector3().fromArray(direction).normalize().multiplyScalar(25)))
    sun.target.position.fromArray(target)
    scene.background = new THREE.Color(current.time === 'day' ? 0xc1cede : 0x141923)
  } else {
    sun.light.luminance = daylight; sun.light.color = new pc.Color().fromString(`#${sunColor.toString(16).padStart(6, '0')}`)
    const aim = new THREE.Vector3().fromArray(target)
    const origin = aim.clone().add(new THREE.Vector3().fromArray(direction).normalize().multiplyScalar(25))
    sun.setPosition(...origin.toArray()); sun.lookAt(...aim.toArray()); sun.rotateLocal(90, 0, 0)
    camera.camera.clearColor = new pc.Color().fromString(current.time === 'day' ? '#c1cede' : '#141923')
  }
  setCamera()
  if (renderer) sun.shadow.autoUpdate = current.shadows !== 'cached'
  for (const key of ['count', 'time', 'color', 'shadows']) document.querySelector(`#${key}`).value = String(current[key])
}
let submittedCalls = 0, submittedTriangles = 0
for (const [name, instancesAt] of [['drawElements', null], ['drawArrays', null], ['drawElementsInstanced', 4], ['drawArraysInstanced', 3]]) {
  const original = gl[name].bind(gl)
  gl[name] = (...args) => {
    submittedCalls++
    if (args[0] === gl.TRIANGLES) submittedTriangles += args[name.startsWith('drawArrays') ? 2 : 1] / 3 * (instancesAt === null ? 1 : args[instancesAt])
    return original(...args)
  }
}
function render() {
  submittedCalls = 0; submittedTriangles = 0
  if (renderer) {
    renderer.render(scene, camera)
    drawCalls = renderer.info.render.calls; renderedTriangles = renderer.info.render.triangles
    memory = { textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, bytes: null }
  } else {
    app.update(1 / 60); app.render()
    memory = { bytes: app.stats.vramTotalBytes, provenance: 'engine allocation estimate; not device VRAM' }
  }
  drawCalls = submittedCalls; renderedTriangles = submittedTriangles
}
apply(); render()
const firstRenderMs = performance.now() - loadStart
const firstSubmitSinceNavigationMs = performance.now()
const debug = gl.getExtension('WEBGL_debug_renderer_info')
const hardware = { renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null, maxFragmentSamplers: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), userAgent: navigator.userAgent }
const extension = gl.getExtension('EXT_disjoint_timer_query_webgl2')
let recording = null, previous = null
function loop(timestamp) {
  requestAnimationFrame(loop)
  const begin = performance.now()
  let query
  if (recording && extension) { query = gl.createQuery(); gl.beginQuery(extension.TIME_ELAPSED_EXT, query) }
  render()
  if (query) gl.endQuery(extension.TIME_ELAPSED_EXT)
  const cpu = performance.now() - begin
  if (recording) {
    if (previous !== null) recording.frames.push({ frameMs: timestamp - previous, cpuSubmitMs: cpu, drawCalls, renderedTriangles })
    if (query) recording.queries.push(query)
    if (performance.now() >= recording.end) {
      const finished = recording; recording = null
      const gpu = []
      const finish = () => {
        const disjoint = extension && gl.getParameter(extension.GPU_DISJOINT_EXT)
        for (const q of finished.queries) {
          if (!disjoint && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
          gl.deleteQuery(q)
        }
        const avg = (values) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
        const frameTimes = finished.frames.map((frame) => frame.frameMs).sort((a, b) => a - b)
        const evidence = {
          engine, versions: { playcanvas: pc.version, three: THREE.REVISION }, backend: 'WebGL2', sceneHash: hash, sourceHash: manifest.source.sha256,
          settings: finished.settings, camera: setCamera(), resolution: [width, height], hardware, firstRenderMs, firstSubmitSinceNavigationMs,
          frames: finished.frames.length, meanFrameMs: avg(frameTimes), p95FrameMs: frameTimes[Math.ceil(frameTimes.length * 0.95) - 1] ?? null,
          fps: 1000 / avg(frameTimes), cpuSubmitMs: avg(finished.frames.map((frame) => frame.cpuSubmitMs)), gpuMs: avg(gpu), gpuSamples: gpu.length,
          gpuProvenance: gpu.length ? 'EXT_disjoint_timer_query_webgl2; available non-disjoint results' : 'unavailable',
          drawCalls: avg(finished.frames.map((frame) => frame.drawCalls)), renderedTriangles: avg(finished.frames.map((frame) => frame.renderedTriangles)), memory,
          shadowQuality: { localFacePixels: 256, sunPixels: 2048, playcanvasAtlasPixels: 3072, exposure: renderer ? renderer.toneMappingExposure : camera.camera.camera.getExposure() },
          realEmitters: manifest.emitters.length, activeSources: finished.settings.count, shadowSources: ['all', 'cached'].includes(finished.settings.shadows) ? finished.settings.count : Number(finished.settings.shadows),
          activeTestSources: Math.max(0, finished.settings.count - manifest.emitters.length), errors: errors.slice(), newErrors: errors.slice(finished.errorsBefore),
          raw: finished.frames,
        }
        finished.resolve(evidence)
      }
      setTimeout(finish, 100)
    }
  }
  previous = timestamp
}
requestAnimationFrame(loop)
function measure(durationMs = 3000) {
  if (recording) throw new Error('Measurement already running')
  if (document.hidden) throw new Error('Measurement requires a visible foreground tab')
  return new Promise((resolve) => { recording = { end: performance.now() + durationMs, frames: [], queries: [], settings: { ...current }, errorsBefore: errors.length, resolve }; previous = null })
}
window.poc = { apply, setCamera, measure, manifest, emitters, errors, render, snapshot: () => ({ engine, current, drawCalls, renderedTriangles, memory, hardware, firstRenderMs, sceneHash: hash }) }
document.querySelector('#engine').textContent = `${engine} · WebGL2 · identical GLB ${hash.slice(0, 10)}${uv2 ? ' · offline UV2' : ''}`
document.querySelector('#status').textContent = `${manifest.emitters.length} real sources, ${emitters.length - manifest.emitters.length} labelled stress sources. Exposure 1. No ambient/GI. Full structural shadow casters.`
document.querySelector('#apply').onclick = () => apply({ count: Number(document.querySelector('#count').value), time: document.querySelector('#time').value, color: document.querySelector('#color').value, shadows: document.querySelector('#shadows').value })
for (const view of ['top', 'perspective']) document.querySelector(`#${view}`).onclick = () => setCamera(view)
document.querySelector('#off').onclick = () => apply({ count: 0 })
document.querySelector('#measure').onclick = async () => { const evidence = await measure(); document.querySelector('#status').textContent = JSON.stringify({ ...evidence, raw: undefined }, null, 2); await fetch('/output/evidence.json', { method: 'PUT', body: JSON.stringify(evidence, null, 2) }) }

const settle = () => new Promise((resolve) => setTimeout(resolve, 500))
function pixels() {
  render()
  const data = new Uint8Array(width * height * 4)
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data)
  let red = 0, green = 0, blue = 0
  for (let i = 0; i < data.length; i += 4) { red += data[i]; green += data[i + 1]; blue += data[i + 2] }
  return { red, green, blue, data }
}
function difference(a, b) {
  let changed = 0, absolute = 0
  for (let i = 0; i < a.length; i += 4) {
    const delta = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
    absolute += delta
    if (delta > 6) changed++
  }
  return { changedPixels: changed, meanAbsoluteRgb: absolute / (width * height * 3) }
}
document.querySelector('#suite').onclick = async () => {
  const controls = [...document.querySelectorAll('button,select')]
  controls.forEach((control) => { control.disabled = true })
  const results = [], functional = []
  try {
    for (const count of [1, 4, 6, 8, 12, 16, 16]) {
      document.querySelector('#status').textContent = `Running ${engine}: ${count} active / ${count} shadow sources`
      apply({ count, time: 'night', color: 'white', shadows: 'all', view: 'perspective' })
      await settle(); results.push(await measure(2500))
    }
    for (const shadows of ['4', '0', 'cached']) {
      apply({ count: 16, shadows }); await settle(); results.push(await measure(2500))
    }
    apply({ count: 0, time: 'night', shadows: 'all', view: 'top' }); await settle()
    const dark = pixels()
    for (let i = 0; i < 16; i++) {
      apply({ count: 16 })
      lights.forEach((light, index) => { if (renderer) light.visible = index === i; else light.enabled = index === i })
      await settle()
      const lit = pixels()
      functional.push({ source: emitters[i].id, testOnly: emitters[i].testOnly, ...difference(lit.data, dark.data) })
    }
    const colors = []
    for (const color of ['white', 'rgb', 'rgbw', 'warm', 'cool', 'dim']) {
      apply({ count: 6, color }); await settle()
      const { data, ...sums } = pixels(); colors.push({ color, ...sums })
    }
    apply({ count: 12, color: 'white', shadows: 'all' }); await settle()
    const before = pixels()
    lights.forEach((light) => { if (renderer) light.visible = false; else light.enabled = false })
    for (let i = 11; i >= 0; i--) { if (renderer) lights[i].visible = true; else lights[i].enabled = true }
    await settle()
    const reverseActivation = difference(pixels().data, before.data)
    setCamera('perspective'); await settle(); setCamera('top'); await settle()
    const cameraReturn = difference(pixels().data, before.data)
    const evidence = { results, functional, colors, reverseActivation, cameraReturn, emitters, errors, caveat: 'Pixel differences establish visible contributions, not correctness of occlusion or colorimetry.' }
    await fetch(`/output/suite-${engine}.json`, { method: 'PUT', body: JSON.stringify(evidence, null, 2) })
    document.querySelector('#status').textContent = `Suite saved: ${results.length} benchmarks; ${functional.filter((source) => source.changedPixels > 0).length}/16 individually visible sources; ${errors.length} errors`
  } catch (error) {
    console.error(error); document.querySelector('#status').textContent = String(error)
  } finally { controls.forEach((control) => { control.disabled = false }) }
}

document.querySelector('#supplement').onclick = async () => {
  document.querySelector('#supplement').disabled = true
  try {
    apply({ count: 6, time: 'night', shadows: 'cached', view: 'perspective' }); await settle()
    const cachedSix = await measure(2500)
    const onOff = []
    for (const count of [0, 6, 0, 6]) {
      const begin = performance.now(); apply({ count })
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      onOff.push({ count, cpuToSecondAnimationFrameMs: performance.now() - begin })
    }
    const beginSwap = performance.now()
    if (renderer) {
      const next = (await new GLTFLoader().parseAsync(glb, location.href)).scene
      next.traverse((object) => {
        if (!object.isMesh) return
        let owner = object
        while (owner && !owner.userData.pascalId) owner = owner.parent
        object.castShadow = !(object.material.transmission >= 0.95); object.receiveShadow = true
        if (cutaway.has(objectKinds.get(owner?.userData.pascalId))) object.layers.set(OCCLUDER_LAYER)
      })
      scene.remove(sceneRoot)
      sceneRoot.traverse((object) => {
        if (!object.isMesh) return
        object.geometry.dispose()
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          for (const value of Object.values(material)) if (value?.isTexture) value.dispose()
          material.dispose()
        }
      })
      sceneRoot = next; scene.add(next)
    } else {
      const url = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }))
      const nextAsset = new pc.Asset('scene swap', 'container', { url, filename: 'scene.glb' })
      app.assets.add(nextAsset)
      await new Promise((resolve, reject) => { nextAsset.ready(resolve); nextAsset.on('error', reject); app.assets.load(nextAsset) })
      URL.revokeObjectURL(url)
      const next = nextAsset.resource.instantiateRenderEntity()
      const occluders = app.scene.layers.getLayerByName('POC structural occluders')
      for (const component of next.findComponents('render')) {
        let owner = component.entity
        while (owner && !objectKinds.has(owner.name)) owner = owner.parent
        component.castShadows = true; component.receiveShadows = true
        for (const instance of component.meshInstances) instance.castShadow = !(instance.material.refraction >= 0.95)
        if (cutaway.has(objectKinds.get(owner?.name))) component.layers = [occluders.id]
      }
      sceneRoot.destroy(); containerAsset.unload(); app.assets.remove(containerAsset)
      sceneRoot = next; containerAsset = nextAsset; app.root.addChild(next)
    }
    apply({ count: 6 }); render()
    const sceneSwapToFirstSubmitMs = performance.now() - beginSwap
    const evidence = { cachedSix, onOff, sceneSwapToFirstSubmitMs, sceneHash: hash, sameAssetReparse: true, errors }
    await fetch(`/output/supplement-${engine}.json`, { method: 'PUT', body: JSON.stringify(evidence, null, 2) })
    document.querySelector('#status').textContent = `Supplement saved: cached six ${cachedSix.fps.toFixed(1)} FPS; same-asset scene swap ${sceneSwapToFirstSubmitMs.toFixed(1)} ms`
  } catch (error) { console.error(error); document.querySelector('#status').textContent = String(error) }
  finally { document.querySelector('#supplement').disabled = false }
}

document.querySelector('#bake').onclick = async () => {
  if (!app || !uv2) { document.querySelector('#status').textContent = 'Native PlayCanvas bake requires ?engine=playcanvas&uv2=1'; return }
  document.querySelector('#bake').disabled = true
  try {
    apply({ count: 6, time: 'day', shadows: 'cached', view: 'top' }); await settle()
    const before = await measure(2500)
    const beforePixels = pixels(), begin = performance.now()
    const components = sceneRoot.findComponents('render')
    for (const component of components) {
      component.castShadowsLightmap = component.meshInstances.some((instance) => instance.castShadow)
      component.lightmapped = component.meshInstances.every((instance) => instance.mesh.vertexBuffer.format.hasUv(1))
    }
    app.scene.lightmapMaxResolution = 128; app.scene.lightmapSizeMultiplier = 8
    app.scene.ambientBake = true; app.scene.ambientBakeNumSamples = 8
    app.scene.ambientLight.set(0.08, 0.08, 0.08); app.scene.ambientLuminance = 1
    sun.light.bake = true; sun.light.bakeDir = false; sun.light.affectDynamic = false
    for (const light of lights) { light.light.bake = false; light.light.affectLightmapped = true }
    app.lightmapper.bake(null, pc.BAKE_COLOR)
    for (const component of components) for (const instance of component.meshInstances) instance.castShadow = !(instance.material.refraction >= 0.95)
    const bakeMs = performance.now() - begin
    app.scene.ambientLight.set(0, 0, 0)
    sun.light.bake = false; sun.enabled = false
    await settle()
    const after = await measure(2500), visualChange = difference(pixels().data, beforePixels.data)
    const evidence = { before, after, bakeMs, lightmappedComponents: components.filter((component) => component.lightmapped).length, stats: app.lightmapper.stats, visualChange, scope: 'Native direct solar + ambient occlusion bake; not GI. HA lights remain dynamic. Daytime map only.' }
    await fetch('/output/bake-playcanvas.json', { method: 'PUT', body: JSON.stringify(evidence, null, 2) })
    document.querySelector('#status').textContent = `Native bake saved: ${evidence.lightmappedComponents} components; ${bakeMs.toFixed(0)} ms; ${before.fps.toFixed(1)} → ${after.fps.toFixed(1)} FPS. Day map; no HA state baked.`
  } catch (error) { console.error(error); document.querySelector('#status').textContent = String(error) }
  finally { document.querySelector('#bake').disabled = false }
}
