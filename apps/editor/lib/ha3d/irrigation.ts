import type { EntityBinding } from './entity-binding'

export function isIrrigationPowerDomain(domain: string | null) {
  return domain === 'switch' || domain === 'input_boolean'
}

export function isIrrigationPowerBinding(binding: EntityBinding) {
  return binding.enabled && !binding.channel && isIrrigationPowerDomain(binding.domain)
}

export function irrigationPowerBindings(bindings: readonly EntityBinding[]) {
  const byNode = new Map<string, string[]>()
  for (const binding of bindings) {
    if (!isIrrigationPowerBinding(binding)) continue
    const entities = byNode.get(binding.nodeId) ?? []
    entities.push(binding.entityId)
    byNode.set(binding.nodeId, entities)
  }
  return byNode
}
