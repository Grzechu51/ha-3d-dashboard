import { type AnyNodeId, sceneRegistry, useScene } from '@pascal-app/core'
import type { ViewerRenderBackend } from '@pascal-app/viewer'
import {
  ensureKtx2Support,
  GRID_LAYER,
  OVERLAY_LAYER,
  SCENE_LAYER,
  unbatchedSceneMask,
  useViewer,
  ZONE_LAYER,
} from '@pascal-app/viewer'
import * as pc from 'playcanvas'
import {
  type BufferGeometry,
  type Camera,
  Color,
  type InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  type Object3D,
  type OrthographicCamera,
  type PerspectiveCamera,
  Quaternion,
  type Scene,
  type Texture,
  type Vector2,
  Vector3,
} from 'three'
import { usesAuthoredSurfaceTexture } from './authored-colors'
import { createEditorCapture } from './editor-capture'
import {
  attributeValues,
  geometryIndices,
  geometryParts,
  geometryVersion,
  posedPositions,
} from './editor-geometry'
import { copySurfaceColor, EditorMaterials } from './editor-materials'
import { EditorPresentation, type EditorSurface } from './editor-presentation'

type Drawable = Mesh & {
  isLine?: boolean
  isLineSegments?: boolean
  isLineLoop?: boolean
  isLine2?: boolean
  isLineSegments2?: boolean
  isPoints?: boolean
  isInstancedMesh?: boolean
  isSkinnedMesh?: boolean
}
type MeshRecord = EditorSurface & {
  visible: boolean
  version: string
  materialSignature: string
  matrix: Matrix4
  ownerMatrix: Matrix4
  frame: number
}
type GeometryRecord = { mesh: pc.Mesh; version: string; frame: number }

export function setEditorMeshTransform(node: pc.GraphNode, matrix: Matrix4) {
  const elements = matrix.elements
  // Invalidate PlayCanvas's world matrix and bounds before copying the exact affine transform.
  // Decomposing a flattened mesh loses shear from tilted parts under non-uniform parent scaling.
  node.setLocalPosition(elements[12]!, elements[13]!, elements[14]!)
  node.getLocalTransform().set(elements)
}

class PlayCanvasEditorRenderer {
  readonly domElement: HTMLCanvasElement
  readonly shadowMap = { enabled: true, type: 1, needsUpdate: false }
  readonly xr = { enabled: false, isPresenting: false }
  readonly extensions = {
    // Decode KTX2 to portable RGBA pixels so the scene store never owns device-specific textures.
    has: () => false,
    get: () => null,
  }
  readonly info = {
    render: { calls: 0, primitives: 0 },
    memory: { geometries: 0, textures: 0 },
    autoReset: true,
    reset: () => {
      this.info.render.calls = 0
      this.info.render.primitives = 0
    },
  }
  readonly backend: { gl: WebGL2RenderingContext }
  toneMappingExposure = 1
  toneMapping = 0
  outputColorSpace = 'srgb'
  private app: pc.Application
  private cameraEntity: pc.Entity
  private renderLayer: pc.Layer
  private presentation: EditorPresentation
  private appearanceChanged = false
  private overlayLayer: pc.Layer
  private materials: EditorMaterials
  private meshes = new Map<string, MeshRecord>()
  private geometries = new Map<BufferGeometry | Object3D, GeometryRecord>()
  private lines: pc.WideLineRenderer[]
  private frame = 0
  private slowFrames: { frame: number; sync: number; presentation: number; submit: number }[] = []
  private pixelRatio = 1
  private width = 1
  private height = 1
  private disposed = false
  private sourceCamera: Camera | null = null
  private captureSize: { width: number; height: number } | null = null
  private capturing = false
  private captureAlpha = 1
  private clearColor = new Color('#edeae2')
  private clearAlpha = 1
  private instanceColor = new Color()
  private position = new Vector3()
  private rotation = new Quaternion()
  private scale = new Vector3()
  private matrix = new Matrix4()
  private instanceMatrix = new Matrix4()

