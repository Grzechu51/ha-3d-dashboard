import * as pc from 'playcanvas'
import type { Color, Material, Texture } from 'three'

type Surface = Material & {
  color?: Color
  emissive?: Color
  emissiveIntensity?: number
  roughness?: number
  metalness?: number
  transmission?: number
  map?: Texture | null
  normalMap?: Texture | null
  roughnessMap?: Texture | null
  metalnessMap?: Texture | null
  emissiveMap?: Texture | null
  aoMap?: Texture | null
  alphaMap?: Texture | null
  isMeshBasicMaterial?: boolean
  isMeshBasicNodeMaterial?: boolean
  isLineBasicMaterial?: boolean
  isLineMaterial?: boolean
}

export function copySurfaceColor(target: pc.Color, source?: Color) {
  if (!source) return target.set(1, 1, 1)
  return target.set(source.r, source.g, source.b).gamma()
}

const gridVertex = `
attribute vec3 aPosition;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec2 vGrid;
void main() {
  vGrid = aPosition.xy;
  gl_Position = matrix_viewProjection * matrix_model * vec4(aPosition, 1.0);
}`
const gridFragment = `
varying vec2 vGrid;
uniform vec2 uCursor;
uniform float uStep;
uniform float uRadius;
uniform float uBaseline;
uniform vec3 uCell;
uniform vec3 uSection;
float lattice(float stepSize) {
  vec2 p = vGrid / max(stepSize, 0.001);
  vec2 line = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.00001));
  return 1.0 - min(min(line.x, line.y), 1.0);
}
void main() {
  float cell = lattice(uStep);
  float section = lattice(1.0);
  float cursorDistance = distance(vGrid, uCursor);
  float reveal = 1.0 - smoothstep(0.0, uRadius, cursorDistance);
  float baseline = uBaseline * (1.0 - smoothstep(12.0, 34.0, cursorDistance));
  float alpha = min((cell + section) * max(reveal * 0.55, baseline), 0.65);
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(mix(uCell, uSection, section), alpha);
}`

const cutawayVertex = `
attribute vec3 aPosition;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec3 vLocal;
void main() {
  vLocal = aPosition;
  gl_Position = matrix_viewProjection * matrix_model * vec4(aPosition, 1.0);
}`
const cutawayFragment = `
varying vec3 vLocal;
uniform vec3 uTint;
void main() {
  vec2 grid = fract(vLocal.xy / 0.1);
  float dots = step(length(grid - 0.5), 0.15);
  float alpha = 0.24 * dots * (1.0 - smoothstep(0.0, 2.5, vLocal.y));
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(uTint, alpha);
}`

export class EditorMaterials {
  private materials = new Map<string, { material: pc.Material; frame: number }>()
  private textures = new Map<Texture, { texture: pc.Texture; version: number; frame: number }>()
  private frame = 0

  constructor(private device: pc.GraphicsDevice) {}

  begin() {
    this.frame++
  }

  private texture(source: Texture) {
    let entry = this.textures.get(source)
    if (entry && entry.version === source.version) {
      entry.frame = this.frame
      return entry.texture
    }
    const image = source.image as
      | { width?: number; height?: number; data?: ArrayLike<number> }
      | undefined
    const mip = source.mipmaps[0] as { width: number; height: number; data: Uint8Array } | undefined
    const data = image?.data ?? mip?.data
    const width = image?.width ?? mip?.width
    const height = image?.height ?? mip?.height
    if (!width || !height || (!data && !image)) return null
    if (entry) entry.texture.destroy()
    const texture = new pc.Texture(this.device, {
      name: source.name || source.uuid,
      width,
      height,
      format: source.colorSpace === 'srgb' ? pc.PIXELFORMAT_SRGBA8 : pc.PIXELFORMAT_RGBA8,
      flipY: source.flipY,
      mipmaps: true,
      addressU:
        source.wrapS === 1000
          ? pc.ADDRESS_REPEAT
          : source.wrapS === 1002
            ? pc.ADDRESS_MIRRORED_REPEAT
            : pc.ADDRESS_CLAMP_TO_EDGE,
      addressV:
        source.wrapT === 1000
          ? pc.ADDRESS_REPEAT
          : source.wrapT === 1002
            ? pc.ADDRESS_MIRRORED_REPEAT
            : pc.ADDRESS_CLAMP_TO_EDGE,
    })
    if (data) {
      const pixels = texture.lock() as Uint8Array
      if (data instanceof Uint8Array || data instanceof Uint8ClampedArray)
        pixels.set(data.subarray(0, pixels.length))
      else
        for (let i = 0; i < Math.min(data.length, pixels.length); i++)
          pixels[i] = Math.round(Math.max(0, Math.min(1, data[i]!)) * 255)
      texture.unlock()
    } else texture.setSource(image as HTMLImageElement)
    entry = { texture, version: source.version, frame: this.frame }
    this.textures.set(source, entry)
    return texture
  }

