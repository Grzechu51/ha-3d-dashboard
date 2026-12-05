import { BATCHED_LAYER, OVERLAY_LAYER, SCENE_LAYER } from '@pascal-app/viewer'
import {
  DoubleSide,
  LinearFilter,
  Mesh,
  NearestFilter,
  type Object3D,
  PlaneGeometry,
  RenderTarget,
  Scene,
  Vector2,
} from 'three'
import {
  float,
  mix,
  positionGeometry,
  screenUV,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial, NodeMaterial, QuadMesh } from 'three/webgpu'
import { getHa3dSilhouetteSize, HIGHLIGHT_CONTOUR } from './highlight-style'

export { getHa3dSilhouetteSize }

export function isHa3dHighlightVisible(object: Object3D) {
  for (let ancestor: Object3D | null = object; ancestor; ancestor = ancestor.parent) {
    if (!ancestor.visible) return false
  }
  return true
}

export function createHa3dSilhouetteMask() {
  const scene = new Scene()
  const target = new RenderTarget(1, 1, {
    depthBuffer: true,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  })
  const pixel = uniform(new Vector2(1, 1))
  const coverage = new RenderTarget(1, 1, {
    depthBuffer: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  })
  const mask = texture(target.texture, screenUV)
  let alpha: ReturnType<typeof mask.sample>['r'] = float(0)
  let selection: typeof alpha = float(0)
  // Keep logical IDs nearest-filtered; average contour coverage, never ID colors.
  for (const [sx, sy] of HIGHLIGHT_CONTOUR.samples) {
    const uv = screenUV.add(pixel.mul(vec2(sx!, sy!)))
    const center = mask.sample(uv)
    let edge: typeof center.r = float(0)
    let halo: typeof center.r = float(0)
    let selected = center.b
    for (const [x, y] of HIGHLIGHT_CONTOUR.directions) {
      const near = mask.sample(uv.add(pixel.mul(vec2(x!, y!)).mul(HIGHLIGHT_CONTOUR.radii[0])))
      const wide = mask.sample(uv.add(pixel.mul(vec2(x!, y!)).mul(HIGHLIGHT_CONTOUR.radii[1])))
      const far = mask.sample(uv.add(pixel.mul(vec2(x!, y!)).mul(HIGHLIGHT_CONTOUR.radii[2])))
      const difference = near.rg
        .sub(center.rg)
        .abs()
        .dot(vec2(1, 1))
        .greaterThan(HIGHLIGHT_CONTOUR.threshold)
        .select(1, 0)
      const distant = far.rg
        .sub(center.rg)
        .abs()
        .dot(vec2(1, 1))
        .greaterThan(HIGHLIGHT_CONTOUR.threshold)
        .select(1, 0)
      edge = edge.max(difference)
      edge = edge.max(
        wide.rg
          .sub(center.rg)
          .abs()
          .dot(vec2(1, 1))
          .greaterThan(HIGHLIGHT_CONTOUR.threshold)
          .select(1, 0)
          .mul(wide.b.max(center.b)),
      )
      halo = halo.max(distant)
      selected = selected.max(near.b).max(wide.b)
    }
    alpha = alpha.add(
      edge
        .mul(selected.mul(0.3).add(0.65))
        .add(halo.mul(selected.mul(0.08).add(0.06)))
        .clamp(0, 1),
    )
    selection = selection.max(selected)
  }
  const material = new NodeMaterial()
  material.setValues({ transparent: false, depthTest: false, depthWrite: false, toneMapped: false })
  material.vertexNode = vec4(positionGeometry.xy, 0, 1)
  material.fragmentNode = vec4(
    mix(vec3(...HIGHLIGHT_CONTOUR.color), vec3(...HIGHLIGHT_CONTOUR.selectedColor), selection),
    alpha.mul(0.25),
  )
  const coverageQuad = new QuadMesh(material)
  const composite = new NodeMaterial()
  composite.setValues({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
  composite.vertexNode = vec4(positionGeometry.xy, 0, 1)
  // Filter computed coverage, never logical IDs. A one-CSS-pixel tent keeps motion edges continuous.
  const image = texture(coverage.texture, screenUV)
  let filtered = image.sample(screenUV).mul(0.5)
  for (const offset of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    filtered = filtered.add(image.sample(screenUV.add(pixel.mul(vec2(...offset)))).mul(0.125))
  composite.fragmentNode = filtered
  const quad = new Mesh(new PlaneGeometry(2, 2), composite)
  quad.layers.set(OVERLAY_LAYER)
  quad.frustumCulled = false
  quad.renderOrder = 10_000
  quad.raycast = () => {}
  return {
    scene,
    target,
    coverage,
    coverageQuad,
    pixel,
    quad,
    dispose() {
      scene.clear()
      target.dispose()
      coverage.dispose()
      quad.geometry.dispose()
      material.dispose()
      composite.dispose()
    },
  }
}

export function createHa3dObjectMask(root: Object3D, objectId: number, selected: boolean) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, toneMapped: false })
  const selection = uniform(selected ? 1 : 0)
  material.colorNode = vec3((objectId & 255) / 255, ((objectId >> 8) & 255) / 255, selection)
  const entries: Array<{ source: Mesh; proxy: Mesh }> = []
  root.traverse((child) => {
    const source = child as Mesh
    const positions = source.geometry?.getAttribute('position')
    if (
      !source.isMesh ||
      !positions ||
      positions.count < 3 ||
      !Array.from(positions.array).every(Number.isFinite)
    )
      return
    if (!source.layers.isEnabled(SCENE_LAYER) && !source.layers.isEnabled(BATCHED_LAYER)) return
    const proxy = source.clone(false)
    proxy.material = material
    proxy.matrixAutoUpdate = false
    proxy.layers.set(SCENE_LAYER)
    proxy.castShadow = false
    proxy.receiveShadow = false
    proxy.raycast = () => {}
    entries.push({ source, proxy })
  })
  return {
    entries,
    selection,
    dispose() {
      for (const { proxy } of entries) proxy.removeFromParent()
      material.dispose()
    },
  }
}