  constructor(canvas: HTMLCanvasElement, device: pc.WebglGraphicsDevice) {
    this.domElement = canvas
    canvas.dataset.ha3dRenderer = 'playcanvas-editor'
    canvas.setAttribute('aria-label', 'PlayCanvas 3D editor')
    this.backend = { gl: device.gl }
    this.app = new pc.Application(canvas, { graphicsDevice: device })
    // Reserve the engine's built-in layer IDs before allocating editor overlays.
    this.overlayLayer = new pc.Layer({ name: 'Editor affordances' })
    this.cameraEntity = new pc.Entity('PlayCanvas editor camera', this.app)
    this.renderLayer = this.app.scene.layers.getLayerById(pc.LAYERID_WORLD)!
    this.app.scene.layers.push(this.overlayLayer)
    this.cameraEntity.addComponent('camera', {
      layers: [
        this.renderLayer.id,
        pc.LAYERID_DEPTH,
        pc.LAYERID_SKYBOX,
        pc.LAYERID_IMMEDIATE,
        pc.LAYERID_UI,
        this.overlayLayer.id,
      ],
      clearColor: new pc.Color().fromString('#edeae2'),
      gammaCorrection: pc.GAMMA_SRGB,
      toneMapping: pc.TONEMAP_ACES,
    })
    this.cameraEntity.camera!.calculateProjection = (projection) => {
      if (this.sourceCamera) projection.set(this.sourceCamera.projectionMatrix.elements)
    }
    this.cameraEntity.camera!.disablePostEffectsLayer = this.overlayLayer.id
    this.app.root.addChild(this.cameraEntity)
    this.materials = new EditorMaterials(device)
    this.presentation = new EditorPresentation(this.app, this.cameraEntity.camera!)
    ensureKtx2Support(this)
    this.lines = [true, false].map((depthTest) => {
      const lines = new pc.WideLineRenderer(this.app)
      lines.layer = depthTest ? this.renderLayer : this.overlayLayer
      lines.depthTest = depthTest
      lines.depthWrite = false
      return lines
    })
  }

  getContext() {
    return this.backend.gl
  }
  project(point: Vector3) {
    if (!this.sourceCamera) return null
    const projected = point.clone().project(this.sourceCamera)
    if (projected.z < -1 || projected.z > 1) return null
    const rect = this.domElement.getBoundingClientRect()
    return {
      x: rect.left + ((projected.x + 1) * rect.width) / 2,
      y: rect.top + ((1 - projected.y) * rect.height) / 2,
    }
  }
  getPixelRatio() {
    return this.pixelRatio
  }
  setPixelRatio(value: number) {
    this.pixelRatio = value
    this.resize()
  }
  getSize(target: Vector2) {
    return target.set(this.width, this.height)
  }
  getDrawingBufferSize(target: Vector2) {
    return target.set(this.domElement.width, this.domElement.height)
  }
  setSize(width: number, height: number, updateStyle = true) {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    if (updateStyle) {
      this.domElement.style.width = `${width}px`
      this.domElement.style.height = `${height}px`
    }
    this.resize()
  }
  private resize() {
    this.app.setCanvasResolution(
      pc.RESOLUTION_FIXED,
      Math.max(1, Math.round(this.width * this.pixelRatio)),
      Math.max(1, Math.round(this.height * this.pixelRatio)),
    )
  }
  getClearColor(target: Color) {
    return target.copy(this.clearColor)
  }
  getClearAlpha() {
    return this.clearAlpha
  }
  setClearAlpha(alpha: number) {
    this.clearAlpha = alpha
  }
  setClearColor(color: Color, alpha = this.clearAlpha) {
    this.clearColor.copy(color)
    this.clearAlpha = alpha
  }

  withCaptureSize<T>(width: number, height: number, render: () => T): T {
    const previous = this.captureSize
    this.captureSize = { width, height }
    try {
      return render()
    } finally {
      this.captureSize = previous
    }
  }

