'use client'

import { getLevelDisplayName, type LevelNode, useScene } from '@pascal-app/core'
import { useEditor } from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import { Camera, Grid3X3, Layers, Sun } from 'lucide-react'
import { useMemo, useSyncExternalStore } from 'react'
import type { Ha3dDashboardCameraPreset } from '../../lib/ha3d/dashboard-camera'
import { Ha3dCornerSnap } from './ha3d-corner-snap'
import { Ha3dOptions, Ha3dPanelSection } from './ha3d-panel-controls'
import { Ha3dSolarControls } from './ha3d-solar-controls'
import { Ha3dSpatialCamera } from './ha3d-spatial-header'
import type { Ha3dEnvironmentMode } from './ha3d-sun-environment'
import { HA3D_NAV_BUTTON, Ha3dViewMenu } from './ha3d-view-menu'

const CAMERA_PRESETS: readonly { id: Ha3dDashboardCameraPreset; label: string }[] = [
  { id: 'fit', label: 'Fit scene' },
  { id: 'iso', label: 'Isometric' },
  { id: 'top', label: 'Top' },
  { id: 'front', label: 'Front' },
  { id: 'right', label: 'Right' },
]

const EDITOR_VIEWS = [
  { id: '2d', label: '2D', name: '2D plan' },
  { id: '3d', label: '3D', name: '3D view' },
  { id: 'split', label: 'Split', name: 'Split view' },
] as const

function levelBuildingId(level: LevelNode, nodes: ReturnType<typeof useScene.getState>['nodes']) {
  const parent = level.parentId
    ? Object.values(nodes).find((node) => node.id === level.parentId)
    : undefined
  return parent?.type === 'building' ? parent.id : null
}

export function Ha3dEditorViewMenu({
  environmentMode,
  onEnvironmentModeChange,
  onCameraPreset: requestCameraPreset,
}: {
  environmentMode: Ha3dEnvironmentMode
  onEnvironmentModeChange: (mode: Ha3dEnvironmentMode) => void
  onCameraPreset: (preset: Ha3dDashboardCameraPreset) => void
}) {
  const selectedLevelId = useViewer((state) => state.selection.levelId)
  const levelMode = useViewer((state) => state.levelMode)
  const levelSignature = useSyncExternalStore(
    useScene.subscribe,
    () =>
      Object.values(useScene.getState().nodes)
        .filter((node): node is LevelNode => node.type === 'level')
        .map((level) => `${level.id}:${level.level}:${level.name ?? ''}:${level.parentId ?? ''}`)
        .sort()
        .join('|'),
    () => '',
  )

  const levels = useMemo(
    () =>
      Object.values(useScene.getState().nodes)
        .filter((node): node is LevelNode => node.type === 'level')
        .sort((left, right) => right.level - left.level),
    [levelSignature],
  )

  const showAllLevels = () => {
    useViewer.getState().setLevelMode('stacked')
    window.requestAnimationFrame(() => requestCameraPreset('fit'))
  }

  const showLevel = (level: LevelNode) => {
    const viewer = useViewer.getState()
    viewer.setSelection({
      buildingId: levelBuildingId(level, useScene.getState().nodes),
      levelId: level.id,
      zoneId: null,
      selectedIds: [],
    })
    viewer.setLevelMode('solo')
    window.requestAnimationFrame(() => requestCameraPreset('fit'))
  }

  const soloLevel = levelMode === 'solo' ? selectedLevelId : null

  return (
    <Ha3dViewMenu label="View settings" title="View settings">
      <div className="ha3d-control-stack">
        <Ha3dPanelSection title="Scene" icon={Layers}>
          <Ha3dOptions
            label="Floor"
            onChange={(id) => {
              const level = levels.find((level) => level.id === id)
              if (level) showLevel(level)
              else showAllLevels()
            }}
            options={[
              { id: '', label: 'All floors' },
              ...levels.map((level) => ({ id: level.id, label: getLevelDisplayName(level) })),
            ]}
            value={soloLevel ?? ''}
          />
        </Ha3dPanelSection>
        <Ha3dPanelSection title="Camera" icon={Camera}>
          <div aria-label="Camera presets" className="ha3d-view-presets" role="group">
            {CAMERA_PRESETS.map((preset) => (
              <button
                className={HA3D_NAV_BUTTON}
                key={preset.id}
                onClick={() => requestCameraPreset(preset.id)}
                type="button"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </Ha3dPanelSection>
        <Ha3dPanelSection title="Time of day" icon={Sun}>
          <Ha3dSolarControls mode={environmentMode} onModeChange={onEnvironmentModeChange} />
        </Ha3dPanelSection>
      </div>
    </Ha3dViewMenu>
  )
}

export function Ha3dEditorCameraToolbar({
  onCameraPreset,
  onSwitchMode,
  switchDisabled,
}: {
  onCameraPreset: (preset: Ha3dDashboardCameraPreset) => void
  onSwitchMode: () => void
  switchDisabled: boolean
}) {
  const viewMode = useEditor((state) => state.viewMode)
  const showGrid = useViewer((state) => state.showGrid)
  const gridStep = useEditor((state) => state.gridSnapStep)
  return (
    <Ha3dSpatialCamera
      mode="edit"
      onCamera={onCameraPreset}
      onSwitchMode={onSwitchMode}
      switchDisabled={switchDisabled}
    >
      {EDITOR_VIEWS.map((view) => (
        <button
          aria-label={view.name}
          aria-pressed={viewMode === view.id}
          className={HA3D_NAV_BUTTON}
          key={view.id}
          onClick={() => useEditor.getState().setViewMode(view.id)}
          type="button"
        >
          {view.label}
        </button>
      ))}
      <button
        aria-label="Show grid"
        aria-pressed={showGrid}
        className={HA3D_NAV_BUTTON}
        onClick={() => useViewer.getState().setShowGrid(!showGrid)}
        title="Show grid"
        type="button"
      >
        <Grid3X3 aria-hidden className="size-4" />
      </button>
      <button
        className={HA3D_NAV_BUTTON}
        onClick={() => {
          const editor = useEditor.getState()
          editor.setSnappingMode('item', 'grid')
          editor.cycleGridSnapStep()
          useViewer.getState().setShowGrid(true)
        }}
        title="Enable object grid snapping and change spacing"
        type="button"
      >
        {gridStep} m
      </button>
      <Ha3dCornerSnap />
    </Ha3dSpatialCamera>
  )
}
