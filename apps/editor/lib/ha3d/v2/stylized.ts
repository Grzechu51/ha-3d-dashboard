import * as pc from 'playcanvas'
import type { PreviewManifest } from './artifact'

export type SceneMood = 'Day' | 'Night'
export type SceneStyle = 'Architectural' | 'Soft'
export const SCENE_LIGHTING = {
  Day: {
    ambient: [0.49, 0.53, 0.58],
    key: 0.8,
    background: '#eeeae2',
    windowAlpha: 0.12,
    windowColor: [1, 0.96, 0.87],
  },
  Night: {
    ambient: [0.28, 0.31, 0.35],
    key: 0.24,
    background: '#2c3539',
    windowAlpha: 0.018,
    windowColor: [0.65, 0.76, 0.9],
  },
} as const
const palette: Record<string, string> = {
  wall: '#f0e8da',
  slab: '#aab99d',
  ceiling: '#e7e3d8',
  roof: '#737f82',
  door: '#ac9272',
  window: '#678480',
  site: '#aab99d',
  fence: '#7e9087',
  shelf: '#c1b49f',
}
const roomFinishes = ['#cdb18b', '#b8c3b1', '#cec6b5', '#b6c4c0']
const cleanPalette: Record<string, string> = {
  wall: '#e8ebe4',
  slab: '#b4c0ad',
  ceiling: '#dfe5df',
  door: '#9fa69b',
  window: '#6e8887',
  site: '#b4c0ad',
  fence: '#87988f',
}

const softDiffuse = `
uniform float v2_soft;
float getLightDiffuse(vec3 worldNormal, vec3 viewDir, vec3 lightDirNorm) {
    float facing = dot(worldNormal, -lightDirNorm);
    float clean = 0.85 * smoothstep(-0.25, 1.0, facing);
    float soft = 0.12 + 0.52 * smoothstep(-0.3, 0.55, facing) + 0.24 * smoothstep(0.6, 1.0, facing);
    return mix(clean, soft, v2_soft);
}`
const hemisphereAmbient = `
void addAmbient(vec3 worldNormal) {
    float sky = smoothstep(-0.6, 1.0, worldNormal.y);
    dDiffuseLight += light_globalAmbient * mix(vec3(0.58, 0.59, 0.58), vec3(1.1, 1.06, 0.98), sky);
}`
const wallAlbedo = `
uniform vec3 material_diffuse;
uniform float v2_wallBase;
void getAlbedo() {
    float lift = smoothstep(0.0, 0.65, vPositionW.y - v2_wallBase);
    dAlbedo = material_diffuse * mix(0.8, 1.0, lift);
}`
const siteAlbedo = `
uniform vec3 material_diffuse;
uniform vec4 v2_siteBounds;
void getAlbedo() {
    vec2 p = (vPositionW.xz - v2_siteBounds.xy) / max(v2_siteBounds.zw, vec2(0.1));
    float sweep = clamp(0.5 + 0.25 * p.x + 0.25 * p.y, 0.0, 1.0);
    dAlbedo = material_diffuse * mix(vec3(0.9, 0.94, 0.88), vec3(1.02, 1.03, 0.98), sweep);
}`

function floorAlbedo(edges: number, wood: boolean) {
  return `
uniform vec3 material_diffuse;
uniform vec4 v2_floorEdges[${edges}];
void getAlbedo() {
    float boundary = 10000.0;
    for (int i = 0; i < ${edges}; i++) {
        vec2 a = v2_floorEdges[i].xy;
        vec2 delta = v2_floorEdges[i].zw - a;
        float t = clamp(dot(vPositionW.xz - a, delta) / max(dot(delta, delta), 0.000001), 0.0, 1.0);
        boundary = min(boundary, length(vPositionW.xz - a - t * delta));
    }
    vec2 p = vPositionW.xz;
    ${
      wood
        ? `
    float plank = floor(p.x / 0.24);
    vec2 board = vec2(p.x / 0.24, p.y / 1.65 + mod(plank, 3.0) * 0.3333);
    vec2 seam = abs(fract(board + 0.5) - 0.5);
    vec2 width = max(fwidth(board) * 0.75, vec2(0.004));
    float join = min(smoothstep(0.0, width.x, seam.x), smoothstep(0.0, width.y, seam.y));
    float grain = sin(p.y * 16.0 + sin(p.x * 12.0)) * 0.012;
    float finish = 0.96 + 0.04 * join + grain + 0.018 * sin(plank * 2.7);
    `
        : `
    vec2 tile = abs(fract(p / 0.65 + 0.5) - 0.5);
    vec2 width = max(fwidth(p / 0.65) * 0.7, vec2(0.003));
    float join = min(smoothstep(0.0, width.x, tile.x), smoothstep(0.0, width.y, tile.y));
    float finish = 0.975 + 0.025 * join;
    `
    }
    dAlbedo = material_diffuse * finish * mix(0.8, 1.0, smoothstep(0.0, 0.32, boundary));
}`
}

