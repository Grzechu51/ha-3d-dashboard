import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { linkedDashboardEntityIds } from '../../lib/ha3d/dashboard-menu'
import type { EntityBinding } from '../../lib/ha3d/entity-binding'
import type { HomeAssistantLovelaceHost } from '../../lib/ha3d/lovelace-host'
import { Ha3dLovelaceCard } from './ha3d-lovelace-card'

export function Ha3dDeviceList({
  bindings,
  hass,
}: {
  bindings: readonly EntityBinding[]
  hass: HomeAssistantLovelaceHost
}) {
  const [search, setSearch] = useState('')
  const ids = useMemo(() => linkedDashboardEntityIds(bindings), [bindings])
  const query = search.trim().toLocaleLowerCase()
  const visibleIds = ids.filter((id) => {
    const name = String(hass.states[id]?.attributes.friendly_name ?? id)
    return !query || name.toLocaleLowerCase().includes(query) || id.includes(query)
  })
  const visibleKey = visibleIds.join('\n')
  const config = useMemo(
    () => ({
      type: 'entities',
      show_header_toggle: false,
      entities: visibleKey
        ? visibleKey.split('\n').map((entity) => ({
            entity,
            tap_action: { action: 'more-info' },
          }))
        : [],
    }),
    [visibleKey],
  )

  if (!ids.length)
    return <p className="text-sm text-muted-foreground">No entities are linked to this scene.</p>

  return (
    <div>
      <div className="ha3d-device-search">
        <label className="ha3d-search-field">
          <Search aria-hidden className="size-4 shrink-0 text-[var(--ha3d-dashboard-muted)]" />
          <input
            aria-label="Find a device"
            className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Find a device"
            type="search"
            value={search}
          />
        </label>
      </div>
      {visibleIds.length ? (
        <Ha3dLovelaceCard config={config} hass={hass} />
      ) : (
        <p className="text-sm text-[var(--ha3d-dashboard-muted)]" role="status">
          No matching devices.
        </p>
      )}
    </div>
  )
}
