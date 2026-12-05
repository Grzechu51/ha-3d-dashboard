import { expect, test } from 'bun:test'
import { BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { isHa3dGlowOccluded } from './glow-occlusion'

test('physical wall occludes a source before its billboard offset, including batched/cutaway walls', () => {
  const geometry = new BoxGeometry(0.1, 3, 4)
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const wall = new Mesh(geometry, material)
  wall.castShadow = true
  const housing = new Group()
  const ray = new Raycaster(new Vector3(-0.1, 1.5, 0), new Vector3(1, 0, 0), 0, 4)
  wall.position.y = 1.5
  wall.updateMatrixWorld()
  expect(isHa3dGlowOccluded(ray, [wall], housing)).toBe(true)
  wall.layers.set(5)
  ray.layers.enable(5)
  expect(isHa3dGlowOccluded(ray, [wall], housing)).toBe(true)
  material.transparent = true
  material.opacity = 0.2
  wall.userData.wallHidden = true
  expect(isHa3dGlowOccluded(ray, [wall], housing)).toBe(true)
  wall.userData.wallHidden = false
  expect(isHa3dGlowOccluded(ray, [wall], housing)).toBe(false)
  material.transparent = false
  wall.position.z = 3
  wall.updateMatrixWorld()
  expect(isHa3dGlowOccluded(ray, [wall], housing)).toBe(false)
  geometry.dispose()
  material.dispose()
})

test('hidden roof blocks halo, hidden level and the housing do not; transparent panes allow it', () => {
  const geometry = new BoxGeometry(4, 0.1, 4)
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const roof = new Mesh(geometry, material)
  roof.castShadow = true
  roof.visible = false
  roof.position.y = 2
  const level = new Group()
  level.add(roof)
  level.updateMatrixWorld(true)
  const ray = new Raycaster(new Vector3(0, 1, 0), new Vector3(0, 1, 0), 0, 4)
  expect(isHa3dGlowOccluded(ray, [roof], new Group())).toBe(true)
  level.visible = false
  expect(isHa3dGlowOccluded(ray, [roof], new Group())).toBe(false)
  level.visible = true
  expect(isHa3dGlowOccluded(ray, [roof], level)).toBe(false)
  material.transparent = true
  material.opacity = 0.2
  expect(isHa3dGlowOccluded(ray, [roof], new Group())).toBe(false)
  geometry.dispose()
  material.dispose()
})
