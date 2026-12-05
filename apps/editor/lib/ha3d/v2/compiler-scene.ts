import { Box3, type Object3D, Quaternion, Vector3 } from 'three'
import { coverAssetKind } from '../cover-assets'
import { ThreeCoverWidth } from '../cover-width'
import { isTouchPanelNode } from '../device-assets'
import { HA3D_LED_PATHS } from '../lighting-assets'
import { contactOpeningKind, contactOpeningRestPose } from '../opening-contact'
import { poweredDeviceKindForNode } from '../powered-device'
import { isSprinkler } from '../sprinkler-asset'
import { SCENE_COMPILER_VERSION } from './artifact'
import type { importProject } from './compiler-project'

type Project = ReturnType<typeof importProject>
const structuralKinds = new Set(['wall', 'slab', 'ceiling', 'roof', 'door', 'window'])

export function prepareCoverWidths(root: Object3D, project: Project) {
  root.traverse((object) => {
    const node = project.graph.nodes[object.userData.pascalId] as any
    const kind = coverAssetKind(node?.asset?.id)
    if (kind) new ThreeCoverWidth(object, kind).update(node.scale?.[0] ?? 1)
  })
}

export function stripEditorProxies(root: Object3D) {
  const proxies: Object3D[] = []
  root.traverse((object: any) => {
    if (
      !object.isMesh ||
      !['cutout', 'collision-mesh'].includes(object.name) ||
      object.visible ||
      object.userData.pascalId ||
      object.children.length
    )
      return
    let owner = object.parent
    while (owner && !owner.userData.pascalId) owner = owner.parent
    if (
      (object.name === 'cutout' && ['door', 'window'].includes(owner?.userData.kind)) ||
      (object.name === 'collision-mesh' && owner?.userData.kind === 'wall')
    )
      proxies.push(object)
  })
  for (const proxy of proxies) proxy.removeFromParent()
  return proxies.length
}

export function buildManifest(
  root: Object3D,
  project: Project,
  sourceHash: string,
  semanticObjects?: ReadonlyMap<string, Object3D>,
) {
  root.updateMatrixWorld(true)
  const objects: any[] = []
  const byId = new Map<string, Object3D>()
  const register = (object: Object3D, id = object.userData.pascalId) => {
    if (typeof id !== 'string') return
    const node = project.graph.nodes[id] as any
    if (!node) return
    if (byId.has(id)) throw new Error(`Duplicate exported identity ${id}`)
    byId.set(id, object)
    const position = new Vector3(),
      rotation = new Quaternion(),
      scale = new Vector3()
    object.matrixWorld.decompose(position, rotation, scale)
    const contactRestPose = contactOpeningRestPose(node)
    const poweredDevice = poweredDeviceKindForNode(node)
    objects.push({
      id,
      type: semanticObjects ? node.type : object.userData.kind,
      parentId: node.parentId,
      position: position.toArray(),
      rotation: rotation.toArray(),
      scale: scale.toArray(),
      matrix: object.matrixWorld.toArray(),
      bindings: project.config.bindings.filter((binding) => binding.nodeId === id),
      clips: object.userData.clips ?? [],
      structural: structuralKinds.has(node.type),
      authoredVisible: node.visible !== false,
      ...(coverAssetKind(node.asset?.id) ? { cover: coverAssetKind(node.asset.id) } : {}),
      ...(isSprinkler(node) ? { sprinkler: true } : {}),
      ...(poweredDevice ? { poweredDevice } : {}),
      ...(contactRestPose === undefined
        ? {}
        : {
            contactOpeningRestPose: contactRestPose,
            contactOpeningKind: contactOpeningKind(node),
          }),
    })
  }
  if (semanticObjects) for (const [id, object] of semanticObjects) register(object, id)
  else root.traverse((object) => register(object))
  const nodes = project.graph.nodes as Record<string, any>
  const levelId = (id: string): string | null => {
    const visited = new Set<string>()
    while (nodes[id] && !visited.has(id)) {
      visited.add(id)
      if (nodes[id].type === 'level') return id
      id = nodes[id].parentId
    }
    return null
  }
  const rooms = Object.values(nodes)
    .filter((node) => node.type === 'zone')
    .flatMap((node) => {
      const object = byId.get(node.id)
      if (!object) {
        if (semanticObjects) return []
        throw new Error(`Missing room transform ${node.id}`)
      }
      return [
        {
          id: node.id,
          name: node.name,
          levelId: levelId(node.id),
          polygon: node.polygon,
          matrix: object.matrixWorld.toArray(),
        },
      ]
    })
  const emitters: any[] = []
  for (const binding of project.config.bindings) {
    if (!binding.enabled || binding.domain !== 'light' || binding.channel) continue
    const object = byId.get(binding.nodeId),
      node = nodes[binding.nodeId]
    if (!object || !node || isTouchPanelNode(node)) continue
    const effects =
      node.asset?.interactive?.effects?.filter((effect: any) => effect.kind === 'light') ?? []
    const sources = effects.length ? effects : [{ offset: null }]
    for (let index = 0; index < sources.length; index++) {
      const effect = sources[index]
      const position = effect.offset
        ? object.localToWorld(
            new Vector3()
              .fromArray(effect.offset)
              .multiply(new Vector3().fromArray(node.scale ?? [1, 1, 1])),
          )
        : new Box3().setFromObject(object).getCenter(new Vector3())
      if (![position.x, position.y, position.z].every(Number.isFinite))
        throw new Error('Invalid emitter position')
      const localPath = Object.hasOwn(HA3D_LED_PATHS, node.asset?.id)
        ? HA3D_LED_PATHS[node.asset.id]
        : undefined
      const path = localPath
        ? localPath.map((point) =>
            object
              .localToWorld(
                new Vector3(
                  (effect.offset?.[0] ?? 0) + point[0] * node.asset.dimensions[0],
                  (effect.offset?.[1] ?? 0) + point[1] * node.asset.dimensions[1],
                  (effect.offset?.[2] ?? 0) + point[2] * node.asset.dimensions[2],
                ).multiply(new Vector3().fromArray(node.scale ?? [1, 1, 1])),
              )
              .toArray(),
          )
        : undefined
      emitters.push({
        id: `${binding.nodeId}:${index}`,
        objectId: binding.nodeId,
        entityId: binding.entityId,
        position: position.toArray(),
        ...(path ? { path } : {}),
        levelId: levelId(binding.nodeId),
        kind: path ? 'line' : 'point',
        color: effect.color ?? '#ffffff',
        rangeMeters: effect.distance ?? 8,
        intensityCandela: path ? 300 : 50,
        intensityProvenance: 'shared POC calibration; no measured photometry in V1',
        positionProvenance: effect.offset
          ? 'catalog local offset'
          : 'estimated model bounds center',
      })
    }
  }
  const bounds = new Box3().setFromObject(root)
  return {
    version: 1,
    compilerVersion: SCENE_COMPILER_VERSION,
    coordinateSystem: {
      up: 'Y',
      handedness: 'right',
      units: 'meters',
      rotation: 'quaternion-xyzw',
    },
    source: { ...project.identity, sha256: sourceHash },
    bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
    objects,
    rooms,
    emitters,
    missingBindings: project.missingBindings,
    warnings: project.warnings,
    lighting: {
      exposure: 1,
      toneMapping: 'ACES',
      ambient: 0,
      dynamicShadows: 'all-active-occluded',
    },
    lightmaps: [],
  }
}