  createSnapshotPipeline(scene: Scene, camera: Camera) {
    return createEditorCapture(
      camera,
      () => this.captureSize ?? { width: this.domElement.width, height: this.domElement.height },
      (captureCamera, width, height, transparent) => {
        const device = this.app.graphicsDevice as pc.WebglGraphicsDevice
        const texture = new pc.Texture(device, {
          width,
          height,
          format: pc.PIXELFORMAT_RGBA8,
          mipmaps: false,
        })
        const target = new pc.RenderTarget({
          colorBuffer: texture,
          depth: true,
          origin: pc.RENDERTARGET_ORIGIN_BOTTOM,
        })
        const previous = device.renderTarget
        this.capturing = true
        this.captureAlpha = transparent ? 0 : 1
        try {
          this.presentation.renderTo(target, () => this.render(scene, captureCamera))
          const pixels = new Uint8Array(width * height * 4)
          device.setRenderTarget(target)
          device.updateBegin()
          device.readPixels(0, 0, width, height, pixels)
          device.updateEnd()
          return pixels
        } finally {
          device.setRenderTarget(previous)
          this.capturing = false
          target.destroyTextureBuffers()
          target.destroy()
        }
      },
    )
  }

  private transform(entity: pc.Entity, matrix: Matrix4) {
    matrix.decompose(this.position, this.rotation, this.scale)
    entity.setLocalPosition(this.position.x, this.position.y, this.position.z)
    entity.setLocalRotation(this.rotation.x, this.rotation.y, this.rotation.z, this.rotation.w)
    entity.setLocalScale(this.scale.x, this.scale.y, this.scale.z)
  }

  private geometry(source: Drawable) {
    const geometry = source.geometry
    const positions = geometry.getAttribute('position')
    if (!positions || positions.count === 0) return null
    const posed =
      source.isSkinnedMesh || source.morphTargetInfluences?.some((weight) => weight !== 0)
    const key = posed ? source : geometry
    let entry = this.geometries.get(key)
    const version = posed ? String(this.frame) : geometryVersion(geometry)
    if (!entry) {
      entry = { mesh: new pc.Mesh(this.app.graphicsDevice), version: '', frame: this.frame }
      entry.mesh.incRefCount()
      this.geometries.set(key, entry)
    }
    entry.frame = this.frame
    if (entry.version !== version) {
      entry.mesh.clear()
      const vertices = posed ? posedPositions(source) : attributeValues(positions, 3)
      const normals = geometry.getAttribute('normal')
      const uv = geometry.getAttribute('uv')
      const uv1 = geometry.getAttribute('uv1')
      const colors = geometry.getAttribute('color')
      entry.mesh.setPositions(vertices)
      if (normals && !posed) entry.mesh.setNormals(attributeValues(normals, 3))
      else if (!source.isLine && !source.isPoints) {
        entry.mesh.setNormals(pc.calculateNormals(vertices, geometryIndices(geometry)))
      }
      if (uv) entry.mesh.setUvs(0, attributeValues(uv, 2))
      if (uv1) entry.mesh.setUvs(1, attributeValues(uv1, 2))
      if (colors) entry.mesh.setColors(attributeValues(colors), colors.itemSize)
      entry.mesh.setIndices(geometryIndices(geometry))
      entry.mesh.update(
        source.isPoints
          ? pc.PRIMITIVE_POINTS
          : source.isLineSegments
            ? pc.PRIMITIVE_LINES
            : source.isLine
              ? source.isLineLoop
                ? pc.PRIMITIVE_LINELOOP
                : pc.PRIMITIVE_LINESTRIP
              : pc.PRIMITIVE_TRIANGLES,
      )
      entry.version = version
    }
    return entry
  }

  private wideLine(source: Drawable) {
    const start = source.geometry.getAttribute('instanceStart')
    const end = source.geometry.getAttribute('instanceEnd')
    if (!start || !end) return
    const material = source.material as Material & {
      color?: Color
      linewidth?: number
      worldUnits?: boolean
      dashed?: boolean
      dashSize?: number
      gapSize?: number
    }
    if (!material.visible) return
    const renderer = this.lines[material.depthTest ? 0 : 1]!
    const color = copySurfaceColor(new pc.Color(), material.color)
    for (let i = 0; i < start.count; i++) {
      const a = this.position
        .set(start.getX(i), start.getY(i), start.getZ(i))
        .applyMatrix4(source.matrixWorld)
      const positions = [a.x, a.y, a.z]
      const b = this.position
        .set(end.getX(i), end.getY(i), end.getZ(i))
        .applyMatrix4(source.matrixWorld)
      positions.push(b.x, b.y, b.z)
      const line = new pc.WideLine().set(positions, color, Math.max(1, material.linewidth ?? 1))
      if (material.dashed) {
        line.dashLength = material.dashSize ?? 0.1
        line.gapLength = material.gapSize ?? 0.1
      }
      renderer.add(line)
    }
  }

