'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { buildAutomaticDashboardCard } from '../../lib/ha3d/dashboard-menu'
import {
  getHomeAssistantLovelaceHostSnapshot,
  subscribeHomeAssistantLovelaceHost,
} from '../../lib/ha3d/lovelace-host'
import {
  getHa3dProjectConfigSnapshot,
  subscribeHa3dProjectConfig,
} from '../../lib/ha3d/project-config'
import {
  getHomeAssistantRuntimeSnapshot,
  subscribeHomeAssistantRuntime,
} from '../../lib/ha3d/runtime'
import { Ha3dDashboardMenuFrame } from './ha3d-dashboard-menu-frame'
import { Ha3dLovelaceCard } from './ha3d-lovelace-card'

export function Ha3dDashboardControls({
  collapsed,
  onCollapsedChange,
}: {
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
}) {
  const runtime = useSyncExternalStore(
    subscribeHomeAssistantRuntime,
    getHomeAssistantRuntimeSnapshot,
    getHomeAssistantRuntimeSnapshot,
  )
  const lovelaceHost = useSyncExternalStore(
    subscribeHomeAssistantLovelaceHost,
    getHomeAssistantLovelaceHostSnapshot,
    getHomeAssistantLovelaceHostSnapshot,
  )
  const project = useSyncExternalStore(
    subscribeHa3dProjectConfig,
    getHa3dProjectConfigSnapshot,
    getHa3dProjectConfigSnapshot,
  )

  const activeCard = useMemo(
    () =>
      project.dashboardMenu.mode === 'lovelace'
        ? project.dashboardMenu.lovelaceCard
        : buildAutomaticDashboardCard(
            project.bindings
              .filter((binding) => binding.enabled)
              .map((binding) => binding.entityId),
          ),
    [project.bindings, project.dashboardMenu],
  )

  return (
    <Ha3dDashboardMenuFrame
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
      connected={runtime.connected}
    >
      {lovelaceHost ? (
        <Ha3dLovelaceCard config={activeCard} hass={lovelaceHost} />
      ) : (
        <div className="rounded-2xl border border-dashed border-[var(--ha3d-dashboard-border)] px-3 py-5 text-center text-[var(--ha3d-dashboard-muted)] text-xs">
          Home Assistant card runtime is not connected.
        </div>
      )}
    </Ha3dDashboardMenuFrame>
  )
}
