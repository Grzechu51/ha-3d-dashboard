'use client'

import { Camera, ChevronDown, Focus, Layers, List, SlidersHorizontal, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Ha3dEnvironmentMode } from '../../lib/ha3d/solar-preferences'
import { Ha3dOptions, Ha3dPanelSection, Ha3dSegments } from './ha3d-panel-controls'
import { Ha3dSolarControls } from './ha3d-solar-controls'
import { HA3D_NAV_ACTIVE, HA3D_NAV_BUTTON, Ha3dViewMenu } from './ha3d-view-menu'

export type DashboardView = 'fit' | 'iso' | 'top' | 'front' | 'right'

export type DashboardViewProps = {
  levels: readonly { id: string; name: string }[]
  currentLevelId: string | null
  onLevelChange: (id: string | null) => void
  levelsUnavailable?: string
  onCameraPreset: (preset: DashboardView) => void
  activeCameraPreset?: Exclude<DashboardView, 'fit'>
  cameraMode: 'perspective' | 'orthographic'
  onCameraModeChange: (mode: 'perspective' | 'orthographic') => void
  highlightsEnabled: boolean
  onHighlightsEnabledChange: (enabled: boolean) => void
  highlightsUnavailable?: string
  markersEnabled: boolean
  onMarkersEnabledChange: (enabled: boolean) => void
  graphicsQuality: string
  qualities: readonly { id: string; label: string; description: string }[]
  onQualityChange: (quality: string) => void
  environmentMode: Ha3dEnvironmentMode
  onEnvironmentModeChange: (mode: Ha3dEnvironmentMode) => void
  displayOptions?: ReactNode
  projectTools?: ReactNode
}

export type DashboardToolbarProps = DashboardViewProps & {
  projectName?: string
  controlsCollapsed: boolean
  onControlsCollapsedChange: (collapsed: boolean) => void
  dockedView?: { open: boolean; toggle: () => void }
  children?: ReactNode
}

export const HA3D_SETTING_ROW =
  'flex min-h-10 items-center justify-between gap-4 text-sm has-[:disabled]:opacity-55 @max-[700px]/ha3d:min-h-[44px]'

export const HA3D_SETTING_CHECK =
  'size-4 shrink-0 cursor-pointer accent-[var(--ha3d-dashboard-primary)]'

const PRESETS: readonly { id: Exclude<DashboardView, 'fit'>; label: string }[] = [
  { id: 'iso', label: 'Angled' },
  { id: 'top', label: 'Top' },
  { id: 'front', label: 'Front' },
  { id: 'right', label: 'Right' },
]

export function Ha3dDashboardViewSettings({
  levels,
  currentLevelId,
  onLevelChange,
  levelsUnavailable,
  onCameraPreset,
  activeCameraPreset,
  cameraMode,
  onCameraModeChange,
  highlightsEnabled,
  onHighlightsEnabledChange,
  highlightsUnavailable,
  markersEnabled,
  onMarkersEnabledChange,
  graphicsQuality,
  qualities,
  onQualityChange,
  environmentMode,
  onEnvironmentModeChange,
  displayOptions,
  projectTools,
}: DashboardViewProps) {
  return (
    <div className="ha3d-control-stack">
      <Ha3dPanelSection icon={Camera} title="Camera">
        <div aria-label="Camera angle" className="ha3d-view-presets" role="group">
          {PRESETS.map(({ id, label }) => (
            <button
              aria-pressed={activeCameraPreset ? activeCameraPreset === id : undefined}
              className={HA3D_NAV_BUTTON}
              key={id}
              onClick={() => onCameraPreset(id)}
              type="button"
            >
              {id === 'iso' && activeCameraPreset ? '3D' : label}
            </button>
          ))}
        </div>
        <button className="ha3d-setting-action" onClick={() => onCameraPreset('fit')} type="button">
          <Focus aria-hidden className="size-4" />
          Fit scene
        </button>
      </Ha3dPanelSection>

      <Ha3dPanelSection icon={Layers} title="Scene">
        <Ha3dOptions
          label="Floor"
          options={[
            { id: '', label: 'All floors' },
            ...levels.map(({ id, name }) => ({ id, label: name, disabled: !!levelsUnavailable })),
          ]}
          onChange={(id) => onLevelChange(id || null)}
          value={currentLevelId ?? ''}
        />
        <div className="ha3d-setting-rows">
          <label className={HA3D_SETTING_ROW}>
            {activeCameraPreset ? 'Device markers' : 'Device labels'}
            <input
              checked={markersEnabled}
              className={HA3D_SETTING_CHECK}
              onChange={(event) => onMarkersEnabledChange(event.currentTarget.checked)}
              type="checkbox"
            />
          </label>
          <label className={HA3D_SETTING_ROW} title={highlightsUnavailable}>
            Highlight interactive objects
            <input
              checked={highlightsEnabled}
              className={HA3D_SETTING_CHECK}
              disabled={!!highlightsUnavailable}
              onChange={(event) => onHighlightsEnabledChange(event.currentTarget.checked)}
              type="checkbox"
            />
          </label>
          {displayOptions}
        </div>
      </Ha3dPanelSection>

      <Ha3dPanelSection icon={Sun} title="Time of day">
        <Ha3dSolarControls mode={environmentMode} onModeChange={onEnvironmentModeChange} />
      </Ha3dPanelSection>

      <div className="ha3d-panel-disclosures">
        <details>
          <summary>
            <SlidersHorizontal aria-hidden className="size-4" />
            Advanced
            <ChevronDown aria-hidden className="ha3d-disclosure-chevron size-4" />
          </summary>
          <div className="ha3d-disclosure-body">
            <div className="ha3d-control-field">
              <span>Projection</span>
              <Ha3dSegments
                label="Projection"
                onChange={onCameraModeChange}
                options={[
                  { id: 'perspective', label: 'Perspective' },
                  { id: 'orthographic', label: 'Orthographic' },
                ]}
                value={cameraMode}
              />
            </div>
            <Ha3dOptions
              label="Graphics quality"
              onChange={onQualityChange}
              options={qualities}
              value={graphicsQuality}
            />
          </div>
        </details>
        {projectTools}
      </div>
    </div>
  )
}

