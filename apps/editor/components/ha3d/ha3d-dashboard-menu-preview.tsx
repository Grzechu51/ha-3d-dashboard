'use client'

import { useSyncExternalStore } from 'react'
import {
  getHomeAssistantLovelaceHostSnapshot,
  subscribeHomeAssistantLovelaceHost,
} from '../../lib/ha3d/lovelace-host'
import {
  getHa3dProjectConfigSnapshot,
  subscribeHa3dProjectConfig,
} from '../../lib/ha3d/project-config'
import { Ha3dDeviceList } from './ha3d-device-list'
import { Ha3dLovelaceCard } from './ha3d-lovelace-card'

export function Ha3dDashboardMenuPreview() {
  const project = useSyncExternalStore(
    subscribeHa3dProjectConfig,
    getHa3dProjectConfigSnapshot,
    getHa3dProjectConfigSnapshot,
  )
  const lovelaceHost = useSyncExternalStore(
    subscribeHomeAssistantLovelaceHost,
    getHomeAssistantLovelaceHostSnapshot,
    getHomeAssistantLovelaceHostSnapshot,
  )
  return (
    <section aria-label="Devices preview" className="mt-3" data-ha3d-menu-preview>
      {lovelaceHost ? (
        project.dashboardMenu.mode === 'auto' ? (
          <Ha3dDeviceList bindings={project.bindings} hass={lovelaceHost} />
        ) : (
          <Ha3dLovelaceCard
            config={project.dashboardMenu.lovelaceCard}
            hass={lovelaceHost}
            preview
          />
        )
      ) : (
        <p className="text-sm text-muted-foreground">Home Assistant is disconnected.</p>
      )}
    </section>
  )
}