  private draw(
    source: Drawable,
    visible: boolean,
    highlight: 'selected' | 'hovered' | null,
    semantic: string | null,
    itemOwner: Object3D | null,
  ) {
    if (source.isLine2 || source.isLineSegments2) {
      if (visible) this.wideLine(source)
      return
    }
    const geometry = this.geometry(source)
    if (!geometry) return
    const { mesh, version } = geometry
    const materials = Array.isArray(source.material) ? source.material : [source.material]
    const baseMaterial = materials[0]
    if (!baseMaterial) return
    const parts = geometryParts(source.geometry, Array.isArray(source.material))
    const count = source.isInstancedMesh ? (source as InstancedMesh).count : 1
    const overlay =
      (source.layers.mask & (1 << OVERLAY_LAYER)) !== 0 || source.name === 'pascal-handle-indicator'
    if (overlay || source.layers.mask & ((1 << GRID_LAYER) | (1 << ZONE_LAYER))) semantic = null
    const showTextures =
      !semantic || usesAuthoredSurfaceTexture(useScene.getState().nodes[semantic as AnyNodeId])
    const sourceMask = unbatchedSceneMask(source)
    const hiddenLayer =
      (sourceMask &
        ((1 << SCENE_LAYER) | (1 << OVERLAY_LAYER) | (1 << GRID_LAYER) | (1 << ZONE_LAYER))) ===
      0
    for (let i = 0; i < count; i++) {
      const key = `${source.uuid}:${i}`
      let record = this.meshes.get(key)
      if (!record) {
        const entity = new pc.Entity(semantic ?? (source.name || source.uuid), this.app)
        ;(semantic ? this.presentation.root : this.app.root).addChild(entity)
        record = {
          entity,
          instances: [],
          bases: [],
          ranges: [],
          semantic,
          highlight,
          materialSignature: '',
          matrix: new Matrix4(),
          ownerMatrix: new Matrix4(),
          source,
          visible,
          version: '',
          frame: this.frame,
        }
        this.meshes.set(key, record)
        if (semantic) this.appearanceChanged = true
      }
      record.frame = this.frame
      record.visible = visible
      record.highlight = highlight
      if (record.semantic !== semantic) {
        record.entity.reparent(semantic ? this.presentation.root : this.app.root)
        record.entity.name = semantic ?? (source.name || source.uuid)
        record.semantic = semantic
        this.appearanceChanged = true
      }
      record.ranges = parts.map((part) => {
        const material = materials[part.material] ?? baseMaterial
        return {
          start: part.start,
          count:
            material.colorWrite && (!material.transparent || material.opacity > 0) ? part.count : 0,
        }
      })
      record.bases = parts.map((part) =>
        this.materials.get(materials[part.material] ?? baseMaterial, null, showTextures),
      )
      const materialSignature = materials
        .map((material) => {
          const surface = material as Material & { color?: Color; map?: Texture | null }
          const base = `${material.uuid}:${material.opacity}:${material.visible}:${surface.color?.getHexString()}`
          const map = showTextures && semantic ? surface.map : null
          return map ? `${base}:${map.uuid}:${map.version}:${Boolean(map.image)}` : base
        })
        .join('|')
      if (record.materialSignature !== materialSignature) {
        record.materialSignature = materialSignature
        if (semantic) this.appearanceChanged = true
      }
      const captureMask = this.sourceCamera!.layers.mask
      record.entity.enabled =
        visible && !hiddenLayer && (!this.capturing || (sourceMask & captureMask) !== 0)
      if (source.isInstancedMesh) {
        ;(source as InstancedMesh).getMatrixAt(i, this.instanceMatrix)
        this.matrix.multiplyMatrices(source.matrixWorld, this.instanceMatrix)
      }
      const worldMatrix = source.isInstancedMesh ? this.matrix : source.matrixWorld
      if (!record.matrix.equals(worldMatrix) || record.version !== version) {
        setEditorMeshTransform(record.entity, worldMatrix)
        record.matrix.copy(worldMatrix)
        if (
          semantic &&
          !sceneRegistry.byType['stair-segment']?.has(semantic) &&
          !sceneRegistry.byType['roof-segment']?.has(semantic)
        ) {
          // Roofs and stairs supply the merged geometry. Lamps use their item owner's pose.
          if (!itemOwner || !record.ownerMatrix.equals(itemOwner.matrixWorld)) {
            this.appearanceChanged = true
            if (itemOwner) record.ownerMatrix.copy(itemOwner.matrixWorld)
          }
        }
      }
      if (record.instances.length !== parts.length) {
        record.entity.removeComponent('render')
        record.instances = parts.map(
          (_, index) => new pc.MeshInstance(mesh, record!.bases[index]!, record!.entity),
        )
        record.entity.addComponent('render', {
          meshInstances: record.instances,
          layers: [overlay ? this.overlayLayer.id : this.renderLayer.id],
        })
      }
      if (!record.entity.render) continue
      record.entity.render.layers = [overlay ? this.overlayLayer.id : this.renderLayer.id]
      record.entity.render.castShadows = false
      record.entity.render.receiveShadows = source.receiveShadow && !overlay
      parts.forEach((part, index) => {
        const instance = record!.instances[index]!
        const material = materials[part.material] ?? baseMaterial
        instance.mesh = mesh
        if (!semantic) instance.material = this.materials.get(material, highlight)
        instance.visible =
          material.visible && material.colorWrite && (!material.transparent || material.opacity > 0)
        instance.drawOrder = source.renderOrder
        instance.castShadow = false
        instance.receiveShadow = source.receiveShadow && !overlay
        if (record!.version !== version) instance.setMultiDraw(null, 0)
        const commands = instance.setMultiDraw(null, 1)!
        commands.add(0, part.count, 1, part.start)
        commands.update(1)
        if (!semantic && (source as InstancedMesh).instanceColor) {
          this.instanceColor.setRGB(1, 1, 1)
          ;(source as InstancedMesh).getColorAt(i, this.instanceColor)
          const color = (material as Material & { color?: Color }).color
          instance.setParameter('material_diffuse', [
            this.instanceColor.r * (color?.r ?? 1),
            this.instanceColor.g * (color?.g ?? 1),
            this.instanceColor.b * (color?.b ?? 1),
          ])
        }
      })
      record.version = version
    }
  }

