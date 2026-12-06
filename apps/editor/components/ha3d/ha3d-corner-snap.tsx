'use client'

import { sceneRegistry, useScene } from '@pascal-app/core'
import { useEditor } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { Magnet } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import { type SnapPoint, snapPoints, snapUpdates } from '../../lib/ha3d/corner-snap'
import { projectEditorPoint } from '../../lib/ha3d/v2/editor-renderer'
import { HA3D_NAV_BUTTON } from './ha3d-view-menu'

export function Ha3dCornerSnap() {
  const viewMode = useEditor((state) => state.viewMode)
  const [active, setActive] = useState(false)
  const [source, setSource] = useState<{ point: SnapPoint; plan: boolean } | null>(null)
  const [points, setPoints] = useState<SnapPoint[]>([])
  const root = useRef<HTMLDivElement>(null)

  const stop = () => {
    setActive(false)
    setSource(null)
  }

  useEffect(() => {
    if (!active) return
    const workspace = root.current?.closest('main')
    if (!workspace) return
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        stop()
      }
    }
    const level = useViewer.getState().selection.levelId
    const pointMap = new Map(points.map((point) => [`${point.id}:${point.index}`, point]))
    const unsubscribe = useViewer.subscribe((state) => {
      if (state.selection.levelId !== level) stop()
    })
    window.addEventListener('keydown', cancel, true)
    let frame: number
    const render = () => {
      const svg = workspace.querySelector<SVGGElement>('[data-floorplan-scene]')
      const matrix = svg?.getScreenCTM()
      const planRect = svg?.ownerSVGElement?.getBoundingClientRect()
      const canvas = workspace.querySelector<HTMLCanvasElement>('canvas[data-ha3d-renderer]')
      const canvasRect = canvas?.getBoundingClientRect()
      const origin = root.current?.getBoundingClientRect()
      if (origin) {
        for (const button of root.current!.querySelectorAll<HTMLButtonElement>('[data-corner]')) {
          const anchor = pointMap.get(button.dataset.corner ?? '')
          let point: { x: number; y: number } | null = null
          const plan = button.dataset.view === 'plan'
          const rect = plan ? planRect : canvasRect
          if (anchor && plan && matrix) {
            point = new DOMPoint(anchor.position[0], anchor.position[2]).matrixTransform(matrix)
          } else if (anchor && !plan && canvas && level) {
            const object = sceneRegistry.nodes.get(level)
            const world = object?.localToWorld(new Vector3(...anchor.position))
            if (world) point = projectEditorPoint(canvas, world)
          }
          const visible =
            !!point &&
            !!rect &&
            point.x >= rect.left &&
            point.x <= rect.right &&
            point.y >= rect.top &&
            point.y <= rect.bottom
          button.hidden = !visible
          if (visible && point) {
            button.style.left = `${point.x - origin.left}px`
            button.style.top = `${point.y - origin.top}px`
          }
        }
      }
      frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', cancel, true)
      unsubscribe()
    }
  }, [active, points])

  const choose = (point: SnapPoint, plan: boolean) => {
    if (!source) {
      setSource({ point, plan })
      return
    }
    if (source.point.id === point.id) return
    const scene = useScene.getState()
    const level = useViewer.getState().selection.levelId
    const candidates = level ? snapPoints(scene.nodes, level) : []
    const moving = candidates.find(
      ({ id, index }) => id === source.point.id && index === source.point.index,
    )
    const fixed = candidates.find(({ id, index }) => id === point.id && index === point.index)
    if (moving && fixed) {
      const updates = snapUpdates(scene.nodes, moving, fixed, plan || source.plan)
      if (updates.length) {
        scene.updateNodes(updates)
        useViewer.getState().setSelection({ selectedIds: [moving.id] })
      }
    }
    stop()
  }

  return (
    <div className="relative" ref={root}>
      <button
        aria-label="Snap corners"
        aria-pressed={active}
        className={HA3D_NAV_BUTTON}
        onClick={() => {
          if (active) stop()
          else {
            const level = useViewer.getState().selection.levelId
            setPoints(level ? snapPoints(useScene.getState().nodes, level) : [])
            setActive(true)
          }
        }}
        title="Snap corners"
        type="button"
      >
        <Magnet aria-hidden className="size-4" />
      </button>
      {active ? (
        <>
          <div
            className="pointer-events-none absolute right-0 bottom-full mb-3 w-max max-w-52 rounded-lg border border-border bg-popover px-3 py-2 text-popover-foreground text-xs shadow-lg"
            role="status"
          >
            {new Set(points.map(({ id }) => id)).size < 2
              ? 'Add two objects or walls to this floor.'
              : source
                ? 'Choose the point to snap to.'
                : 'Choose a corner or wall endpoint to move.'}
          </div>
          {(['plan', 'scene'] as const)
            .filter(
              (view) =>
                viewMode === 'split' || (view === 'plan' ? viewMode === '2d' : viewMode === '3d'),
            )
            .flatMap((view) =>
              points.map((point) => {
                if (view === 'plan' && !point.plan) return null
                if (!source && !point.source) return null
                const picked = source?.point.id === point.id && source.point.index === point.index
                if (source?.point.id === point.id && !picked) return null
                return (
                  <button
                    aria-label={`${point.name}, point ${point.index + 1}, ${view}`}
                    aria-pressed={picked}
                    className="ha3d-corner-point pointer-events-auto absolute z-[90] size-5 -translate-x-1/2 -translate-y-1/2 border-2 border-white shadow-md outline-offset-2 hover:scale-125"
                    data-corner={`${point.id}:${point.index}`}
                    data-view={view}
                    hidden
                    key={`${view}:${point.id}:${point.index}`}
                    onClick={() => choose(point, view === 'plan')}
                    type="button"
                  />
                )
              }),
            )}
        </>
      ) : null}
    </div>
  )
}
