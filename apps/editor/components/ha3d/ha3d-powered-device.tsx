import { type AnyNodeId, sceneRegistry } from '@pascal-app/core'
import { SCENE_LAYER } from '@pascal-app/viewer'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
} from 'three'
import {
  AIRFLOW_COLORS,
  type Airflow,
  airflowOpacity,
  createAirflow,
  hasAirflow,
} from '../../lib/ha3d/airflow'
import {
  advanceLouverAngle,
  DEVICE_POWER_COLORS,
  type DeviceIndicatorState,
  POWERED_DEVICES,
  type PoweredDeviceKind,
} from '../../lib/ha3d/powered-device'

const finishes = {
  on: new MeshBasicMaterial({ color: DEVICE_POWER_COLORS.on }),
  off: new MeshBasicMaterial({ color: DEVICE_POWER_COLORS.off }),
  unavailable: new MeshBasicMaterial({ color: DEVICE_POWER_COLORS.unavailable }),
  idle: new MeshBasicMaterial({ color: DEVICE_POWER_COLORS.idle }),
  cooling: new MeshBasicMaterial({ color: DEVICE_POWER_COLORS.cooling }),
  heating: new MeshBasicMaterial({ color: DEVICE_POWER_COLORS.heating }),
}

export function Ha3dPoweredDevice({
  nodeId,
  kind,
  state,
  radiansPerSecond,
  louverRadians,
  airflow,
}: {
  nodeId: AnyNodeId
  kind: PoweredDeviceKind
  state: DeviceIndicatorState
  radiansPerSecond: number
  louverRadians: number
  airflow: Airflow | null
}) {
  const indicator = useRef<{ mesh: Mesh; original: Material | Material[] } | null>(null)
  const rotor = useRef<{ object: Object3D; original: number } | null>(null)
  const louver = useRef<{ object: Object3D; original: number } | null>(null)
  const effect = useMemo(() => {
    if (!hasAirflow(kind)) return null
    const flow = createAirflow(kind)
    const position = new BufferAttribute(flow.positions, 3).setUsage(DynamicDrawUsage)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', position)
    geometry.setIndex(new BufferAttribute(flow.indices, 1))
    const normals = new Float32Array(flow.positions.length)
    for (let axis = 1; axis < normals.length; axis += 3) normals[axis] = 1
    geometry.setAttribute('normal', new BufferAttribute(normals, 3))
    const material = new MeshBasicMaterial({
      color: AIRFLOW_COLORS.neutral,
      opacity: airflowOpacity(kind),
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
    const mesh = new Mesh(geometry, material)
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.raycast = () => {}
    return { flow, position, mesh }
  }, [kind])

  useEffect(
    () => () => {
      effect?.mesh.geometry.dispose()
      effect?.mesh.material.dispose()
    },
    [effect],
  )

  useEffect(
    () => () => {
      if (indicator.current) indicator.current.mesh.material = indicator.current.original
      indicator.current = null
      if (rotor.current) rotor.current.object.rotation.x = rotor.current.original
      rotor.current = null
      if (louver.current) louver.current.object.rotation.x = louver.current.original
      louver.current = null
    },
    [],
  )

  useFrame((_, delta) => {
    const root = sceneRegistry.nodes.get(nodeId)
    const device = POWERED_DEVICES[kind]
    const part = root?.getObjectByName(device.indicator) as Mesh | undefined
    if (indicator.current?.mesh !== part) {
      if (indicator.current) indicator.current.mesh.material = indicator.current.original
      indicator.current = part?.isMesh ? { mesh: part, original: part.material } : null
    }
    if (indicator.current && indicator.current.mesh.material !== finishes[state])
      indicator.current.mesh.material = finishes[state]

    const propeller = device.rotor ? root?.getObjectByName(device.rotor) : undefined
    if (rotor.current?.object !== propeller) {
      if (rotor.current) rotor.current.object.rotation.x = rotor.current.original
      rotor.current = propeller ? { object: propeller, original: propeller.rotation.x } : null
    }
    if (propeller && radiansPerSecond > 0) {
      propeller.rotation.x =
        (propeller.rotation.x + Math.min(delta, 0.1) * radiansPerSecond) % (Math.PI * 2)
    }

    if (!device.louver) return
    const flap = root?.getObjectByName(device.louver)
    if (louver.current?.object !== flap) {
      if (louver.current) louver.current.object.rotation.x = louver.current.original
      louver.current = flap ? { object: flap, original: flap.rotation.x } : null
    }
    if (louver.current) {
      const { object, original } = louver.current
      object.rotation.x = advanceLouverAngle(object.rotation.x, original + louverRadians, delta)
    }
  })

  useFrame((_, delta) => {
    if (!effect) return
    const owner = sceneRegistry.nodes.get(nodeId)
    const outlet = indicator.current?.mesh.parent
    let visible = !!(owner?.layers.isEnabled(SCENE_LAYER) && outlet)
    for (let object = outlet; object; object = object.parent) visible &&= object.visible
    if (effect.flow.advance(delta, airflow?.strength ?? 0, visible, airflow?.tone))
      effect.position.needsUpdate = true
    effect.mesh.visible = effect.flow.visible
    if (!(effect.mesh.visible && owner && outlet && airflow)) return
    effect.mesh.material.color.set(AIRFLOW_COLORS[airflow.tone])
    effect.mesh.layers.mask = owner.layers.mask
    outlet.updateWorldMatrix(true, false)
    effect.mesh.matrix.copy(outlet.matrixWorld)
    effect.mesh.matrixWorldNeedsUpdate = true
  }, 2)

  return effect ? <primitive object={effect.mesh} /> : null
}
