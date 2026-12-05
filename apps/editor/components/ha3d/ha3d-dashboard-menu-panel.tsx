'use client'

import { Eye, PanelsTopLeft } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { linkedDashboardEntityIds } from '../../lib/ha3d/dashboard-menu'
import {
  getHa3dProjectConfigSnapshot,
  setDashboardLovelaceCard,
  setDashboardMenuMode,
  subscribeHa3dProjectConfig,
} from '../../lib/ha3d/project-config'
import { Ha3dDashboardMenuPreview } from './ha3d-dashboard-menu-preview'
import { Ha3dLovelaceMenuEditor } from './ha3d-lovelace-menu-editor'
import { Ha3dPanelSection, Ha3dSegments } from './ha3d-panel-controls'

export function Ha3dDashboardMenuPanel() {
  const projectConfig = useSyncExternalStore(
    subscribeHa3dProjectConfig,
    getHa3dProjectConfigSnapshot,
    getHa3dProjectConfigSnapshot,
  )
  const { mode, lovelaceCard } = projectConfig.dashboardMenu
  const custom = mode === 'lovelace'
  const [preview, setPreview] = useState(false)
  const linked = linkedDashboardEntityIds(projectConfig.bindings).length

  return (
    <div className="ha3d-editor-pane">
      <Ha3dPanelSection icon={PanelsTopLeft} title="Devices layout">
        <Ha3dSegments
          label="Devices layout"
          options={[
            { id: 'auto', label: 'Automatic' },
            { id: 'lovelace', label: 'Custom cards' },
          ]}
          value={mode}
          onChange={(id) => {
            setPreview(false)
            setDashboardMenuMode(id)
          }}
        />
        <div className="ha3d-control-row flex-wrap">
          <span className="font-medium text-sm">
            {custom ? 'Card layout' : `${linked} linked ${linked === 1 ? 'entity' : 'entities'}`}
          </span>
          <button
            aria-pressed={preview}
            className="ha3d-setting-action"
            onClick={() => setPreview((value) => !value)}
            type="button"
          >
            <Eye aria-hidden className="size-4" />
            {preview ? (custom ? 'Edit cards' : 'Close preview') : 'Preview'}
          </button>
        </div>
      </Ha3dPanelSection>
      {preview ? (
        <Ha3dDashboardMenuPreview />
      ) : custom ? (
        <div className="mt-3 min-w-0">
          <Ha3dLovelaceMenuEditor config={lovelaceCard} onChange={setDashboardLovelaceCard} />
        </div>
      ) : (
        <p className="ha3d-control-note">
          Home Assistant cards update as you link and unlink entities in the scene.
        </p>
      )}
    </div>
  )
}
