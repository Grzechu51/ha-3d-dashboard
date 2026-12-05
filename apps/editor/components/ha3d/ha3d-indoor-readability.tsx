'use client'

import { sceneRegistry, useScene } from '@pascal-app/core'
import { useGraphicsQuality } from '@pascal-app/viewer'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  bool,
  diffuseColor,
  Fn,
  float,
  If,
  materialColor,
  materialEmissive,
  mix,
  positionWorld,
  uniform,
  vec3,
  vec4,
} from 'three/tsl'
import {
  type Material,
  Matrix4,
  type Mesh,
  MeshLambertNodeMaterial,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  type Node,
} from 'three/webgpu'
import { READABILITY, readabilityRooms } from '../../lib/ha3d/indoor-readability'

type Field = { inverse: Matrix4; index: number; rooms: ReturnType<typeof readabilityRooms> }
type ReadableMaterial = (MeshStandardNodeMaterial | MeshLambertNodeMaterial) & {
  emissiveNode: MeshStandardNodeMaterial['emissiveNode']
}

export function Ha3dIndoorReadability({ daylight }: { daylight: { daylight: number } }) {
  const nodes = useScene((state) => state.nodes)
  const basicMaterials = useGraphicsQuality()?.basicMaterials ?? false
  const replacements = useRef(new Map<Material, { material: ReadableMaterial; version: number }>())
  const replacedMeshes = useRef(
    new Map<Mesh, { original: Mesh['material']; installed: Mesh['material'] }>(),
  )
  const meshFields = useRef(new WeakMap<Mesh, Field>())
  const records = useRef(
    new Map<
      ReadableMaterial,
      {
        original: MeshStandardNodeMaterial['emissiveNode']
        installed: Node<'vec3'>
        allowance: Node<'vec3'>
      }
    >(),
  )
  const day = useMemo(() => uniform(0), [])
  const graph = useMemo(() => {
    const fields = new Map<string, Field>()
    for (const level of Object.values(nodes)) {
      if (level.type !== 'level') continue
      const rooms = readabilityRooms(level.id, nodes)
      fields.set(level.id, { index: fields.size, inverse: new Matrix4(), rooms })
    }
    const identity = new Matrix4()
    const inverse = uniform(identity).onObjectUpdate(
      ({ object }) => meshFields.current.get(object as Mesh)?.inverse ?? identity,
    )
    const index = uniform(-1).onObjectUpdate(
      ({ object }) => meshFields.current.get(object as Mesh)?.index ?? -1,
    )
    const point = inverse.mul(vec4(positionWorld, 1)).xz
    // No extra sampler: textured PBR floors already use the portable backend's texture budget.
    const amount = Fn(() => {
      const value = mix(READABILITY.exteriorNight, READABILITY.exteriorDay, day).toVar()
      for (const field of fields.values()) {
        If(index.equal(field.index), () => {
          for (const room of field.rooms) {
            const inside = bool(false).toVar()
            for (let i = 0; i < room.polygon.length; i++) {
              const a = room.polygon[i]!
              const b = room.polygon[(i + 1) % room.polygon.length]!
              if (Math.abs(b[1] - a[1]) < 1e-8) continue
              const cross = point.y
                .sub(a[1])
                .mul((b[0] - a[0]) / (b[1] - a[1]))
                .add(a[0])
              If(
                point.y
                  .greaterThan(a[1])
                  .xor(point.y.greaterThan(b[1]))
                  .and(point.x.lessThan(cross)),
                () => {
                  inside.assign(inside.not())
                },
              )
            }
            If(inside, () => {
              let access: Node<'float'> = float(0)
              for (const [x, z] of room.windows) {
                const distanceSq = point.x.sub(x).pow(2).add(point.y.sub(z).pow(2))
                access = access.max(float(1).div(distanceSq.div(16).add(1)))
              }
              value.assign(
                mix(
                  access.mul(READABILITY.nightWindow).add(READABILITY.nightBase),
                  access.mul(READABILITY.dayWindow).add(READABILITY.dayBase),
                  day,
                ),
              )
            })
          }
        })
      }
      return value
    })()
    return {
      fields,
      allowance: diffuseColor.rgb.max(vec3(materialColor as unknown as Node<'vec3'>)).mul(amount),
      basicMaterials,
    }
  }, [nodes, day, basicMaterials])
  const nextRefresh = useRef(0)
  useEffect(
    () => () => {
      for (const [material, record] of records.current) {
        if (record.allowance !== graph.allowance) continue
        if (material.emissiveNode === record.installed) {
          material.emissiveNode = record.original
          material.needsUpdate = true
        }
      }
      records.current.clear()
      for (const [mesh, record] of replacedMeshes.current) {
        if (mesh.material === record.installed) mesh.material = record.original
      }
      replacedMeshes.current.clear()
      for (const { material } of replacements.current.values()) material.dispose()
      replacements.current.clear()
      meshFields.current = new WeakMap()
      nextRefresh.current = 0
    },
    [graph],
  )

  useFrame((state) => {
    day.value = daylight.daylight
    for (const [id, field] of graph.fields) {
      const root = sceneRegistry.nodes.get(id)
      if (root) {
        root.updateWorldMatrix(true, false)
        field.inverse.copy(root.matrixWorld).invert()
      }
    }
    if (state.clock.elapsedTime < nextRefresh.current) return
    nextRefresh.current = state.clock.elapsedTime + 0.5
    for (const [id, field] of graph.fields)
      sceneRegistry.nodes.get(id)?.traverse((object) => {
        const mesh = object as Mesh
        if (!mesh.isMesh) return
        meshFields.current.set(mesh, field)
        const previousMesh = replacedMeshes.current.get(mesh)
        const originalMaterials =
          previousMesh?.installed === mesh.material ? previousMesh.original : mesh.material
        let changed = false
        const installedMaterials = (
          Array.isArray(originalMaterials) ? originalMaterials : [originalMaterials]
        ).map((source) => {
          const standard = source as Material & {
            isMeshStandardMaterial?: boolean
            isMeshPhysicalMaterial?: boolean
          }
          if (
            source.transparent ||
            !standard.isMeshStandardMaterial ||
            records.current.has(source as ReadableMaterial)
          )
            return source
          let material: Material = source
          if (graph.basicMaterials || !(source instanceof MeshStandardNodeMaterial)) {
            let record = replacements.current.get(source)
            // Recopy into a fresh material: NodeMaterial.copy would mutate borrowed textures in an existing copy.
            if (!record || record.version !== source.version) {
              if (record) {
                records.current.delete(record.material)
                record.material.dispose()
              }
              const replacement = graph.basicMaterials
                ? (new MeshLambertNodeMaterial() as ReadableMaterial)
                : standard.isMeshPhysicalMaterial
                  ? new MeshPhysicalNodeMaterial()
                  : new MeshStandardNodeMaterial()
              replacement.copy(source as ReadableMaterial)
              if (graph.basicMaterials) {
                replacement.normalMap = null
                replacement.bumpMap = null
                replacement.aoMap = null
                replacement.lightMap = null
                replacement.envMap = null
                replacement.normalNode = null
              }
              record = { material: replacement, version: source.version }
              replacements.current.set(source, record)
            }
            material = record.material
            changed = true
          }
          if (
            !(
              material instanceof MeshStandardNodeMaterial ||
              material instanceof MeshLambertNodeMaterial
            ) ||
            material.transparent ||
            records.current.has(material as ReadableMaterial)
          )
            return material
          const readable = material as ReadableMaterial
          const original = readable.emissiveNode
          const installed = vec3((original ?? materialEmissive) as Node<'vec3'>).add(
            graph.allowance,
          )
          readable.emissiveNode = installed
          material.needsUpdate = true
          records.current.set(readable, { original, installed, allowance: graph.allowance })
          return material
        })
        if (changed) {
          const installed = Array.isArray(originalMaterials)
            ? installedMaterials
            : installedMaterials[0]!
          mesh.material = installed
          replacedMeshes.current.set(mesh, {
            original: originalMaterials,
            installed,
          })
        }
      })
  }, -1)
  return null
}