  get(source: Surface, highlight: 'selected' | 'hovered' | null = null, textures = true) {
    const key = `${source.uuid}:${highlight ?? ''}:${textures}`
    let entry = this.materials.get(key)
    const grid = source.userData.pascalGrid
    const cutaway = textures && source.userData.pascalCutaway === true
    if (!entry) {
      const material =
        grid || cutaway
          ? new pc.ShaderMaterial({
              uniqueName: grid ? 'Pascal live placement grid' : 'Pascal cutaway stipple',
              attributes: { aPosition: pc.SEMANTIC_POSITION },
              vertexGLSL: grid ? gridVertex : cutawayVertex,
              fragmentGLSL: grid ? gridFragment : cutawayFragment,
            })
          : new pc.StandardMaterial()
      entry = { material, frame: -1 }
      this.materials.set(key, entry)
    }
    if (entry.frame === this.frame) return entry.material
    entry.frame = this.frame
    const material = entry.material
    material.name = source.name || source.type
    material.depthTest = source.depthTest
    material.depthWrite = source.depthWrite
    material.cull =
      source.side === 2
        ? pc.CULLFACE_NONE
        : source.side === 1
          ? pc.CULLFACE_FRONT
          : pc.CULLFACE_BACK
    material.blendType = source.transparent ? pc.BLEND_NORMAL : pc.BLEND_NONE
    material.alphaTest = source.alphaTest
    if (cutaway) {
      const tint = copySurfaceColor(new pc.Color(), source.color)
      if (highlight) tint.lerp(tint, new pc.Color(0.51, 0.55, 0.97), 0.25)
      material.setParameter('uTint', [tint.r, tint.g, tint.b])
      material.update()
      return material
    }
    if (grid) {
      material.setParameter('uCursor', [grid.cursor.x, grid.cursor.y])
      material.setParameter('uStep', grid.step.value)
      material.setParameter('uRadius', grid.radius.value)
      material.setParameter('uBaseline', grid.baseline.value)
      const cell = new pc.Color().fromString(grid.cell),
        section = new pc.Color().fromString(grid.section)
      material.setParameter('uCell', [cell.r, cell.g, cell.b])
      material.setParameter('uSection', [section.r, section.g, section.b])
      material.update()
      return material
    }
    const standard = material as pc.StandardMaterial
    copySurfaceColor(standard.diffuse, source.color)
    copySurfaceColor(standard.emissive, source.emissive ?? source.color)
    const unlit =
      source.isMeshBasicMaterial ||
      source.isMeshBasicNodeMaterial ||
      source.isLineBasicMaterial ||
      source.isLineMaterial
    if (!unlit && !source.emissive) standard.emissive.set(0, 0, 0)
    standard.useLighting = !unlit
    standard.useSkybox = false
    standard.emissiveIntensity = unlit ? 1 : (source.emissiveIntensity ?? 1)
    standard.opacity = source.opacity * (1 - (source.transmission ?? 0) * 0.75)
    standard.blendType =
      source.transparent || (source.transmission ?? 0) > 0 ? pc.BLEND_NORMAL : pc.BLEND_NONE
    standard.useMetalness = true
    standard.metalness = source.metalness ?? 0
    standard.gloss = source.roughness ?? 0.75
    standard.glossInvert = true
    standard.diffuseVertexColor = source.vertexColors
    standard.emissiveVertexColor = !!unlit && source.vertexColors
    const slots = [
      ['diffuseMap', source.map, 'rgb'],
      ['normalMap', source.normalMap, 'rgb'],
      ['glossMap', source.roughnessMap, 'g'],
      ['metalnessMap', source.metalnessMap, 'b'],
      ['emissiveMap', unlit ? source.map : source.emissiveMap, 'rgb'],
      ['aoMap', source.aoMap, 'r'],
      ['opacityMap', source.alphaMap, 'g'],
    ] as const
    for (const [slot, texture, channel] of slots) {
      const mapped = textures && texture ? this.texture(texture) : null
      ;(standard as unknown as Record<string, unknown>)[slot] = mapped
      ;(standard as unknown as Record<string, unknown>)[`${slot}Channel`] = channel
      if (texture) {
        const target = standard as unknown as Record<string, unknown>
        target[`${slot}Uv`] = Math.min(1, texture.channel)
        ;(target[`${slot}Tiling`] as pc.Vec2).set(texture.repeat.x, texture.repeat.y)
        ;(target[`${slot}Offset`] as pc.Vec2).set(texture.offset.x, texture.offset.y)
        target[`${slot}Rotation`] = (-texture.rotation * 180) / Math.PI
      }
    }
    if (source.map && !source.alphaMap && source.transparent) {
      standard.opacityMap = standard.diffuseMap
      standard.opacityMapChannel = 'a'
    }
    if (highlight) {
      const tint =
        highlight === 'selected' ? ([0.14, 0.07, 0.015] as const) : ([0, 0.1, 0.18] as const)
      standard.emissive.r += tint[0]
      standard.emissive.g += tint[1]
      standard.emissive.b += tint[2]
      standard.emissiveIntensity = Math.max(1, standard.emissiveIntensity)
    }
    standard.update()
    return standard
  }

  sweep() {
    for (const [key, entry] of this.materials)
      if (entry.frame !== this.frame) {
        entry.material.destroy()
        this.materials.delete(key)
      }
    for (const [key, entry] of this.textures)
      if (entry.frame !== this.frame) {
        entry.texture.destroy()
        this.textures.delete(key)
      }
  }

  dispose() {
    for (const entry of this.materials.values()) entry.material.destroy()
    for (const entry of this.textures.values()) entry.texture.destroy()
    this.materials.clear()
    this.textures.clear()
  }
}
