'use client'

import { type AnyNodeId, sceneRegistry } from '@pascal-app/core'
import { SCENE_LAYER } from '@pascal-app/viewer'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
} from 'three'
import {
  SPRINKLER_EXTENSION_METERS,
  SPRINKLER_HEAD,
  type SprinklerSettings,
} from '../../lib/ha3d/sprinkler-asset'
import {
  createSprinklerWater,
  SPRINKLER_WATER_COLOR,
  SPRINKLER_WATER_OPACITY,
  SprinklerMotion,
} from '../../lib/ha3d/sprinkler-water'

const material = new MeshBasicMaterial({
  color: SPRINKLER_WATER_COLOR,
  opacity: SPRINKLER_WATER_OPACITY,
  transparent: true,
  depthWrite: false,
  side: DoubleSide,
})

export function Ha3dSprinkler({
  nodeId,
  running,
  settings,
}: {
  nodeId: AnyNodeId
  running: boolean
  settings: SprinklerSettings
}) {
  const water = useMemo(() => {
    const spray = createSprinklerWater()
    const position = new BufferAttribute(spray.positions, 3).setUsage(DynamicDrawUsage)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', position)
    geometry.setIndex(new BufferAttribute(spray.indices, 1))
    // The bridge needs a normal stream even though the water material is unlit.
    const normals = new Float32Array(spray.positions.length)
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1
    geometry.setAttribute('normal', new BufferAttribute(normals, 3))
    const mesh = new Mesh(geometry, material)
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.raycast = () => {}
    return { spray, position, mesh, motion: new SprinklerMotion() }
  }, [])
  const head = useRef<{ part: Object3D; restY: number } | null>(null)
  useEffect(
    () => () => {
      if (head.current) head.current.part.position.y = head.current.restY
      head.current = null
      water.mesh.geometry.dispose()
    },
    [water],
  )

  useFrame((_, delta) => {
    const owner = sceneRegistry.nodes.get(nodeId)
    const part = owner?.getObjectByName(SPRINKLER_HEAD)
    if (part !== head.current?.part) {
      if (head.current) head.current.part.position.y = head.current.restY
      head.current = part ? { part, restY: part.position.y } : null
    }
    if (!part || !owner || !head.current) {
      water.mesh.visible = false
      return
    }
    let visible = owner.layers.isEnabled(SCENE_LAYER)
    for (let ancestor: Object3D | null = part; ancestor; ancestor = ancestor.parent)
      visible &&= ancestor.visible
    const upload = water.motion.advance(running, delta, visible)
    part.position.y = head.current.restY + water.motion.extension * SPRINKLER_EXTENSION_METERS
    water.mesh.visible = water.motion.spraying
    if (!water.mesh.visible) return
    if (upload) {
      water.spray.update(water.motion.time, settings)
      water.position.needsUpdate = true
    }
    water.mesh.layers.mask = owner.layers.mask
    part.updateWorldMatrix(true, false)
    water.mesh.matrix.copy(part.matrixWorld)
    water.mesh.matrixWorldNeedsUpdate = true
  }, 2)

  return <primitive object={water.mesh} />
}
