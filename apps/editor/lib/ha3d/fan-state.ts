import type { HomeAssistantEntityState, HomeAssistantServiceCall } from './home-assistant-adapter'

const SET_SPEED = 1

export function readFanPercentage(
  entity: Pick<HomeAssistantEntityState, 'state' | 'attributes'> | undefined,
): number | null {
  if (entity?.state === 'off') return 0
  const value = entity?.attributes.percentage
  return entity?.state === 'on' && typeof value === 'number' && value >= 0 && value <= 100
    ? value
    : null
}

export function fanSpeedPercentage(level: number, levels: number): number {
  return Math.floor((level * 100) / levels)
}

export function resolveFanSpeedControl(entity: HomeAssistantEntityState | undefined) {
  if (entity?.entityId.split('.')[0] !== 'fan') return null
  const features = entity.attributes.supported_features
  if (
    typeof features !== 'number' ||
    !Number.isInteger(features) ||
    features < 0 ||
    !(features & SET_SPEED)
  )
    return null
  const percentage = readFanPercentage(entity)
  if (percentage === null) return null
  const step = entity.attributes.percentage_step
  const levels = typeof step === 'number' && step >= 1 && step <= 100 ? Math.round(100 / step) : 100
  return { percentage, levels, level: Math.round((percentage * levels) / 100) }
}

export function resolveFanSpeedCall(
  entity: HomeAssistantEntityState | undefined,
  percentage: number,
): HomeAssistantServiceCall | null {
  const control = resolveFanSpeedControl(entity)
  if (!entity || !control || !Number.isInteger(percentage) || percentage < 0 || percentage > 100)
    return null
  const level = Math.round((percentage * control.levels) / 100)
  if (percentage !== fanSpeedPercentage(level, control.levels)) return null
  return {
    domain: 'fan',
    service: 'set_percentage',
    data: { percentage },
    target: { entityId: entity.entityId },
  }
}
