import * as pc from 'playcanvas'
import { getHa3dSilhouetteSize, HIGHLIGHT_CONTOUR } from '../highlight-style'
import type { PreviewQuality } from './artifact'

const vertex = `
attribute vec3 aPosition;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
void main() { gl_Position = matrix_viewProjection * matrix_model * vec4(aPosition, 1.0); }
`
const fragment = `
uniform vec3 uObjectMask;
void main() { gl_FragColor = vec4(uObjectMask, 1.0); }
`

export function createPreviewHighlightMask(
  components: readonly pc.RenderComponent[],
  objectIds: ReadonlySet<string>,
) {
  const ids = new Map([...objectIds].map((id, i) => [id, i + 1]))
  const material = new pc.ShaderMaterial({
    uniqueName: 'HA3D logical object mask',
    attributes: { aPosition: pc.SEMANTIC_POSITION },
    vertexGLSL: vertex,
    fragmentGLSL: fragment,
  })
  material.cull = pc.CULLFACE_NONE
  const entries = components.flatMap((component) => {
    let owner: pc.GraphNode | null = component.entity
    while (owner && !ids.has(owner.name)) owner = owner.parent
    const id = owner ? ids.get(owner.name) : undefined
    if (!id || !owner) return []
    const objectId = owner.name
    const color = new Float32Array([(id & 255) / 255, ((id >> 8) & 255) / 255, 0])
    return component.meshInstances.flatMap((source) => {
      if (!source.mesh) return []
      const proxy = new pc.MeshInstance(source.mesh, material, source.node)
      proxy.castShadow = false
      proxy.pick = false
      proxy.setParameter('uObjectMask', color)
      return [{ component, source, proxy, objectId, color }]
    })
  })
  return {
    entries,
    sync(layers: readonly number[], selected: string | null) {
      for (const entry of entries) {
        entry.color[2] = entry.objectId === selected ? 1 : 0
        entry.proxy.visible =
          entry.component.enabled &&
          entry.component.entity.enabled &&
          entry.source.visible &&
          entry.component.layers.some((layer) => layers.includes(layer))
      }
    },
    dispose() {
      for (const { proxy } of entries) proxy.destroy()
      material.destroy()
    },
  }
}

const glslVec = (v: readonly number[]) => `vec${v.length}(${v.map((n) => n.toFixed(9)).join(',')})`
const coverageFragment = `
varying vec2 vUv0;
uniform sampler2D uMask;
uniform vec2 uPixel;
void main() {
  float alpha = 0.0;
  float selection = 0.0;
  ${HIGHLIGHT_CONTOUR.samples
    .map(
      (offset) => `{
    vec2 uv = vUv0 + uPixel * ${glslVec(offset)};
    vec3 center = texture2D(uMask, uv).rgb;
    float edge = 0.0, halo = 0.0, selected = center.b;
    ${HIGHLIGHT_CONTOUR.directions
      .map(
        (direction) => `{
      vec2 stepUV = uPixel * ${glslVec(direction)};
      vec3 nearMask = texture2D(uMask, uv + stepUV * ${HIGHLIGHT_CONTOUR.radii[0]}).rgb;
      vec3 wide = texture2D(uMask, uv + stepUV * ${HIGHLIGHT_CONTOUR.radii[1]}.0).rgb;
      vec3 farMask = texture2D(uMask, uv + stepUV * ${HIGHLIGHT_CONTOUR.radii[2]}).rgb;
      edge = max(edge, float(dot(abs(nearMask.rg - center.rg), vec2(1.0)) > ${HIGHLIGHT_CONTOUR.threshold}));
      edge = max(edge, float(dot(abs(wide.rg - center.rg), vec2(1.0)) > ${HIGHLIGHT_CONTOUR.threshold}) * max(wide.b, center.b));
      halo = max(halo, float(dot(abs(farMask.rg - center.rg), vec2(1.0)) > ${HIGHLIGHT_CONTOUR.threshold}));
      selected = max(selected, max(nearMask.b, wide.b));
    }`,
      )
      .join('\n')}
    alpha += clamp(edge * (selected * 0.3 + 0.65) + halo * (selected * 0.08 + 0.06), 0.0, 1.0);
    selection = max(selection, selected);
  }`,
    )
    .join('\n')}
  gl_FragColor = vec4(mix(${glslVec(HIGHLIGHT_CONTOUR.color)}, ${glslVec(HIGHLIGHT_CONTOUR.selectedColor)}, selection), alpha * 0.25);
}`
const compositeFragment = `
varying vec2 vUv0;
uniform sampler2D uColorBuffer;
uniform sampler2D uCoverage;
uniform vec2 uPixel;
void main() {
  vec4 image = texture2D(uColorBuffer, vUv0);
  vec4 contour = texture2D(uCoverage, vUv0) * 0.5;
  contour += texture2D(uCoverage, vUv0 + vec2(uPixel.x, 0.0)) * 0.125;
  contour += texture2D(uCoverage, vUv0 - vec2(uPixel.x, 0.0)) * 0.125;
  contour += texture2D(uCoverage, vUv0 + vec2(0.0, uPixel.y)) * 0.125;
  contour += texture2D(uCoverage, vUv0 - vec2(0.0, uPixel.y)) * 0.125;
  gl_FragColor = vec4(mix(image.rgb, contour.rgb, contour.a), image.a);
}`

