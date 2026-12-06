'use client'

import { ChevronDown, Link2, Search } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import {
  type EntityBinding,
  entityDomain,
  type SupportedHomeAssistantDomain,
  type SwitchChannel,
  switchChannelLabel,
} from '../../lib/ha3d/entity-binding'
import { entityFriendlyName, formatHomeAssistantEntityValue } from '../../lib/ha3d/entity-display'
import type { HomeAssistantEntityState } from '../../lib/ha3d/home-assistant-adapter'
import { Ha3dOptions, Ha3dSegments } from './ha3d-panel-controls'

const PAGE_SIZE = 20

export function Ha3dEntityPicker({
  entities,
  bindings,
  channel,
  preferredDomain = '',
  target,
  activeEntityId,
  blockedEntityId,
  onChannelChange,
  onBind,
}: {
  entities: readonly HomeAssistantEntityState[]
  bindings: readonly EntityBinding[]
  channel?: SwitchChannel
  preferredDomain?: SupportedHomeAssistantDomain | ''
  target?: ReactNode
  activeEntityId?: string
  blockedEntityId?: string
  onChannelChange: (channel: SwitchChannel) => void
  onBind: (entity: HomeAssistantEntityState, current: EntityBinding | undefined) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(!!target || bindings.length === 0)
  const [domainFilter, setDomainFilter] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const domains = useMemo(
    () => Array.from(new Set(entities.map((entity) => entityDomain(entity.entityId)!))).sort(),
    [entities],
  )
  const initialDomain = preferredDomain && domains.includes(preferredDomain) ? preferredDomain : ''
  const domain =
    domainFilter === null || (domainFilter && !domains.includes(domainFilter))
      ? initialDomain
      : domainFilter
  const browsing = !!target || !!domain || !!query.trim() || domainFilter === ''
  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    return entities
      .filter((entity) => !domain || entityDomain(entity.entityId) === domain)
      .map((entity) => ({ entity, name: entityFriendlyName(entity) }))
      .filter(
        ({ entity, name }) =>
          !needle ||
          entity.entityId.toLocaleLowerCase().includes(needle) ||
          name.toLocaleLowerCase().includes(needle),
      )
      .sort(
        (a, b) =>
          Number(a.entity.state === 'unavailable') - Number(b.entity.state === 'unavailable') ||
          a.name.localeCompare(b.name) ||
          a.entity.entityId.localeCompare(b.entity.entityId),
      )
  }, [domain, entities, query])
  const current = new Map<SupportedHomeAssistantDomain | SwitchChannel, EntityBinding>(
    bindings.map((binding) => [binding.channel ?? binding.domain, binding]),
  )
  const other = channel && current.get(channel === 'left' ? 'right' : 'left')

  return (
    <details
      className="ha3d-entity-picker"
      onToggle={(event) => setOpen(event.currentTarget.open)}
      open={open}
    >
      <summary>
        <Link2 aria-hidden className="size-4" />
        {target || bindings.length ? 'Link or replace an entity' : 'Link an entity'}
        <ChevronDown aria-hidden className="ha3d-disclosure-chevron size-4" />
      </summary>
      <div className="ha3d-entity-picker-body">
        {target}
        <label className="ha3d-search-field">
          <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <input
            aria-label="Find a Home Assistant entity"
            className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
            onChange={(event) => {
              setQuery(event.target.value)
              setLimit(PAGE_SIZE)
            }}
            placeholder="Name or entity ID"
            type="search"
            value={query}
          />
        </label>
        {channel && (
          <div className="ha3d-control-field">
            <span>Switch rocker</span>
            <Ha3dSegments
              label="Switch rocker"
              options={[
                { id: 'left', label: 'Left rocker' },
                { id: 'right', label: 'Right rocker' },
              ]}
              value={channel}
              onChange={onChannelChange}
            />
          </div>
        )}
        {domains.length > 1 ? (
          <Ha3dOptions
            label="Entity type"
            options={[
              { id: '', label: 'Any compatible type' },
              ...domains.map((name) => ({
                id: name,
                label: name.charAt(0).toUpperCase() + name.slice(1).replaceAll('_', ' '),
              })),
            ]}
            value={domain}
            onChange={(value) => {
              setDomainFilter(value)
              setLimit(PAGE_SIZE)
            }}
          />
        ) : null}
        {!browsing ? (
          <p className="pt-3 text-sm text-muted-foreground">
            Search by name or choose an entity type.
          </p>
        ) : rows.length > 0 ? (
          <div
            aria-label="Compatible entities"
            className="ha3d-entity-results max-h-64 overflow-y-auto"
            role="group"
          >
            {rows.slice(0, limit).map(({ entity, name }) => {
              const slot =
                channel ?? (entityDomain(entity.entityId) as SupportedHomeAssistantDomain)
              const binding = current.get(slot)
              const isBound = (activeEntityId ?? binding?.entityId) === entity.entityId
              const usedByOther =
                other && other.entityId === entity.entityId ? other.channel : undefined

              return (
                <button
                  className="flex min-h-12 w-full items-center justify-between gap-2 px-2.5 py-2 text-left hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={isBound || !!usedByOther || entity.entityId === blockedEntityId}
                  key={entity.entityId}
                  onClick={() => {
                    onBind(entity, binding)
                    setQuery('')
                    setOpen(false)
                  }}
                  type="button"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-sm" title={name}>
                      {name}
                    </span>
                    <span className="block truncate text-muted-foreground text-xs">
                      {entity.entityId}
                    </span>
                  </span>
                  <span className="max-w-[55%] shrink-0 break-words text-right text-muted-foreground text-xs">
                    {isBound
                      ? 'Linked'
                      : entity.entityId === blockedEntityId
                        ? 'Linked to the other control'
                        : usedByOther
                          ? switchChannelLabel(usedByOther)
                          : entity.state === 'unavailable'
                            ? formatHomeAssistantEntityValue(entity)
                            : binding || activeEntityId
                              ? 'Replace'
                              : 'Link'}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="py-3 text-center text-muted-foreground text-xs">
            No compatible entities match this search.
          </p>
        )}
        {browsing && rows.length > limit ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{rows.length} matching entities</span>
            <button
              className="rounded border border-border px-2 py-1 hover:bg-accent"
              onClick={() => setLimit(limit + PAGE_SIZE)}
              type="button"
            >
              Show more
            </button>
          </div>
        ) : null}
      </div>
    </details>
  )
}
