import { type AnyNodeId, useScene } from '@pascal-app/core'
import {
  isSprinkler,
  normalizeSprinklerSetting,
  SPRINKLER_SETTINGS_KEY,
  SPRINKLER_SETTINGS_LIMITS,
  type SprinklerSettings,
  sprinklerSettings,
} from '../../lib/ha3d/sprinkler-asset'

const fields = [
  ['distance', 'Spray distance (m)'],
  ['sector', 'Spray sector (°)'],
  ['speed', 'Sweep speed (°/s)'],
] as const

export function Ha3dSprinklerSettings({ nodeId }: { nodeId: AnyNodeId }) {
  const settings = sprinklerSettings(useScene((state) => state.nodes[nodeId]))

  function save(field: keyof SprinklerSettings, value: number) {
    const { nodes, updateNode } = useScene.getState()
    const node = nodes[nodeId]
    if (node?.type !== 'item' || !isSprinkler(node)) return
    const current = sprinklerSettings(node)
    if (current[field] !== value)
      updateNode(nodeId, {
        metadata: { ...node.metadata, [SPRINKLER_SETTINGS_KEY]: { ...current, [field]: value } },
      })
  }

  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <h3 className="font-medium text-sm">Sprinkler spray</h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {fields.map(([field, label]) => (
          <label className="text-muted-foreground text-xs" key={field}>
            {label}
            <input
              className="mt-1 block w-full rounded border border-border bg-background px-2 py-1 text-foreground"
              defaultValue={settings[field]}
              disabled={field === 'speed' && settings.sector === 0}
              key={`${nodeId}:${settings[field]}`}
              {...SPRINKLER_SETTINGS_LIMITS[field]}
              onBlur={({ currentTarget: input }) => {
                const value = Number.isFinite(input.valueAsNumber)
                  ? normalizeSprinklerSetting(field, input.valueAsNumber)
                  : settings[field]
                input.value = String(value)
                save(field, value)
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                event.currentTarget.blur()
              }}
              type="number"
            />
          </label>
        ))}
      </div>
      <p className="mt-2 text-muted-foreground text-xs">
        0° holds position. 1–359° sweeps back and forth. 360° rotates continuously. Rotate the model
        to aim the center of the spray.
      </p>
    </section>
  )
}
