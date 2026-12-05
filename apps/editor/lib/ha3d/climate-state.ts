import type { HomeAssistantEntityState } from './home-assistant-adapter'

const modes = {
  off: 'Off',
  cool: 'Cool',
  heat: 'Heat',
  heat_cool: 'Heat/Cool',
  dry: 'Dry',
  fan_only: 'Fan',
  auto: 'Auto',
} as const

const actions = {
  cooling: 'Cooling',
  heating: 'Heating',
  drying: 'Drying',
  fan: 'Fan only',
  idle: 'Idle',
  preheating: 'Preheating',
  defrosting: 'Defrosting',
  off: 'Off',
} as const

export type ClimateAction = keyof typeof actions

export function resolveHomeAssistantClimateState(
  entity: Pick<HomeAssistantEntityState, 'state' | 'attributes'> | undefined,
): { available: boolean; action: ClimateAction | null; label: string } {
  if (!entity || entity.state === 'unavailable')
    return { available: false, action: null, label: 'Unavailable' }
  if (!Object.hasOwn(modes, entity.state))
    return { available: false, action: null, label: 'Unknown' }
  const mode = entity.state as keyof typeof modes
  const reportedAction = entity.attributes.hvac_action
  const action =
    mode === 'off'
      ? 'off'
      : typeof reportedAction === 'string' && Object.hasOwn(actions, reportedAction)
        ? (reportedAction as ClimateAction)
        : null
  return { available: true, action, label: action ? actions[action] : `Mode · ${modes[mode]}` }
}
