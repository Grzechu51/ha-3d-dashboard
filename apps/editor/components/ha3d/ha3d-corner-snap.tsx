'use client'

import { sceneRegistry, useScene } from '@pascal-app/core'
import { useEditor } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { Magnet } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import {
  type CornerSnapMode,
  cornerSnapDestination,
  type SnapPoint,
  snapPoints,
  snapUpdates,
} from '../../lib/ha3d/corner-snap'
import { projectEditorPoint } from '../../lib/ha3d/v2/editor-renderer'
import { HA3D_NAV_BUTTON } from './ha3d-view-menu'

export function Ha3dCornerSnap() {
  const viewMode = useEditor((state) => state.viewMode)
  const [active, setActive] = useState(false)
  const [mode, setMode] = useState<CornerSnapMode>('point')
  const [source, setSource] = useState<{ point: SnapPoint; plan: boolean } | null>(null)
  const [target, setTarget] = useState<{ point: SnapPoint; plan: boolean } | null>(null)
  const [message, setMessage] = useState('')
  const [points, setPoints] = useState<SnapPoint[]>([])
  const root = useRef<HTMLDivElement>(null)
  const preview = useRef<SVGLineElement>(null)

  const stop = useCallback(() => {
    setActive(false)
    setSource(null)
    setTarget(null)
    setMessage('')
  }, [])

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
      const levelObject = level ? sceneRegistry.nodes.get(level) : null
      const project = (position: SnapPoint['position'], plan: boolean) => {
        if (plan && matrix) return new DOMPoint(position[0], position[2]).matrixTransform(matrix)
        if (!plan && canvas && levelObject) {
          return projectEditorPoint(canvas, levelObject.localToWorld(new Vector3(...position)))
        }
        return null
      }

      if (origin) {
        for (const button of root.current!.querySelectorAll<HTMLButtonElement>('[data-corner]')) {
          const anchor = pointMap.get(button.dataset.corner ?? '')
          const plan = button.dataset.view === 'plan'
          const rect = plan ? planRect : canvasRect
          const point = anchor ? project(anchor.position, plan) : null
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
        const line = preview.current
        if (line && source && target) {
          const from = project(target.point.position, target.plan)
          const destination = cornerSnapDestination(source.point, target.point, mode)
          const to = project(destination, target.plan)
          line.setAttribute('visibility', from && to ? 'visible' : 'hidden')
          if (from && to) {
            line.setAttribute('x1', String(from.x - origin.left))
            line.setAttribute('y1', String(from.y - origin.top))
            line.setAttribute('x2', String(to.x - origin.left))
            line.setAttribute('y2', String(to.y - origin.top))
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
  }, [active, mode, points, source, stop, target])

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
      const updates = snapUpdates(scene.nodes, moving, fixed, plan || source.plan, mode)
      if (updates.length) {
        scene.updateNodes(updates)
        useViewer.getState().setSelection({ selectedIds: [moving.id] })
        stop()
      } else {
        setMessage('This point is already aligned or cannot move to that reference.')
      }
    } else {
      stop()
    }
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
          <div className="absolute right-0 bottom-full z-[91] mb-3 w-56 rounded-xl border border-border bg-popover p-2 text-popover-foreground text-xs shadow-lg">
            <div aria-label="Corner snap mode" className="mb-2 grid grid-cols-3 gap-1" role="group">
              {(
                [
                  ['point', 'To point'],
                  ['x', 'Align X'],
                  ['z', 'Align Z'],
                ] as const
              ).map(([value, label]) => (
                <button
                  aria-pressed={mode === value}
                  className="rounded-md border border-border px-1 py-1.5 hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/15"
                  key={value}
                  onClick={() => {
                    setMode(value)
                    setMessage('')
                  }}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="px-1 text-muted-foreground" role="status">
              {message ||
                (new Set(points.map(({ id }) => id)).size < 2
                  ? 'Add two elements with corners to this floor.'
                  : source
                    ? 'Choose the reference corner.'
                    : 'Choose a corner or wall endpoint to move.')}
            </p>
          </div>
          {source && target && mode !== 'point' && (
            <svg
              aria-hidden
              className="pointer-events-none absolute top-0 left-0 z-[89] size-px overflow-visible"
            >
              <line
                ref={preview}
                stroke="#67e8f9"
                strokeDasharray="6 4"
                strokeWidth="2"
                visibility="hidden"
              />
            </svg>
          )}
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
                    onBlur={() => setTarget(null)}
                    onFocus={() => source && !picked && setTarget({ point, plan: view === 'plan' })}
                    onPointerEnter={() =>
                      source && !picked && setTarget({ point, plan: view === 'plan' })
                    }
                    onPointerLeave={() => setTarget(null)}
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
