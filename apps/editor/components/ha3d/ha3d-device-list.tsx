import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { linkedDashboardEntityIds } from '../../lib/ha3d/dashboard-menu'
import type { EntityBinding } from '../../lib/ha3d/entity-binding'
import type { HomeAssistantLovelaceHost } from '../../lib/ha3d/lovelace-host'
import { Ha3dLovelaceCard } from './ha3d-lovelace-card'

const DEVICE_GROUPS = [
  { title: 'Lighting', domains: ['light'] },
  { title: 'Drives', domains: ['cover'] },
  { title: 'Climate & Air', domains: ['climate', 'fan'] },
  { title: 'Switches & Buttons', domains: ['switch', 'input_boolean', 'button', 'input_button'] },
  { title: 'Sensors', domains: ['sensor', 'binary_sensor'] },
] as const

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
  const config = useMemo(() => {
    const groups = new Map<string, { entity: string; tap_action: { action: string } }[]>()
    for (const entity of visibleKey ? visibleKey.split('\n') : []) {
      const domain = entity.split('.')[0] ?? ''
      const title =
        DEVICE_GROUPS.find(({ domains }) => (domains as readonly string[]).includes(domain))
          ?.title ?? 'Other'
      const group = groups.get(title) ?? []
      group.push({ entity, tap_action: { action: 'more-info' } })
      groups.set(title, group)
    }
    return [...DEVICE_GROUPS.map(({ title }) => title), 'Other'].flatMap((title) => {
      const entities = groups.get(title)
      return entities ? [{ title, type: 'entities', show_header_toggle: false, entities }] : []
    })
  }, [visibleKey])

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
        <div className="grid gap-3">
          {config.map((group) => (
            <Ha3dLovelaceCard config={group} hass={hass} key={group.title} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--ha3d-dashboard-muted)]" role="status">
          No matching devices.
        </p>
      )}
    </div>
  )
}
