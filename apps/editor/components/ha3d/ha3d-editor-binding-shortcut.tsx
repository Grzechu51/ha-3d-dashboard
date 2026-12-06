'use client'

import { type AnyNodeId, useScene } from '@pascal-app/core'
import { useEditor, useSidebarStore } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { ChevronDown, HousePlug, Palette, RotateCcw, RotateCw, ScanLine } from 'lucide-react'
import { useState } from 'react'
import { activatePaintMode } from '../../lib/build-palette'
import { coverWindowId, HA3D_COVER_ASSETS } from '../../lib/ha3d/cover-assets'
import { STANDARD_OUTLET_ASSET_ID } from '../../lib/ha3d/device-assets'
import { ha3dHostPanel, ha3dPlugin } from '../../lib/ha3d/plugin'
import {
  type CoverMountSide,
  fitWindowCover,
  windowCoverMountSide,
} from '../../lib/ha3d/window-cover'
import { Ha3dSegments } from './ha3d-panel-controls'

export function Ha3dEditorBindingShortcut() {
  const selectedId = useViewer(({ selection }) =>
    selection.selectedIds.length === 1 ? (selection.selectedIds[0] as AnyNodeId) : null,
  )
  const node = useScene(({ nodes }) => (selectedId ? nodes[selectedId] : undefined))
  const wall = useScene(({ nodes }) =>
    node?.type === 'window' && node.parentId ? nodes[node.parentId as AnyNodeId] : undefined,
  )
  const cover = useScene(({ nodes }) =>
    wall?.type === 'wall' && node
      ? wall.children
          .map((id) => nodes[id as AnyNodeId])
          .find((child) => child?.type === 'item' && coverWindowId(child) === node.id)
      : undefined,
  )
  const [pickedSide, setPickedSide] = useState<{ id: string; side: CoverMountSide }>()
  if (!node) return null

  const rotate = (sign: number) => {
    if (node.type !== 'item') return
    const [x, y, z] = node.rotation
    const change = (sign * Math.PI) / 12
    const wallMounted = node.asset.attachTo === 'wall' || node.asset.attachTo === 'wall-side'
    useScene.getState().updateNode(node.id, {
      rotation: wallMounted ? [x, y, z + change] : [x, y + change, z],
    })
  }
  const side =
    node.type === 'window' && cover?.type === 'item'
      ? windowCoverMountSide(node, cover)
      : pickedSide?.id === node.id
        ? pickedSide.side
        : undefined
  const applyCover = (assetId: string, mountSide = side, selectCover = true) => {
    if (node.type !== 'window' || wall?.type !== 'wall') return
    const asset = HA3D_COVER_ASSETS.find(({ id }) => id === assetId)
    if (!asset) return
    const fitted = fitWindowCover(
      node,
      wall,
      asset,
      cover?.type === 'item' ? cover : undefined,
      mountSide,
    )
    const scene = useScene.getState()
    if (cover) scene.updateNode(fitted.id, fitted)
    else scene.createNode(fitted, wall.id)
    if (selectCover) useViewer.getState().setSelection({ selectedIds: [fitted.id] })
  }

  return (
    <div className="grid gap-2">
      {node.type === 'item' ? (
        <div className="flex items-center gap-1">
          <button
            aria-label="Rotate left 15°"
            className="rounded border border-border p-2"
            onClick={() => rotate(-1)}
            title="Rotate left 15°"
            type="button"
          >
            <RotateCcw className="size-4" />
          </button>
          <button
            aria-label="Rotate right 15°"
            className="rounded border border-border p-2"
            onClick={() => rotate(1)}
            title="Rotate right 15°"
            type="button"
          >
            <RotateCw className="size-4" />
          </button>
          <button
            className="flex min-h-9 flex-1 items-center gap-2 rounded-md border border-border px-2.5 text-left text-xs hover:bg-accent"
            onClick={() => {
              useSidebarStore.getState().setIsCollapsed(false)
              useEditor.getState().setActiveSidebarPanel('build')
              activatePaintMode()
            }}
            type="button"
          >
            <Palette aria-hidden className="size-4" /> Colors and materials
          </button>
        </div>
      ) : null}
      {node.type === 'window' && wall?.type === 'wall' ? (
        <section
          aria-label="Window covering"
          className="grid gap-2 rounded-lg border border-border bg-card p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-sm">Window covering</h3>
            {cover?.type === 'item' && (
              <button
                className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border px-2 text-xs hover:bg-accent"
                onClick={() => applyCover(cover.asset.id, side, false)}
                type="button"
              >
                <ScanLine aria-hidden className="size-3.5" /> Refit
              </button>
            )}
          </div>
          <Ha3dSegments
            label="Mounting side"
            options={[
              { id: 'interior', label: 'Inside' },
              { id: 'exterior', label: 'Outside' },
            ]}
            value={side ?? 'interior'}
            onChange={(next) => {
              setPickedSide({ id: node.id, side: next })
              if (cover?.type === 'item') applyCover(cover.asset.id, next, false)
            }}
          />
          <details className="ha3d-options">
            <summary>
              <span className="min-w-0 flex-1 font-medium text-xs">
                {cover?.type === 'item' ? cover.asset.name : 'Choose a covering'}
              </span>
              <ChevronDown aria-hidden className="size-4 shrink-0" />
            </summary>
            <div className="grid grid-cols-2 gap-2 p-2">
              {HA3D_COVER_ASSETS.map((asset) => (
                <button
                  aria-pressed={cover?.type === 'item' && cover.asset.id === asset.id}
                  className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-lg border border-border bg-background p-2 text-center font-medium text-xs hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary/10"
                  key={asset.id}
                  onClick={(event) => {
                    event.currentTarget.closest('details')?.removeAttribute('open')
                    applyCover(asset.id, side ?? 'interior', false)
                  }}
                  type="button"
                >
                  <img alt="" className="h-12 w-full object-contain" src={asset.thumbnail} />
                  {asset.name}
                </button>
              ))}
            </div>
          </details>
          {cover?.type === 'item' && (
            <button
              className="rounded-md border border-border py-2 text-xs hover:bg-accent"
              onClick={() => useViewer.getState().setSelection({ selectedIds: [cover.id] })}
              type="button"
            >
              Select covering
            </button>
          )}
        </section>
      ) : null}
      {node.type !== 'item' || node.asset.id !== STANDARD_OUTLET_ASSET_ID ? (
        <button
          className="flex min-h-9 w-full items-center gap-2 rounded-md border border-border px-2.5 text-left font-medium text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => {
            const scene = useScene.getState()
            if (!scene.installedPlugins.includes(ha3dPlugin.id)) {
              scene.setInstalledPlugins([...scene.installedPlugins, ha3dPlugin.id], {
                explicit: true,
              })
            }
            useSidebarStore.getState().setIsCollapsed(false)
            useEditor.getState().setActiveSidebarPanel(ha3dHostPanel.id)
          }}
          type="button"
        >
          <HousePlug aria-hidden="true" className="size-4 shrink-0" />
          Link Home Assistant entities
        </button>
      ) : null}
    </div>
  )
}
