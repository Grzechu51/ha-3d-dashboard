import { useScene } from '@pascal-app/core'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { HomeAssistantProjectApiHost } from '../../lib/ha3d/project-api'
import {
  getHa3dProjectConfigSnapshot,
  removeAreaStructureMapping,
  removeFloorStructureMapping,
  subscribeHa3dProjectConfig,
  upsertAreaStructureMapping,
  upsertFloorStructureMapping,
} from '../../lib/ha3d/project-config'
import { loadHomeAssistantStructure } from '../../lib/ha3d/structure'
import type { HomeAssistantStructureSnapshot } from '../../lib/ha3d/structure-snapshot'

function MappingSelect({
  label,
  value,
  targets,
  onChange,
}: {
  label: string
  value: string
  targets: readonly { id: string; name: string }[]
  onChange: (value: string) => void
}) {
  return (
    <label className="grid min-w-0 gap-1 text-sm">
      <span className="break-words">{label}</span>
      <select
        className="min-h-10 w-full rounded-md border border-border bg-background px-2 text-sm"
        onChange={(event) => onChange(event.currentTarget.value)}
        value={value}
      >
        <option value="">No mapping</option>
        {value && !targets.some((item) => item.id === value) ? (
          <option value={value}>Target unavailable</option>
        ) : null}
        {targets.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Ha3dStructureManager({ host }: { host: HomeAssistantProjectApiHost }) {
  const [structure, setStructure] = useState<HomeAssistantStructureSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const nodes = useScene((state) => state.nodes)
  const { structureMappings } = useSyncExternalStore(
    subscribeHa3dProjectConfig,
    getHa3dProjectConfigSnapshot,
    getHa3dProjectConfigSnapshot,
  )
  useEffect(() => {
    let current = true
    setError(null)
    setStructure(null)
    void loadHomeAssistantStructure(host).then(
      (value) => {
        if (current) setStructure(value)
      },
      (cause) => {
        if (current)
          setError(cause instanceof Error ? cause.message : 'Could not load floors and areas')
      },
    )
    return () => {
      current = false
    }
  }, [host, reload])

  const levels = Object.values(nodes).flatMap((node) =>
    node.type === 'level' ? [{ id: node.id, name: node.name ?? `Level ${node.level}` }] : [],
  )
  const zones = Object.values(nodes).filter((node) => node.type === 'zone')
  const floors = new Map(
    structureMappings.floors.map((mapping) => [mapping.floorId, mapping.levelNodeId]),
  )
  const areas = new Map(
    structureMappings.areas.map((mapping) => [mapping.areaId, mapping.zoneNodeId]),
  )

  return (
    <div className="mt-3 space-y-4">
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}{' '}
          <button className="underline" onClick={() => setReload(reload + 1)} type="button">
            Retry
          </button>
        </p>
      ) : !structure ? (
        <p className="text-sm text-muted-foreground" role="status">
          Loading floors and areas…
        </p>
      ) : (
        <>
          {structure.floors.length ? (
            <div className="space-y-3">
              <h3 className="font-semibold text-sm">Floors</h3>
              {structure.floors.map((floor) => (
                <MappingSelect
                  key={floor.id}
                  label={floor.name}
                  value={floors.get(floor.id) ?? ''}
                  targets={levels}
                  onChange={(id) =>
                    id
                      ? upsertFloorStructureMapping(floor.id, id)
                      : removeFloorStructureMapping(floor.id)
                  }
                />
              ))}
            </div>
          ) : null}
          {structure.areas.length ? (
            <div className="space-y-3">
              <h3 className="font-semibold text-sm">Areas</h3>
              {structure.areas.map((area) => {
                const levelId = area.floorId ? floors.get(area.floorId) : undefined
                return (
                  <MappingSelect
                    key={area.id}
                    label={area.name}
                    value={areas.get(area.id) ?? ''}
                    targets={levelId ? zones.filter((zone) => zone.parentId === levelId) : zones}
                    onChange={(id) =>
                      id
                        ? upsertAreaStructureMapping(area.id, id)
                        : removeAreaStructureMapping(area.id)
                    }
                  />
                )
              })}
            </div>
          ) : null}
          {!structure.floors.length && !structure.areas.length ? (
            <p className="text-sm text-muted-foreground">
              There are no Home Assistant floors or areas to link.
            </p>
          ) : null}
          {structureMappings.floors
            .filter(({ floorId }) => !structure.floors.some(({ id }) => id === floorId))
            .map(({ floorId }) => (
              <button
                className="block text-sm underline"
                key={floorId}
                onClick={() => removeFloorStructureMapping(floorId)}
                type="button"
              >
                Remove missing floor mapping · {floorId}
              </button>
            ))}
          {structureMappings.areas
            .filter(({ areaId }) => !structure.areas.some(({ id }) => id === areaId))
            .map(({ areaId }) => (
              <button
                className="block text-sm underline"
                key={areaId}
                onClick={() => removeAreaStructureMapping(areaId)}
                type="button"
              >
                Remove missing area mapping · {areaId}
              </button>
            ))}
        </>
      )}
    </div>
  )
}
