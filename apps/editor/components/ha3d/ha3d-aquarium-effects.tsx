'use client'

import { type ItemNode, sceneRegistry } from '@pascal-app/core'
import { SCENE_LAYER } from '@pascal-app/viewer'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { AQUARIUM_BUBBLES, AQUARIUM_GLOW, aquariumBubblePose } from '../../lib/ha3d/aquarium'

export function Ha3dAquariumEffects({
  node,
  pump,
  localLight,
}: {
  node: ItemNode
  pump: boolean
  localLight: boolean
}) {
  const effect = useMemo(() => {
    const root = new Group()
    root.matrixAutoUpdate = false
    root.visible = false
    const geometry = new SphereGeometry(0.5, 6, 4)
    const water = new MeshBasicMaterial({ color: '#b5efff' })
    const bubbles = Array.from({ length: AQUARIUM_BUBBLES }, () => {
      const mesh = new Mesh(geometry, water)
      mesh.raycast = () => {}
      root.add(mesh)
      return mesh
    })
    const lights = AQUARIUM_GLOW.map(({ size, position, color, opacity }) => {
      const material = new MeshBasicMaterial({
        color,
        opacity,
        transparent: opacity < 1,
        depthWrite: opacity === 1,
      })
      const mesh = new Mesh(new BoxGeometry(...size), material)
      mesh.position.set(...position)
      mesh.raycast = () => {}
      root.add(mesh)
      return mesh
    })
    return {
      root,
      bubbles,
      lights,
      geometry,
      water,
      scale: new Vector3(),
    }
  }, [])
  const time = useRef(0)
  useEffect(
    () => () => {
      effect.geometry.dispose()
      effect.water.dispose()
      for (const light of effect.lights) {
        light.geometry.dispose()
        light.material.dispose()
      }
    },
    [effect],
  )

  useFrame((_, dt) => {
    const owner = sceneRegistry.nodes.get(node.id)
    let visible = !!owner?.layers.isEnabled(SCENE_LAYER)
    for (let ancestor = owner; ancestor; ancestor = ancestor.parent ?? undefined)
      visible &&= ancestor.visible
    effect.root.visible = visible && (pump || localLight)
    if (!effect.root.visible || !owner) return
    owner.updateWorldMatrix(true, false)
    effect.root.matrix.copy(owner.matrixWorld).scale(effect.scale.fromArray(node.scale))
    effect.root.matrixWorldNeedsUpdate = true
    for (const light of effect.lights) light.visible = localLight
    time.current = (time.current + dt) % 600
    effect.bubbles.forEach((bubble, index) => {
      bubble.visible = pump
      if (!pump) return
      const { x, y, z, diameter } = aquariumBubblePose(time.current, index)
      bubble.position.set(x, y, z)
      bubble.scale.setScalar(diameter)
    })
  }, 2)

  return <primitive object={effect.root} />
}
