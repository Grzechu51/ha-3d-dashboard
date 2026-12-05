'use client'

import { useScene } from '@pascal-app/core'
import { useEditor } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import {
  Box,
  ChevronDown,
  Download,
  Eye,
  Layers,
  PackagePlus,
  Plug,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import {
  getHa3dDashboardAppearanceServerSnapshot,
  getHa3dDashboardAppearanceSnapshot,
  resetHa3dDashboardAppearance,
  subscribeHa3dDashboardAppearance,
  updateHa3dDashboardAppearance,
} from '../../lib/ha3d/dashboard-appearance'
import type { HomeAssistantProjectApiHost } from '../../lib/ha3d/project-api'
import {
  getHomeAssistantRuntimeSnapshot,
  subscribeHomeAssistantRuntime,
} from '../../lib/ha3d/runtime'
import { Ha3dPanelSection, Ha3dSegments } from './ha3d-panel-controls'
import { Ha3dStructureManager } from './ha3d-structure-manager'

const SETTINGS_SECTIONS = [
  { id: 'view', label: 'View' },
  { id: 'assistant', label: 'Home Assistant' },
  { id: 'project', label: 'Project' },
] as const

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function exportPascalJson() {
  const scene = useScene.getState()
  const graph = {
    nodes: scene.nodes,
    rootNodeIds: scene.rootNodeIds,
    collections: scene.collections,
    materials: scene.materials,
    installedPlugins: scene.installedPlugins,
  }
  const projectId = useViewer.getState().projectId ?? 'project'
  const safeId = projectId.replace(/[^a-z0-9_-]+/gi, '-')
  downloadBlob(
    new Blob([JSON.stringify(graph, null, 2)], { type: 'application/json' }),
    `ha3d-${safeId}.json`,
  )
}

export function Ha3dEditorSettings({
  structureHost,
}: {
  structureHost: HomeAssistantProjectApiHost
}) {
  const shadows = useViewer((state) => state.shadows)
  const textures = useViewer((state) => state.textures)
  const cameraMode = useViewer((state) => state.cameraMode)
  const modelExport = useEditor((state) => state.modelExport)
  const runtime = useSyncExternalStore(
    subscribeHomeAssistantRuntime,
    getHomeAssistantRuntimeSnapshot,
    getHomeAssistantRuntimeSnapshot,
  )
  const dashboardAppearance = useSyncExternalStore(
    subscribeHa3dDashboardAppearance,
    getHa3dDashboardAppearanceSnapshot,
    getHa3dDashboardAppearanceServerSnapshot,
  )
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState<string | null>(null)
  const [exporting, setExporting] = useState<string | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [mappingOpen, setMappingOpen] = useState(false)
  const [section, setSection] = useState<(typeof SETTINGS_SECTIONS)[number]['id']>('view')

  const entityCount = runtime.adapter?.listEntities().length ?? 0

  const refreshEntities = async () => {
    const refresh = runtime.adapter?.refreshEntities
    if (!refresh || refreshing) return

    setRefreshing(true)
    setRefreshError(null)
    try {
      await refresh.call(runtime.adapter)
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : 'Entity refresh failed')
    } finally {
      setRefreshing(false)
    }
  }

  const exportModel = async (format: 'glb' | 'obj' | 'stl') => {
    if (!(modelExport && !exporting)) return

    setExporting(format)
    setExportError(null)
    try {
      await modelExport(format, { download: true, onlyVisible: false })
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : `${format.toUpperCase()} export failed`,
      )
    } finally {
      setExporting(null)
    }
  }

  const openCustomObjects = () => {
    const editor = useEditor.getState()
    editor.setPhase('furnish')
    editor.setActiveSidebarPanel('items')
  }

  return (
    <div className="ha3d-editor-pane">
      <Ha3dSegments
        label="Project settings sections"
        onChange={setSection}
        options={SETTINGS_SECTIONS}
        value={section}
      />
      {section === 'view' ? (
        <div className="ha3d-control-stack">
          <Ha3dPanelSection icon={Eye} title="Editor view">
            <div className="ha3d-setting-rows">
              <label className="ha3d-control-row">
                Shadows
                <input
                  className="ha3d-toggle"
                  type="checkbox"
                  checked={shadows}
                  onChange={(event) => useViewer.getState().setShadows(event.currentTarget.checked)}
                />
              </label>
              <label className="ha3d-control-row">
                Materials
                <input
                  className="ha3d-toggle"
                  type="checkbox"
                  checked={textures}
                  onChange={(event) =>
                    useViewer.getState().setTextures(event.currentTarget.checked)
                  }
                />
              </label>
            </div>
            <div className="ha3d-control-field">
              <span>Camera projection</span>
              <Ha3dSegments
                label="Camera projection"
                onChange={useViewer.getState().setCameraMode}
                options={[
                  { id: 'perspective', label: 'Perspective' },
                  { id: 'orthographic', label: 'Orthographic' },
                ]}
                value={cameraMode}
              />
            </div>
          </Ha3dPanelSection>

          <Ha3dPanelSection icon={SlidersHorizontal} title="Dashboard labels">
            <p className="ha3d-control-note">Label appearance on this browser.</p>
            <label className="ha3d-range-row">
              <span>Background opacity</span>
              <output>{Math.round(dashboardAppearance.labelOpacity * 100)}%</output>
              <input
                aria-label="Background opacity"
                max="0.95"
                min="0.35"
                onChange={(event) =>
                  updateHa3dDashboardAppearance({ labelOpacity: Number(event.currentTarget.value) })
                }
                step="0.05"
                type="range"
                value={dashboardAppearance.labelOpacity}
              />
            </label>
            <label className="ha3d-range-row">
              <span>Corner radius</span>
              <output>{dashboardAppearance.labelRadiusPx}px</output>
              <input
                aria-label="Corner radius"
                max="24"
                min="4"
                onChange={(event) =>
                  updateHa3dDashboardAppearance({
                    labelRadiusPx: Number(event.currentTarget.value),
                  })
                }
                step="1"
                type="range"
                value={dashboardAppearance.labelRadiusPx}
              />
            </label>
            <button
              className="ha3d-setting-action"
              onClick={resetHa3dDashboardAppearance}
              type="button"
            >
              <RotateCcw aria-hidden className="size-4" />
              Reset label appearance
            </button>
          </Ha3dPanelSection>
        </div>
      ) : null}

      {section === 'assistant' ? (
        <div className="ha3d-control-stack">
          <Ha3dPanelSection icon={Plug} title="Connection">
            <div className="ha3d-control-row">
              <span role="status">
                {runtime.connected ? `Connected · ${entityCount} entities` : 'Not connected'}
              </span>
              <button
                className="ha3d-setting-action"
                disabled={!runtime.adapter?.refreshEntities || refreshing}
                onClick={() => void refreshEntities()}
                type="button"
              >
                <RefreshCw aria-hidden className={refreshing ? 'size-4 animate-spin' : 'size-4'} />
                {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
            {refreshError ? (
              <p className="text-destructive text-sm" role="alert">
                {refreshError}
              </p>
            ) : null}
          </Ha3dPanelSection>

          <div className="ha3d-panel-disclosures">
            <details
              onToggle={(event) => setMappingOpen(event.currentTarget.open)}
              open={mappingOpen}
            >
              <summary>
                <Layers aria-hidden className="size-4" />
                Home Assistant floors and areas
                <ChevronDown aria-hidden className="ha3d-disclosure-chevron size-4" />
              </summary>
              <div className="ha3d-disclosure-body">
                <p className="ha3d-control-note">
                  Match Home Assistant floors and areas with project levels and rooms.
                </p>
                {mappingOpen ? <Ha3dStructureManager host={structureHost} /> : null}
              </div>
            </details>
          </div>
        </div>
      ) : null}

      {section === 'project' ? (
        <div className="ha3d-control-stack">
          <Ha3dPanelSection icon={Download} title="Export">
            <button className="ha3d-setting-action" onClick={exportPascalJson} type="button">
              <Download aria-hidden className="size-4" />
              Editable project JSON
            </button>
            <div className="grid grid-cols-3 gap-2">
              {(['glb', 'obj', 'stl'] as const).map((format) => (
                <button
                  className="ha3d-setting-action justify-center uppercase"
                  disabled={!modelExport || exporting !== null}
                  key={format}
                  onClick={() => void exportModel(format)}
                  type="button"
                >
                  {exporting === format ? 'Exporting…' : format}
                </button>
              ))}
            </div>
            {exportError ? (
              <p className="text-destructive text-sm" role="alert">
                {exportError}
              </p>
            ) : null}
          </Ha3dPanelSection>
          <Ha3dPanelSection icon={Box} title="Custom objects">
            <button className="ha3d-setting-action" onClick={openCustomObjects} type="button">
              <PackagePlus aria-hidden className="size-4" />
              Open Library
            </button>
          </Ha3dPanelSection>
        </div>
      ) : null}
    </div>
  )
}
