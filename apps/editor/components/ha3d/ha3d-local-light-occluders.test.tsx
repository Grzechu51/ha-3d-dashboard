import { expect, test } from 'bun:test'
import { CEILING_DRAW_OFFSET, sceneRegistry } from '@pascal-app/core'
import {
  BATCHED_LAYER,
  LOCAL_LIGHT_OCCLUDER_LAYER,
  SHADOW_ONLY_LAYER,
  useViewer,
} from '@pascal-app/viewer'
import { create } from '@react-three/test-renderer'
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial } from 'three'
import { Ha3dLocalLightOccluders } from './ha3d-local-light-occluders'

test('batched walls block local light while hosted fixtures keep only their ordinary shadows', async () => {
  const geometry = new BoxGeometry(8, 2.7, 0.1)
  const material = new MeshBasicMaterial()
  const wall = new Mesh(geometry, material)
  wall.castShadow = true
  wall.layers.set(BATCHED_LAYER)
  const lamp = new Group()
  const fixture = new Mesh(geometry, material)
  fixture.castShadow = true
  lamp.add(fixture)
  wall.add(lamp)
  sceneRegistry.nodes.set('wall_occlusion', wall)
  sceneRegistry.nodes.set('item_fixture', lamp)
  sceneRegistry.byType.wall!.add('wall_occlusion')
  const previousRevision = useViewer.getState().geometryRevision
  const renderer = await create(<Ha3dLocalLightOccluders />)
  try {
    await renderer.advanceFrames(1, 1 / 60)
    expect(wall.layers.isEnabled(LOCAL_LIGHT_OCCLUDER_LAYER)).toBe(true)
    expect(wall.layers.isEnabled(BATCHED_LAYER)).toBe(true)
    expect(fixture.layers.isEnabled(LOCAL_LIGHT_OCCLUDER_LAYER)).toBe(false)
    expect(fixture.castShadow).toBe(true)
    wall.layers.set(BATCHED_LAYER)
    await renderer.advanceFrames(1, 1 / 60)
    expect(wall.layers.isEnabled(LOCAL_LIGHT_OCCLUDER_LAYER)).toBe(true)
    await renderer.unmount()
    expect(wall.layers.mask).toBe(1 << BATCHED_LAYER)
  } finally {
    await renderer.unmount()
    sceneRegistry.clear()
    useViewer.setState({ geometryRevision: previousRevision })
    geometry.dispose()
    material.dispose()
  }
})

test('a hidden cover borrows its real geometry, follows its transform and respects a hidden level', async () => {
  const geometry = new BoxGeometry(8, 0.1, 4)
  const material = new MeshBasicMaterial()
  const level = new Group()
  const cover = new Mesh(geometry, material)
  cover.castShadow = true
  cover.visible = false
  cover.position.set(4, 2.7, 2)
  level.add(cover)
  sceneRegistry.nodes.set('ceiling_hidden', cover)
  sceneRegistry.byType.ceiling!.add('ceiling_hidden')
  const renderer = await create(<Ha3dLocalLightOccluders />)
  try {
    await renderer.advanceFrames(1, 1 / 60)
    const proxy = renderer.scene.instance.getObjectByName('ha3d-hidden-cover-shadow') as Mesh
    expect(proxy).toBeDefined()
    expect(proxy.geometry).toBe(geometry)
    expect(proxy.layers.isEnabled(SHADOW_ONLY_LAYER)).toBe(true)
    expect(proxy.layers.isEnabled(LOCAL_LIGHT_OCCLUDER_LAYER)).toBe(true)
    expect(proxy.layers.isEnabled(0)).toBe(false)
    expect(proxy.visible).toBe(true)
    expect(proxy.matrix.elements).toEqual(
      cover.matrixWorld.clone().multiply(new Matrix4().makeTranslation(0, CEILING_DRAW_OFFSET, 0))
        .elements,
    )
    cover.visible = true
    await renderer.advanceFrames(1, 1 / 60)
    expect(proxy.visible).toBe(false)
    cover.visible = false
    level.visible = false
    await renderer.advanceFrames(1, 1 / 60)
    expect(proxy.visible).toBe(false)
    let disposed = false
    ;(proxy.material as MeshBasicMaterial).addEventListener('dispose', () => {
      disposed = true
    })
    await renderer.unmount()
    expect(disposed).toBe(true)
    expect(proxy.parent).toBeNull()
    expect(geometry.getAttribute('position').count).toBe(24)
  } finally {
    await renderer.unmount()
    sceneRegistry.clear()
    geometry.dispose()
    material.dispose()
  }
})

test('window frames and opaque glass block light, transparent panes and selection hitboxes do not', async () => {
  const geometry = new BoxGeometry()
  const opaque = new MeshBasicMaterial()
  const glass = new MeshBasicMaterial({ transparent: true, opacity: 0.2 })
  const hitbox = new MeshBasicMaterial({ visible: false })
  const root = new Mesh(geometry, hitbox)
  const frame = new Mesh(geometry, opaque)
  const pane = new Mesh(geometry, glass)
  root.add(frame, pane)
  sceneRegistry.nodes.set('window_shadow', root)
  sceneRegistry.byType.window!.add('window_shadow')
  const renderer = await create(<Ha3dLocalLightOccluders />)
  try {
    await renderer.advanceFrames(1, 1 / 60)
    expect(frame.castShadow).toBe(true)
    expect(frame.layers.isEnabled(LOCAL_LIGHT_OCCLUDER_LAYER)).toBe(true)
    expect(pane.castShadow).toBe(false)
    expect(root.castShadow).toBe(false)
    const lateLeaf = new Mesh(geometry, opaque)
    root.add(lateLeaf)
    await renderer.advanceFrames(1, 1 / 60)
    expect(lateLeaf.castShadow).toBe(true)
    await renderer.unmount()
    expect(frame.castShadow).toBe(false)
    expect(lateLeaf.castShadow).toBe(false)
  } finally {
    await renderer.unmount()
    sceneRegistry.clear()
    geometry.dispose()
    opaque.dispose()
    glass.dispose()
    hitbox.dispose()
  }
})