  render(scene: Scene, camera: Camera) {
    if (this.disposed) return
    const started = performance.now()
    this.frame++
    this.materials.begin()
    this.appearanceChanged = false
    for (const lines of this.lines) lines.clear()
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    this.sourceCamera = camera
    const projection = camera as PerspectiveCamera & OrthographicCamera
    this.transform(this.cameraEntity, camera.matrixWorld)
    const target = this.cameraEntity.camera!
    target.projection = projection.isOrthographicCamera
      ? pc.PROJECTION_ORTHOGRAPHIC
      : pc.PROJECTION_PERSPECTIVE
    target.nearClip = projection.near
    target.farClip = projection.far
    target.fov = projection.fov ?? 50
    target.orthoHeight =
      ((projection.top ?? 1) - (projection.bottom ?? -1)) / (2 * (projection.zoom ?? 1))
    const background = scene.background instanceof Color ? scene.background : this.clearColor
    copySurfaceColor(target.clearColor, background)
    target.clearColor.a = this.capturing ? this.captureAlpha : this.clearAlpha
    const outliner = useViewer.getState().outliner
    const selected = new Set(this.capturing ? [] : outliner.selectedObjects)
    const hovered = new Set(this.capturing ? [] : outliner.hoveredObjects)
    const owners = new Map([...sceneRegistry.nodes].map(([id, object]) => [object, id]))
    const itemOwners = sceneRegistry.byType.item
    const visit = (
      source: Object3D,
      visible: boolean,
      highlight: 'selected' | 'hovered' | null,
      semantic: string | null,
      itemOwner: Object3D | null,
    ) => {
      const owner = owners.get(source)
      if (owner) {
        semantic = owner
        itemOwner = itemOwners?.has(owner) ? source : null
      }
      visible = visible && source.visible
      highlight = selected.has(source)
        ? 'selected'
        : (highlight ?? (hovered.has(source) ? 'hovered' : null))
      const drawable = source as Drawable
      // Draw retained semantic sources; collective Three GPU batches belong to its renderer.
      if (
        drawable.geometry &&
        drawable.material &&
        !(
          semantic &&
          sceneRegistry.byType.ceiling?.has(semantic) &&
          (source === sceneRegistry.nodes.get(semantic) || source.name === 'ceiling-grid')
        ) &&
        !(semantic && source.userData.pascalExport === 'strip') &&
        !source.userData.pascalRendererBatch &&
        !(drawable as unknown as { isBatchedMesh?: boolean }).isBatchedMesh
      )
        this.draw(drawable, visible, highlight, semantic, itemOwner)
      for (const child of source.children) visit(child, visible, highlight, semantic, itemOwner)
    }
    visit(scene, true, null, null, null)
    for (const [key, record] of this.meshes)
      if (record.frame !== this.frame) {
        record.entity.destroy()
        this.meshes.delete(key)
        if (record.semantic) this.appearanceChanged = true
      }
    for (const [key, record] of this.geometries)
      if (record.frame !== this.frame) {
        record.mesh.destroy()
        this.geometries.delete(key)
      }
    this.materials.sweep()
    const synced = performance.now()
    this.presentation.update(scene, this.meshes.values(), this.appearanceChanged, this.capturing)
    const presented = performance.now()
    this.app.update(1 / 50)
    const beforeCalls = this.app.graphicsDevice._drawCallsPerFrame
    const beforePrimitives = this.app.graphicsDevice._primitiveCount
    this.app.render()
    this.presentation.finishFrame()
    const submitted = performance.now()
    if (submitted - started > 25) {
      this.slowFrames.push({
        frame: this.frame,
        sync: synced - started,
        presentation: presented - synced,
        submit: submitted - presented,
      })
      if (this.slowFrames.length > 12) this.slowFrames.shift()
      this.domElement.dataset.ha3dSlowFrames = JSON.stringify(this.slowFrames)
    }
    this.info.render.calls = this.app.graphicsDevice._drawCallsPerFrame - beforeCalls
    this.info.render.primitives = this.app.graphicsDevice._primitiveCount - beforePrimitives
    this.info.memory.geometries = this.geometries.size
    this.domElement.dataset.ha3dEditorMeshes = String(this.meshes.size)
    this.domElement.dataset.ha3dEditorFrame = String(this.frame)
    this.domElement.dataset.ha3dEditorDrawCalls = String(this.info.render.calls)
    this.domElement.dataset.ha3dAppearance = 'Soft Premium'
    if (this.frame % 30 === 0)
      this.domElement.dataset.ha3dPresentation = JSON.stringify(this.presentation.snapshot())
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const record of this.meshes.values()) {
      record.entity.destroy()
    }
    for (const lines of this.lines) lines.destroy()
    this.materials.dispose()
    for (const record of this.geometries.values()) record.mesh.destroy()
    this.meshes.clear()
    this.geometries.clear()
    this.presentation.dispose()
    this.app.destroy()
  }
  forceContextLoss() {
    this.dispose()
  }
}

const renderers = new WeakMap<HTMLCanvasElement, Promise<PlayCanvasEditorRenderer>>()
const readyRenderers = new WeakMap<HTMLCanvasElement, PlayCanvasEditorRenderer>()
export function projectEditorPoint(canvas: HTMLCanvasElement, point: Vector3) {
  return readyRenderers.get(canvas)?.project(point) ?? null
}
export const playCanvasEditorBackend: ViewerRenderBackend = {
  id: 'playcanvas',
  create(canvas) {
    let pending = renderers.get(canvas)
    if (!pending) {
      pending = pc
        .createGraphicsDevice(canvas, {
          deviceTypes: [pc.DEVICETYPE_WEBGL2],
          antialias: true,
          powerPreference: 'high-performance',
        })
        .then((device) => {
          const renderer = new PlayCanvasEditorRenderer(canvas, device as pc.WebglGraphicsDevice)
          readyRenderers.set(canvas, renderer)
          return renderer
        })
      renderers.set(canvas, pending)
      pending.catch(() => renderers.delete(canvas))
    }
    return pending
  },
}
