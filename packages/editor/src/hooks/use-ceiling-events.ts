import {
  type AnyNodeId,
  type CeilingEvent,
  type CeilingNode,
  emitter,
  resolveLevelId,
  sceneRegistry,
  useScene,
} from '@pascal-app/core'
import { isProceduralItem } from '@pascal-app/core/procedural-items'
import { useViewer } from '@pascal-app/viewer'
import { useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { type Object3D, Plane, Raycaster, Vector2, Vector3 } from 'three'
import {
  canMountAt,
  ceilingMountFrame,
  ceilingMounts,
  createCeilingMount,
} from '../lib/ceiling-mount'
import useEditor from '../store/use-editor'
import { getMovingNode } from '../store/use-interaction-scope'

const UP = new Vector3(0, 1, 0)

/**
 * Reliable pointer events for placing ceiling-attached items.
 *
 * Mirrors {@link useGridEvents} (the floor path): rather than relying on the
 * thin, single-sided `ceiling-grid` overlay mesh to be hit by R3F's raycaster —
 * which misses from the "wrong" camera side, near polygon edges/holes, or while
 * the overlay is mid-reveal, dropping the commit click even though the green box
 * still shows — it intersects a math plane at each ceiling's height (double-sided,
 * so it hits from above or below) and point-in-polygon tests the hit. Emits
 * `ceiling:enter/move/leave/click` so both the placement coordinator and the 2D
 * floor-plan item preview keep working.
 *
 * Active only while a ceiling-attached item is being placed or moved. The
 * `ceiling-grid` mesh no longer emits these events (see `CeilingRenderer`), so
 * this is the single, reliable source.
 */
export function useCeilingEvents() {
  const { camera, gl } = useThree()
  const raycaster = useRef(new Raycaster())
  const pointer = useRef(new Vector2())
  const plane = useRef(new Plane(UP.clone(), 0))
  const worldHit = useRef(new Vector3())
  const meshWorld = useRef(new Vector3())
  const hoveredRef = useRef<string | null>(null)

  useEffect(() => {
    // XR placement is driven by the controller-ray bridge, never screen coordinates.
    if (gl.xr.isPresenting) return
    const canvas = gl.domElement
    const mountsFromFloor = !!canvas.closest?.('[data-ceiling-mounts-from-floor]')

    const isActive = (): boolean => {
      const ed = useEditor.getState()
      if (
        ed.selectedItem?.attachTo === 'ceiling' &&
        (!mountsFromFloor || (ed.mode === 'build' && ed.tool === 'item'))
      )
        return true
      const moving = getMovingNode()
      return (
        (moving?.type === 'item' && moving.asset?.attachTo === 'ceiling') ||
        (isProceduralItem(moving) && moving.recipe.mounting?.attachTo === 'ceiling')
      )
    }

    type Hit = {
      node: CeilingNode
      mesh: Object3D
      world: Vector3
      local: Vector3
      fromFloor?: true
    }

    // The ceiling on the active level whose plane the cursor ray crosses inside
    // its polygon, nearest the camera.
    const pick = (nativeEvent: PointerEvent | MouseEvent, create = false): Hit | null => {
      const activeLevelId = useViewer.getState().selection.levelId
      if (!activeLevelId) return null

      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return null
      pointer.current.x = ((nativeEvent.clientX - rect.left) / rect.width) * 2 - 1
      pointer.current.y = -((nativeEvent.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.current.setFromCamera(pointer.current, camera)
      const { ray } = raycaster.current

      const nodes = useScene.getState().nodes
      if (mountsFromFloor && ray.direction.y < -0.02) {
        const level = sceneRegistry.nodes.get(activeLevelId)
        if (level) {
          level.getWorldPosition(meshWorld.current)
          plane.current.set(UP, -meshWorld.current.y)
          if (ray.intersectPlane(plane.current, worldHit.current)) {
            const levelPoint = level.worldToLocal(worldHit.current.clone())
            const [x, z] = [levelPoint.x, levelPoint.z]
            const mounts = ceilingMounts(activeLevelId)
              .filter((ceiling) => canMountAt(ceiling, x, z))
              .flatMap((node) => {
                const mesh = ceilingMountFrame(node)
                return mesh ? [{ node, mesh, y: mesh.getWorldPosition(new Vector3()).y }] : []
              })
              .sort((a, b) => a.y - b.y)
            const mount = mounts[0]
            const node = mount?.node ?? (create ? createCeilingMount(activeLevelId, x, z) : null)
            const mesh = mount?.mesh ?? (node && ceilingMountFrame(node))
            if (node && mesh) {
              const local = new Vector3(x, 0, z)
              return { node, mesh, local, world: mesh.localToWorld(local.clone()), fromFloor: true }
            }
          }
        }
      }
      const ceilingIds = sceneRegistry.byType.ceiling
      if (!ceilingIds) return null

      let best: Hit | null = null
      let bestDist = Number.POSITIVE_INFINITY

      for (const id of ceilingIds) {
        const node = nodes[id as AnyNodeId] as CeilingNode | undefined
        if (node?.type !== 'ceiling' || node.polygon.length < 3) continue
        if (resolveLevelId(node, nodes) !== activeLevelId) continue
        const mesh = sceneRegistry.nodes.get(id)
        if (!mesh) continue

        mesh.getWorldPosition(meshWorld.current)
        plane.current.set(UP, -meshWorld.current.y)
        if (!raycaster.current.ray.intersectPlane(plane.current, worldHit.current)) continue

        const local = mesh.worldToLocal(worldHit.current.clone())
        if (!canMountAt(node, local.x, local.z)) continue

        const dist = raycaster.current.ray.origin.distanceToSquared(worldHit.current)
        if (dist < bestDist) {
          bestDist = dist
          best = { node, mesh, world: worldHit.current.clone(), local }
        }
      }
      return best
    }

    const buildEvent = (hit: Hit, nativeEvent: PointerEvent | MouseEvent): CeilingEvent => ({
      node: hit.node,
      position: [hit.world.x, hit.world.y, hit.world.z],
      localPosition: [hit.local.x, hit.local.y, hit.local.z],
      normal: [0, hit.fromFloor ? -1 : 1, 0],
      object: hit.mesh,
      stopPropagation: () => {},
      nativeEvent: nativeEvent as never,
    })

    const emitLeave = (nativeEvent: PointerEvent | MouseEvent) => {
      const id = hoveredRef.current
      if (!id) return
      hoveredRef.current = null
      const node = useScene.getState().nodes[id as AnyNodeId] as CeilingNode | undefined
      const mesh = sceneRegistry.nodes.get(id)
      if (!node || !mesh) return
      emitter.emit(
        'ceiling:leave',
        buildEvent(
          { node, mesh, world: meshWorld.current.clone(), local: new Vector3() },
          nativeEvent,
        ),
      )
    }

    const onMove = (e: PointerEvent) => {
      if (!isActive()) {
        emitLeave(e)
        return
      }
      const hit = pick(e)
      if (!hit) {
        emitLeave(e)
        return
      }
      const ev = buildEvent(hit, e)
      if (hoveredRef.current !== hit.node.id) {
        if (hoveredRef.current) emitLeave(e)
        hoveredRef.current = hit.node.id
        emitter.emit('ceiling:enter', ev)
      }
      emitter.emit('ceiling:move', ev)
    }

    const onClick = (e: MouseEvent) => {
      if (useViewer.getState().cameraDragging) return
      if (e.button !== 0) return
      if (!isActive()) return
      const hit = pick(e, true)
      if (!hit) return
      const event = buildEvent(hit, e)
      if (hit.fromFloor) {
        if (hoveredRef.current !== hit.node.id) {
          if (hoveredRef.current) emitLeave(e)
          hoveredRef.current = hit.node.id
          emitter.emit('ceiling:enter', event)
        }
        emitter.emit('ceiling:move', event)
      }
      emitter.emit('ceiling:click', event)
    }

    const onPointerLeave = (e: PointerEvent) => emitLeave(e)

    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('click', onClick)
    canvas.addEventListener('pointerleave', onPointerLeave)

    return () => {
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('click', onClick)
      canvas.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [camera, gl])
}
