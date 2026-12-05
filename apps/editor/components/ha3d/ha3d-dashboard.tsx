'use client'

import {
  acquireSceneReadOnlyLease,
  applySceneGraphToEditor,
  type SceneGraph,
  useScene,
} from '@pascal-app/editor'
import { SceneEnvironment, useViewer, Viewer, ViewerPresentations } from '@pascal-app/viewer'
import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { restoreHa3dDashboardProjectConfig } from '../../lib/ha3d/dashboard-persistence'
import {
  setDashboardPreference,
  useDashboardPreference,
} from '../../lib/ha3d/dashboard-preferences'
import { useHa3dGraphicsQuality } from '../../lib/ha3d/graphics-preferences'
import { resetHa3dProjectConfig } from '../../lib/ha3d/project-config'
import { useHa3dEnvironmentMode } from '../../lib/ha3d/solar-preferences'
import {
  Ha3dDashboardCameraControls,
  type Ha3dDashboardCameraRequest,
} from './ha3d-dashboard-camera'
import { Ha3dDashboardControls } from './ha3d-dashboard-controls'
import {
  HA3D_INTERACTIVE_HOVER_STYLES,
  Ha3dDashboardInteractions,
} from './ha3d-dashboard-interactions'
import { Ha3dDashboardNavigation } from './ha3d-dashboard-navigation'
import { HA3D_DASHBOARD_THEME_STYLE } from './ha3d-dashboard-theme'
import { Ha3dSunEnvironment } from './ha3d-sun-environment'

export interface Ha3dDashboardSceneMeta {
  id: string
  name: string
  projectId: string | null
  version: number
}

interface Ha3dDashboardProps {
  scene: SceneGraph
  meta: Ha3dDashboardSceneMeta
}

export function Ha3dDashboard({ scene, meta }: Ha3dDashboardProps) {
  const projectId = meta.projectId ?? 'default'
  const [sceneHydrated, setSceneHydrated] = useState(false)
  const [presentationsReady, setPresentationsReady] = useState(false)
  const [viewerReady, setViewerReady] = useState(false)
  const [selectedInteractiveNodeId, setSelectedInteractiveNodeId] = useState<string | null>(null)
  const [expandedInteractiveNodeId, setExpandedInteractiveNodeId] = useState<string | null>(null)
  const { highlights: interactiveHighlights, labels: interactiveMarkers } = useDashboardPreference()
  const graphicsQuality = useHa3dGraphicsQuality()
  const [dashboardControlsCollapsed, setDashboardControlsCollapsed] = useState(true)
  const [environmentMode, setEnvironmentMode] = useHa3dEnvironmentMode()
  const [cameraRequest, setCameraRequest] = useState<Ha3dDashboardCameraRequest | null>(null)

  const requestCameraPreset = useCallback((preset: Ha3dDashboardCameraRequest['preset']) => {
    setCameraRequest((current) => ({
      id: (current?.id ?? 0) + 1,
      preset,
    }))
  }, [])

  useLayoutEffect(() => {
    restoreHa3dDashboardProjectConfig(projectId)
    setPresentationsReady(true)

    return () => {
      setPresentationsReady(false)
      resetHa3dProjectConfig()
    }
  }, [projectId])

  useLayoutEffect(() => {
    const releaseReadOnly = acquireSceneReadOnlyLease()
    const previousLevelMode = useViewer.getState().levelMode
    useViewer.getState().setProjectId(projectId)
    useScene.getState().unloadScene()
    applySceneGraphToEditor(scene)
    useViewer.getState().resetSelection()
    useViewer.getState().setLevelMode('stacked')
    setSceneHydrated(true)
    setViewerReady(false)
    setSelectedInteractiveNodeId(null)
    setExpandedInteractiveNodeId(null)

    return () => {
      setSceneHydrated(false)
      setViewerReady(false)
      setSelectedInteractiveNodeId(null)
      setExpandedInteractiveNodeId(null)
      useViewer.getState().resetSelection()
      useScene.getState().unloadScene()
      useViewer.getState().setLevelMode(previousLevelMode)
      useViewer.getState().setProjectId(null)
      releaseReadOnly()
    }
  }, [projectId, scene])

  useEffect(() => {
    if (!viewerReady) return
    requestCameraPreset('fit')
  }, [requestCameraPreset, viewerReady])

  return (
    <main
      className="ha3d-legacy-dashboard dark @container/ha3d relative h-screen w-screen overflow-hidden bg-[var(--ha3d-dashboard-chrome)] text-foreground"
      style={HA3D_DASHBOARD_THEME_STYLE}
    >
      {sceneHydrated ? (
        <div
          className={
            dashboardControlsCollapsed
              ? 'absolute inset-0 top-14 z-0 overflow-hidden rounded-tl-2xl'
              : 'absolute inset-0 top-14 z-0 overflow-hidden rounded-tl-2xl md:left-[21rem]'
          }
        >
          <Viewer
            graphicsQuality={graphicsQuality}
            defaultRender={{ shading: 'rendered' }}
            hoverStyles={HA3D_INTERACTIVE_HOVER_STYLES}
            onSceneReadyChange={setViewerReady}
            renderContext="viewer"
            sceneReadyKey={`${meta.id}:${meta.version}`}
            selectionManager="custom"
          >
            <SceneEnvironment />
            <Ha3dDashboardCameraControls request={cameraRequest} />
            {presentationsReady ? <ViewerPresentations /> : null}
            <Ha3dSunEnvironment mode={environmentMode} />
            <Ha3dDashboardInteractions
              expandedNodeId={expandedInteractiveNodeId}
              highlightsEnabled={interactiveHighlights}
              markersEnabled={interactiveMarkers}
              onExpandedNodeIdChange={setExpandedInteractiveNodeId}
              onSelectedNodeIdChange={setSelectedInteractiveNodeId}
              selectedNodeId={selectedInteractiveNodeId}
            />
          </Viewer>
        </div>
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 top-0 z-50" title={meta.name}>
        <Ha3dDashboardNavigation
          controlsCollapsed={dashboardControlsCollapsed}
          environmentMode={environmentMode}
          highlightsEnabled={interactiveHighlights}
          markersEnabled={interactiveMarkers}
          onCameraPreset={requestCameraPreset}
          onControlsCollapsedChange={setDashboardControlsCollapsed}
          onEnvironmentModeChange={setEnvironmentMode}
          onHighlightsEnabledChange={(highlights) => setDashboardPreference({ highlights })}
          onMarkersEnabledChange={(labels) => setDashboardPreference({ labels })}
          scene={scene}
        >
          <Link
            className="flex h-9 shrink-0 items-center rounded-full px-3 text-xs hover:bg-[var(--ha3d-dashboard-hover)]"
            href="/"
          >
            Projects
          </Link>
          <Link
            className="flex h-9 shrink-0 items-center rounded-full bg-[var(--ha3d-dashboard-primary-soft)] px-3 text-xs"
            href={`/scene/${meta.id}`}
          >
            Edit
          </Link>
        </Ha3dDashboardNavigation>
      </div>
      <Ha3dDashboardControls
        collapsed={dashboardControlsCollapsed}
        onCollapsedChange={setDashboardControlsCollapsed}
      />

      {!(sceneHydrated && viewerReady && presentationsReady) ? (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-background/85 backdrop-blur-sm">
          <div className="rounded-xl border border-border/70 bg-background px-4 py-3 text-muted-foreground text-sm shadow-xl">
            Loading dashboard…
          </div>
        </div>
      ) : null}
    </main>
  )
}