export function sceneSemantics(entity: pc.Entity, manifest: PreviewManifest) {
  const objects = new Map(manifest.objects.map((o) => [o.id, o]))
  let current: pc.Entity | null = entity
  while (current && !objects.has(current.name)) current = current.parent as pc.Entity | null
  return current ? objects.get(current.name) : undefined
}

export function applyStylizedMaterials(
  root: pc.Entity,
  manifest: PreviewManifest,
  authoredColors: ReadonlySet<string> = new Set(),
  authoredTextures: ReadonlySet<string> = new Set(),
) {
  const owned: pc.StandardMaterial[] = [],
    fixtures = new Map<string, pc.StandardMaterial[]>()
  const finishes: { material: pc.StandardMaterial; clean: pc.Color; soft: pc.Color }[] = []
  const shared = new Map<string, pc.StandardMaterial>()
  const preservedTextures = new Set<pc.Texture>()
  const rooms = manifest.rooms.map((room) => {
    const matrix = new pc.Mat4().set(room.matrix)
    const polygon = room.polygon.map((p) => matrix.transformPoint(new pc.Vec3(p[0], 0, p[1])))
    const minX = Math.min(...polygon.map((p) => p.x)),
      maxX = Math.max(...polygon.map((p) => p.x)),
      minZ = Math.min(...polygon.map((p) => p.z)),
      maxZ = Math.max(...polygon.map((p) => p.z))
    return { polygon, minX, maxX, minZ, maxZ }
  })
  const woodRooms = [...rooms]
    .sort((a, b) => (b.maxX - b.minX) * (b.maxZ - b.minZ) - (a.maxX - a.minX) * (a.maxZ - a.minZ))
    .slice(0, 2)
  const components = root.findComponents('render') as pc.RenderComponent[]
  const hasDiffuser = new Set<string>()
  for (const component of components) {
    const semantic = sceneSemantics(component.entity, manifest)
    if (
      semantic &&
      component.meshInstances.some((instance) => instance.material?.name === 'ha3d_emitter')
    )
      hasDiffuser.add(semantic.id)
  }
  for (const component of components) {
    const semantic = sceneSemantics(component.entity, manifest)
    const preserveColor =
      !!semantic &&
      (authoredColors.has(semantic.id) ||
        ['door', 'window', 'item', 'procedural-item'].includes(semantic.type))
    for (const instance of component.meshInstances) {
      const original = instance.material as pc.StandardMaterial
      const diffuseMap = semantic && authoredTextures.has(semantic.id) ? original.diffuseMap : null
      const fixture =
        semantic &&
        manifest.emitters.some((s) => s.objectId === semantic.id) &&
        (!hasDiffuser.has(semantic.id) || original.name === 'ha3d_emitter')
      const bounds = instance.aabb
      const key = JSON.stringify([
        semantic?.id ?? component.entity.getGuid(),
        original.diffuse.toArray(),
        original.opacity,
        original.refraction,
        original.cull,
        diffuseMap ? original.id : null,
        original.name === 'ha3d_emitter',
        semantic?.type === 'wall'
          ? bounds.center.y - bounds.halfExtents.y
          : semantic?.type === 'slab'
            ? [bounds.center.toArray(), bounds.halfExtents.toArray()]
            : null,
      ])
      const cached = shared.get(key)
      if (cached) {
        instance.material = cached
        if (fixture) {
          const list = fixtures.get(semantic.id) ?? []
          if (!list.includes(cached)) list.push(cached)
          fixtures.set(semantic.id, list)
        }
        continue
      }
      const material = new pc.StandardMaterial()
      let clean: pc.Color | undefined
      material.name =
        original.name === 'ha3d_emitter' ? 'ha3d_emitter' : 'V2 soft architectural matte'
      const glass = original.refraction >= 0.95 || original.opacity < 0.5
      if (glass) {
        material.diffuse = preserveColor
          ? original.diffuse.clone()
          : new pc.Color().fromString('#b3cecc')
        material.opacity = 0.16
        material.blendType = pc.BLEND_NORMAL
        material.depthWrite = false
        instance.castShadow = false
      } else {
        const color = palette[semantic?.type ?? '']
        if (preserveColor) material.diffuse.copy(original.diffuse)
        else if (color) material.diffuse = new pc.Color().fromString(color)
        else {
          const c = original.diffuse,
            gray = c.r * 0.25 + c.g * 0.6 + c.b * 0.15
          material.diffuse.set(
            0.15 + 0.58 * (gray * 0.5 + c.r * 0.5),
            0.16 + 0.59 * (gray * 0.5 + c.g * 0.5),
            0.15 + 0.57 * (gray * 0.5 + c.b * 0.5),
          )
        }
      }
      const cleanHex = cleanPalette[semantic?.type ?? '']
      if (!glass && cleanHex && !preserveColor) clean = new pc.Color().fromString(cleanHex)
      material.useMetalness = false
      material.specular.set(0, 0, 0)
      material.gloss = 0
      material.useSkybox = false
      material.cull = original.cull
      material.shaderChunksVersion = '2.23'
      const chunks = material.getShaderChunks(pc.SHADERLANGUAGE_GLSL)
      chunks.set('lightDiffuseLambertPS', softDiffuse)
      chunks.set('ambientPS', hemisphereAmbient)
      material.setParameter('v2_soft', 1)
      if (semantic?.type === 'wall' && !glass) {
        chunks.set('diffusePS', wallAlbedo)
        material.setParameter('v2_wallBase', instance.aabb.center.y - instance.aabb.halfExtents.y)
      }
      if (diffuseMap && !glass) {
        preservedTextures.add(diffuseMap)
        material.diffuseMap = diffuseMap
        material.diffuseMapChannel = original.diffuseMapChannel
        material.diffuseMapUv = original.diffuseMapUv
        material.diffuseMapTiling.copy(original.diffuseMapTiling)
        material.diffuseMapOffset.copy(original.diffuseMapOffset)
        material.diffuseMapRotation = original.diffuseMapRotation
      } else if (semantic?.type === 'slab' && !glass) {
        const { center, halfExtents } = instance.aabb
        const room = rooms
          .map((r, index) => ({
            ...r,
            index,
            mismatch: Math.max(
              Math.abs(center.x - halfExtents.x - r.minX),
              Math.abs(center.x + halfExtents.x - r.maxX),
              Math.abs(center.z - halfExtents.z - r.minZ),
              Math.abs(center.z + halfExtents.z - r.maxZ),
            ),
          }))
          .filter(
            (r) => r.mismatch < 0.65 && r.polygon[0] && Math.abs(center.y - r.polygon[0].y) < 0.6,
          )
          .sort((a, b) => a.mismatch - b.mismatch)[0]
        if (room) {
          if (!preserveColor)
            material.diffuse.fromString(roomFinishes[room.index % roomFinishes.length]!)
          // Leave uniform space for the engine on minimum-spec WebGL2 devices.
          if (room.polygon.length <= 32) {
            const woodIndex = woodRooms.findIndex((r) => r.polygon === room.polygon)
            const wood = woodIndex >= 0
            if (wood && !preserveColor)
              material.diffuse.fromString(woodIndex === 0 ? '#cdb18b' : '#c9ba9d')
            if (!preserveColor) clean = new pc.Color().fromString(wood ? '#c5c8ba' : '#bec9c3')
            chunks.set('diffusePS', floorAlbedo(room.polygon.length, wood))
            material.setParameter(
              'v2_floorEdges[0]',
              new Float32Array(
                room.polygon.flatMap((a, i) => {
                  const b = room.polygon[(i + 1) % room.polygon.length]!
                  return [a.x, a.z, b.x, b.z]
                }),
              ),
            )
          }
        } else {
          chunks.set('diffusePS', siteAlbedo)
          material.setParameter(
            'v2_siteBounds',
            new Float32Array([center.x, center.z, halfExtents.x, halfExtents.z]),
          )
        }
      }
      material.update()
      instance.material = material
      shared.set(key, material)
      owned.push(material)
      finishes.push({
        material,
        clean: clean ?? material.diffuse.clone(),
        soft: material.diffuse.clone(),
      })
      if (fixture) {
        const list = fixtures.get(semantic.id) ?? []
        list.push(material)
        fixtures.set(semantic.id, list)
      }
    }
  }
  return {
    fixtures,
    preservedTextures,
    style: (style: SceneStyle) => {
      for (const finish of finishes) {
        finish.material.diffuse.copy(style === 'Soft' ? finish.soft : finish.clean)
        finish.material.setParameter('v2_soft', style === 'Soft' ? 1 : 0)
        finish.material.update()
      }
    },
    dispose: () => {
      for (const material of owned) material.destroy()
    },
  }
}
