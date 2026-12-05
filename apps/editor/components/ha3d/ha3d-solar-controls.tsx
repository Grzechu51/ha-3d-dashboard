'use client'

import {
  type Ha3dEnvironmentMode,
  setSolarPreference,
  useSolarPreference,
} from '../../lib/ha3d/solar-preferences'
import { Ha3dSegments } from './ha3d-panel-controls'
import { HA3D_VIEW_SELECT } from './ha3d-view-menu'

export function Ha3dSolarControls({
  mode,
  onModeChange,
}: {
  mode: Ha3dEnvironmentMode
  onModeChange: (mode: Ha3dEnvironmentMode) => void
}) {
  const { manualTime } = useSolarPreference()
  const [hour, minute] = manualTime.split(':').map(Number)
  return (
    <div className="space-y-2 text-sm">
      <Ha3dSegments
        label="Time of day"
        onChange={onModeChange}
        options={[
          { id: 'auto', label: 'Live time' },
          { id: 'manual', label: 'Set time' },
        ]}
        value={mode}
      />
      {mode === 'manual' ? (
        <div className="flex items-center gap-3">
          <input
            aria-label="Solar time"
            className={`${HA3D_VIEW_SELECT} w-28`}
            type="time"
            step={60}
            value={manualTime}
            onChange={(event) => setSolarPreference({ manualTime: event.currentTarget.value })}
          />
          <input
            aria-label="Solar time slider"
            aria-valuetext={manualTime}
            className="min-w-12 flex-1 accent-[var(--ha3d-dashboard-primary)]"
            type="range"
            min={0}
            max={1439}
            step={1}
            value={hour! * 60 + minute!}
            onChange={(event) => {
              const minutes = Number(event.currentTarget.value)
              setSolarPreference({
                manualTime: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
              })
            }}
          />
        </div>
      ) : null}
    </div>
  )
}
