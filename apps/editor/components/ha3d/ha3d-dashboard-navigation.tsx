'use client'

import { type BuildingNode, getLevelDisplayName, type LevelNode } from '@pascal-app/core'
import type { SceneGraph } from '@pascal-app/editor'
import { GRAPHICS_PROFILES, GRAPHICS_QUALITY_IDS, useViewer } from '@pascal-app/viewer'
import { useMemo } from 'react'
import { setGraphicsPreference, useHa3dGraphicsQuality } from '../../lib/ha3d/graphics-preferences'
import { type DashboardToolbarProps, Ha3dDashboardToolbar } from './ha3d-dashboard-toolbar'

type NavigationProps = Pick<
  DashboardToolbarProps,
  | 'projectName'
  | 'onCameraPreset'
  | 'controlsCollapsed'
  | 'onControlsCollapsedChange'
  | 'highlightsEnabled'
  | 'onHighlightsEnabledChange'
  | 'markersEnabled'
  | 'onMarkersEnabledChange'
  | 'environmentMode'
  | 'onEnvironmentModeChange'
  | 'children'
> & { scene: SceneGraph }

export function Ha3dDashboardNavigation({ scene, ...props }: NavigationProps) {
  const graphicsQuality = useHa3dGraphicsQuality()
  const selection = useViewer((state) => state.selection)
  const levelMode = useViewer((state) => state.levelMode)
  const cameraMode = useViewer((state) => state.cameraMode)
  const levels = useMemo(
    () =>
      Object.values(scene.nodes)
        .filter(
          (node): node is LevelNode =>
            typeof node === 'object' && node !== null && 'type' in node && node.type === 'level',
        )
        .sort((a, b) => b.level - a.level),
    [scene.nodes],
  )
  return (
    <Ha3dDashboardToolbar
      {...props}
      levels={levels.map((level) => ({ id: level.id, name: getLevelDisplayName(level) }))}
      currentLevelId={levelMode === 'solo' ? selection.levelId : null}
      onLevelChange={(id) => {
        const level = levels.find((level) => level.id === id)
        const viewer = useViewer.getState()
        viewer.setLevelMode(level ? 'solo' : 'stacked')
        viewer.setSelection({
          buildingId: (level?.parentId as BuildingNode['id'] | null) ?? null,
          levelId: level?.id ?? null,
          zoneId: null,
          selectedIds: [],
        })
        props.onCameraPreset('fit')
      }}
      cameraMode={cameraMode}
      onCameraModeChange={(mode) => useViewer.getState().setCameraMode(mode)}
      graphicsQuality={graphicsQuality}
      onQualityChange={(value) => setGraphicsPreference(value as typeof graphicsQuality)}
      qualities={GRAPHICS_QUALITY_IDS.map((id) => ({
        id,
        label: id[0]!.toUpperCase() + id.slice(1),
        description: `${GRAPHICS_PROFILES[id].basicMaterials ? 'Simple materials, no AO or bloom' : 'PBR materials'}; up to ${GRAPHICS_PROFILES[id].occludedLights} shadowed lamps on this device`,
      }))}
    />
  )
}