export function completeExportNormals(root: Object3D) {
  const generated: string[] = []
  root.traverse((object: any) => {
    if (
      !object.isMesh ||
      !object.geometry?.getAttribute('position') ||
      object.geometry.getAttribute('normal')
    )
      return
    object.geometry = object.geometry.clone()
    object.geometry.computeVertexNormals()
    generated.push(object.name)
  })
  return generated
}

export function completeExportTextureCoordinates(root: Object3D) {
  const fallbacks: string[] = []
  root.traverse((object: any) => {
    if (!object.isMesh) return
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      for (const [slot, texture] of Object.entries(material)) {
        if (!(texture as any)?.isTexture) continue
        const channel = (texture as any).channel ?? 0
        const attribute = channel === 0 ? 'uv' : `uv${channel}`
        if (object.geometry.getAttribute(attribute)) continue
        if (slot !== 'aoMap' || !object.geometry.getAttribute('uv'))
          throw new Error(`Missing ${attribute} for ${slot}: ${object.name}`)
        object.geometry = object.geometry.clone()
        object.geometry.setAttribute(attribute, object.geometry.getAttribute('uv').clone())
        fallbacks.push(
          `${object.name}: ${slot} ${attribute} copied from primary UV; source channel was unresolved`,
        )
      }
    }
  })
  return fallbacks
}

export function validatePreparedGeometry(root: Object3D) {
  let triangles = 0,
    meshes = 0,
    texturedMaterials = 0,
    uv2Meshes = 0
  const issues: string[] = []
  root.traverse((object: any) => {
    if (!object.isMesh) return
    const geometry = object.geometry,
      position = geometry?.getAttribute('position')
    if (!position?.count) return
    let owner = object
    while (owner.parent && !owner.userData.pascalId) owner = owner.parent
    const label = owner.userData.pascalId
      ? `${object.name} (${owner.userData.kind}: ${owner.userData.label}, ${owner.userData.pascalId})`
      : object.name
    meshes++
    triangles += (geometry.index?.count ?? position.count) / 3
    if (!geometry.getAttribute('normal')) issues.push(`Missing normals: ${label}`)
    for (const name of ['position', 'normal', 'uv', 'uv1']) {
      const attribute = geometry.getAttribute(name)
      if (!attribute) continue
      if (attribute.count !== position.count)
        issues.push(`Attribute count mismatch ${name}: ${label}`)
      // Interleaved arrays also contain other attributes, including packed color bytes.
      let finite = true
      for (let vertex = 0; vertex < attribute.count && finite; vertex++)
        for (let component = 0; component < attribute.itemSize; component++)
          if (!Number.isFinite(attribute.getComponent(vertex, component))) {
            finite = false
            break
          }
      if (!finite) issues.push(`Non-finite ${name}: ${label}`)
    }
    if (geometry.getAttribute('uv1')) uv2Meshes++
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material) {
        issues.push(`Missing material: ${label}`)
        continue
      }
      if (material.map) {
        texturedMaterials++
        if (!geometry.getAttribute('uv')) issues.push(`Missing UV for texture: ${label}`)
        if (!material.map.image?.width) issues.push(`Unloaded texture: ${label}`)
      }
    }
    if (geometry.index)
      for (const index of geometry.index.array) {
        if (index >= position.count) {
          issues.push(`Invalid index: ${label}`)
          break
        }
      }
  })
  if (issues.length) throw new Error(issues.join('\n'))
  return { meshes, triangles, texturedMaterials, uv2Meshes }
}