export class PreviewHighlights extends pc.PostEffect {
  private layer = new pc.Layer({ name: 'HA3D highlight masks' })
  private cameraEntity = new pc.Entity('HA3D highlight camera')
  private mask: ReturnType<typeof createPreviewHighlightMask>
  private target: pc.RenderTarget
  private coverage: pc.RenderTarget
  private coverageShader: pc.Shader
  private compositeShader: pc.Shader
  private selected: string | null = null
  private active = false
  private pixel = new Float32Array(2)

  constructor(
    private app: pc.Application,
    private sceneCamera: pc.CameraComponent,
    private canvas: HTMLCanvasElement,
    root: pc.Entity,
    objectIds: ReadonlySet<string>,
  ) {
    super(app.graphicsDevice)
    this.target = this.createTarget(pc.FILTER_NEAREST, true)
    this.coverage = this.createTarget(pc.FILTER_LINEAR, false)
    this.mask = createPreviewHighlightMask(
      root.findComponents('render') as pc.RenderComponent[],
      objectIds,
    )
    this.layer.addMeshInstances(
      this.mask.entries.map((e) => e.proxy),
      true,
    )
    app.scene.layers.push(this.layer)
    this.cameraEntity.addComponent('camera', {
      layers: [this.layer.id],
      priority: -1,
      renderTarget: this.target,
      clearColor: new pc.Color(0, 0, 0, 0),
      gammaCorrection: pc.GAMMA_NONE,
      toneMapping: pc.TONEMAP_NONE,
      aspectRatioMode: pc.ASPECT_MANUAL,
    })
    app.root.addChild(this.cameraEntity)
    this.cameraEntity.enabled = false
    this.coverageShader = pc.createShaderFromCode(
      this.device,
      pc.PostEffect.quadVertexShader,
      coverageFragment,
      'HA3D contour coverage',
      { aPosition: pc.SEMANTIC_POSITION },
    )
    this.compositeShader = pc.createShaderFromCode(
      this.device,
      pc.PostEffect.quadVertexShader,
      compositeFragment,
      'HA3D contour composite',
      { aPosition: pc.SEMANTIC_POSITION },
    )
  }
  private createTarget(filter: number, depth: boolean) {
    return new pc.RenderTarget({
      colorBuffer: new pc.Texture(this.device, {
        width: 1,
        height: 1,
        format: pc.PIXELFORMAT_RGBA8,
        mipmaps: false,
        minFilter: filter,
        magFilter: filter,
        addressU: pc.ADDRESS_CLAMP_TO_EDGE,
        addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      }),
      depth,
      origin: pc.RENDERTARGET_ORIGIN_BOTTOM,
    })
  }
  enabled(value: boolean) {
    if (value === this.active) return
    this.active = value
    this.cameraEntity.enabled = value
    if (value) this.sceneCamera.postEffects.addEffect(this)
    else this.sceneCamera.postEffects.removeEffect(this)
  }
  selection(id: string | null) {
    this.selected = id
  }
  sync(quality: PreviewQuality) {
    if (!this.active) return
    const maxEdge = { Low: 1024, Medium: 1536, High: 1536, Ultra: 2048 }[quality]
    const [width, height] = getHa3dSilhouetteSize(
      this.canvas.clientWidth,
      this.canvas.clientHeight,
      this.device.width / Math.max(1, this.canvas.clientWidth),
      maxEdge,
    )
    if (this.target.width !== width || this.target.height !== height) {
      this.target.resize(width, height)
      this.coverage.resize(width, height)
    }
    this.cameraEntity.setPosition(this.sceneCamera.entity.getPosition())
    this.cameraEntity.setRotation(this.sceneCamera.entity.getRotation())
    const camera = this.cameraEntity.camera!
    camera.projection = this.sceneCamera.projection
    camera.fov = this.sceneCamera.fov
    camera.horizontalFov = this.sceneCamera.horizontalFov
    camera.orthoHeight = this.sceneCamera.orthoHeight
    camera.aspectRatio = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight)
    camera.nearClip = this.sceneCamera.nearClip
    camera.farClip = this.sceneCamera.farClip
    this.mask.sync(this.sceneCamera.layers, this.selected)
  }
  override render(input: pc.RenderTarget, output: pc.RenderTarget | null, rect?: pc.Vec4) {
    this.pixel.set([
      1 / Math.max(1, this.canvas.clientWidth),
      1 / Math.max(1, this.canvas.clientHeight),
    ])
    const scope = this.device.scope
    scope.resolve('uPixel').setValue(this.pixel)
    scope.resolve('uMask').setValue(this.target.colorBuffer)
    this.drawQuad(this.coverage, this.coverageShader)
    scope.resolve('uCoverage').setValue(this.coverage.colorBuffer)
    scope.resolve('uColorBuffer').setValue(input.colorBuffer)
    this.drawQuad(output, this.compositeShader, rect)
  }
  snapshot() {
    return {
      enabled: this.active,
      objects: new Set(this.mask.entries.map((e) => e.objectId)).size,
      meshes: this.mask.entries.length,
      selected: this.selected,
      resolution: [this.target.width, this.target.height],
      passes: this.active ? 3 : 0,
    }
  }
  dispose() {
    this.enabled(false)
    this.cameraEntity.destroy()
    this.app.scene.layers.remove(this.layer)
    this.mask.dispose()
    for (const target of [this.target, this.coverage]) {
      target.destroyTextureBuffers()
      target.destroy()
    }
    this.coverageShader.destroy()
    this.compositeShader.destroy()
  }
}