export function Ha3dDashboardToolbar({
  projectName,
  controlsCollapsed,
  onControlsCollapsedChange,
  dockedView,
  children,
  ...view
}: DashboardToolbarProps) {
  return (
    <nav
      aria-label="Dashboard controls"
      className={`pointer-events-auto relative flex h-14 w-full min-w-0 items-center gap-2 border-[var(--ha3d-dashboard-border)] border-b bg-[var(--ha3d-dashboard-chrome)] px-3 text-[var(--ha3d-dashboard-text)] ${dockedView ? '@max-[520px]/ha3d:h-auto @max-[520px]/ha3d:flex-wrap @max-[520px]/ha3d:gap-y-0 @max-[520px]/ha3d:px-2' : ''}`}
    >
      {projectName ? (
        <h1
          className="order-2 min-w-0 flex-1 truncate px-2 font-semibold text-[15px] @max-[520px]/ha3d:order-first @max-[520px]/ha3d:basis-full @max-[520px]/ha3d:pt-2.5"
          title={projectName}
        >
          {projectName}
        </h1>
      ) : null}
      {children ? <div className="order-1 flex shrink-0 items-center gap-1">{children}</div> : null}
      <div className="order-3 ml-auto flex min-w-0 items-center gap-1">
        <button
          aria-expanded={!controlsCollapsed}
          className={`${HA3D_NAV_BUTTON} ${controlsCollapsed ? '' : HA3D_NAV_ACTIVE}`}
          onClick={() => onControlsCollapsedChange(!controlsCollapsed)}
          type="button"
        >
          <List aria-hidden="true" className="hidden size-4 @min-[385px]/ha3d:block" />
          Devices
        </button>
        {dockedView ? (
          <button
            aria-expanded={dockedView.open}
            className={`${HA3D_NAV_BUTTON} ${dockedView.open ? HA3D_NAV_ACTIVE : ''}`}
            onClick={dockedView.toggle}
            type="button"
          >
            <SlidersHorizontal
              aria-hidden="true"
              className="hidden size-4 @min-[385px]/ha3d:block"
            />
            View
          </button>
        ) : (
          <Ha3dViewMenu>
            <Ha3dDashboardViewSettings {...view} />
          </Ha3dViewMenu>
        )}
        <button
          aria-label="Fit scene"
          className={`${HA3D_NAV_BUTTON} @max-[589px]/ha3d:hidden`}
          onClick={() => view.onCameraPreset('fit')}
          title="Fit scene"
          type="button"
        >
          <Focus aria-hidden="true" className="size-4" />
        </button>
      </div>
    </nav>
  )
}
