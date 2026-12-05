import { expect, test } from 'bun:test'
import { LevelNode, sceneRegistry, useScene, WallNode } from '@pascal-app/core'
import { GRAPHICS_PROFILES } from '@pascal-app/viewer'
import { useThree } from '@react-three/fiber'
import { create } from '@react-three/test-renderer'
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Texture,
} from 'three'
import {
  MeshLambertNodeMaterial,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
} from 'three/webgpu'
import { GraphicsQualityContext } from '../../../../packages/viewer/dist/components/viewer/graphics-quality-context'
import { Ha3dIndoorReadability } from './ha3d-indoor-readability'

test('readability preserves shared textured materials and restores their original graph on unmount', async () => {
  const previous = useScene.getState()
  const level = LevelNode.parse({ id: 'level_material_readability', children: [] })
  const walls = [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ].map((start, i, points) =>
    WallNode.parse({
      id: `wall_material_readability_${i}`,
      parentId: level.id,
      start,
      end: points[(i + 1) % 4],
    }),
  )
  level.children = walls.map((wall) => wall.id)
  useScene.setState({ nodes: Object.fromEntries([level, ...walls].map((node) => [node.id, node])) })
  const root = new Group()
  const map = new Texture()
  const material = new MeshStandardNodeMaterial({ map })
  const mesh = new Mesh(new BoxGeometry(), material)
  root.add(mesh)
  sceneRegistry.nodes.set(level.id, root)
  const renderer = await create(<Ha3dIndoorReadability daylight={{ daylight: 1 }} />)
  try {
    await renderer.advanceFrames(2, 1 / 60)
    const installed = material.emissiveNode
    expect(installed).not.toBeNull()
    expect(mesh.material).toBe(material)
    expect(material.map).toBe(map)
    await renderer.advanceFrames(60, 1 / 60)
    expect(material.emissiveNode).toBe(installed)
    await renderer.unmount()
    expect(material.emissiveNode).toBeNull()
    expect(material.map).toBe(map)
  } finally {
    await renderer.unmount()
    sceneRegistry.nodes.delete(level.id)
    useScene.setState(previous)
    mesh.geometry.dispose()
    material.dispose()
    map.dispose()
  }
})

test('authored GLTF materials receive fill; LOW simplifies shading and returning to HIGH restores PBR and borrowed maps', async () => {
  const previous = useScene.getState()
  const level = LevelNode.parse({ id: 'level_gltf_readability', children: [] })
  useScene.setState({ nodes: { [level.id]: level } })
  const root = new Group()
  const map = new Texture(),
    normalMap = new Texture()
  const authored = new MeshPhysicalMaterial({
    color: '#bc8d66',
    map,
    normalMap,
    roughness: 0.42,
    metalness: 0.8,
    clearcoat: 0.4,
  })
  const glass = new MeshStandardMaterial({ transparent: true, opacity: 0.2 })
  const mesh = new Mesh(new BoxGeometry(), [authored, glass])
  const copy = new Mesh(mesh.geometry, authored)
  root.add(mesh, copy)
  sceneRegistry.nodes.set(level.id, root)
  let textureDisposals = 0
  map.addEventListener('dispose', () => textureDisposals++)
  normalMap.addEventListener('dispose', () => textureDisposals++)
  let clock: ReturnType<typeof useThree>['clock'] | undefined
  function Fixture() {
    clock = useThree((state) => state.clock)
    return <Ha3dIndoorReadability daylight={{ daylight: 1 }} />
  }
  const make = (quality: 'low' | 'high') => (
    <GraphicsQualityContext.Provider value={GRAPHICS_PROFILES[quality]}>
      <Fixture />
    </GraphicsQualityContext.Provider>
  )
  const renderer = await create(make('high'))
  try {
    await renderer.advanceFrames(2, 1 / 60)
    const high = (mesh.material as MeshPhysicalNodeMaterial[])[0]!
    expect(high).toBeInstanceOf(MeshPhysicalNodeMaterial)
    expect(high.emissiveNode).not.toBeNull()
    expect(high.map).toBe(map)
    expect(high.normalMap).toBe(normalMap)
    expect(high.clearcoat).toBe(0.4)
    expect(high.roughness).toBe(0.42)
    expect(copy.material).toBe(high)
    expect((mesh.material as unknown[])[1]).toBe(glass)
    await renderer.update(make('low'))
    await renderer.advanceFrames(2, 1 / 60)
    const low = (mesh.material as MeshLambertNodeMaterial[])[0]!
    expect(low).toBeInstanceOf(MeshLambertNodeMaterial)
    expect(low.map).toBe(map)
    expect(low.normalMap).toBeNull()
    expect(low.emissiveNode).not.toBeNull()
    const lateMap = new Texture()
    authored.map = lateMap
    authored.needsUpdate = true
    clock!.elapsedTime += 1
    await renderer.advanceFrames(2, 1 / 60)
    expect((copy.material as MeshLambertNodeMaterial).map).toBe(lateMap)
    expect((copy.material as MeshLambertNodeMaterial).emissiveNode).not.toBeNull()
    expect((copy.material as MeshLambertNodeMaterial).normalMap).toBeNull()
    expect(authored.map).toBe(lateMap)
    expect(map.source).not.toBe(lateMap.source)
    authored.map = map
    authored.needsUpdate = true
    lateMap.dispose()
    await renderer.update(make('high'))
    await renderer.advanceFrames(2, 1 / 60)
    expect((copy.material as MeshPhysicalNodeMaterial).normalMap).toBe(normalMap)
    expect(authored.emissive.getHex()).toBe(0)
    await renderer.unmount()
    expect(mesh.material).toEqual([authored, glass])
    expect(copy.material).toBe(authored)
    expect(textureDisposals).toBe(0)
  } finally {
    await renderer.unmount()
    sceneRegistry.nodes.delete(level.id)
    useScene.setState(previous)
    mesh.geometry.dispose()
    authored.dispose()
    glass.dispose()
    map.dispose()
    normalMap.dispose()
  }
})
