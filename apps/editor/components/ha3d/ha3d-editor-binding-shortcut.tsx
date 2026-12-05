'use client'

import { type AnyNodeId, useScene } from '@pascal-app/core'
import { useEditor, useSidebarStore } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { HousePlug } from 'lucide-react'
import { STANDARD_OUTLET_ASSET_ID } from '../../lib/ha3d/device-assets'
import { ha3dHostPanel, ha3dPlugin } from '../../lib/ha3d/plugin'

export function Ha3dEditorBindingShortcut() {
  const selectedId = useViewer(({ selection }) =>
    selection.selectedIds.length === 1 ? (selection.selectedIds[0] as AnyNodeId) : null,
  )
  const available = useScene(({ installedPlugins, nodes }) => {
    const node = selectedId ? nodes[selectedId] : undefined
    return (
      !!node &&
      installedPlugins.includes(ha3dPlugin.id) &&
      !(node.type === 'item' && node.asset.id === STANDARD_OUTLET_ASSET_ID)
    )
  })
  if (!available) return null

  return (
    <button
      className="flex min-h-9 w-full items-center gap-2 rounded-md border border-border px-2.5 text-left font-medium text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => {
        useSidebarStore.getState().setIsCollapsed(false)
        useEditor.getState().setActiveSidebarPanel(ha3dHostPanel.id)
      }}
      type="button"
    >
      <HousePlug aria-hidden="true" className="size-4 shrink-0" />
      Link Home Assistant entities
    </button>
  )
}
