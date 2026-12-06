import {
  type EntityBinding,
  homeAssistantPowerToggleService,
  isMomentaryButtonDomain,
  isPowerToggleDomain,
  resolveDashboardInteractionAction,
} from '../entity-binding'
import type { HomeAssistantHassLike } from '../hass-adapter'
import type { PreviewManifest } from './artifact'

export type PreviewGesture = 'tap' | 'hold'
type Pointer = {
  pointerId: number
  clientX: number
  clientY: number
  button: number
  shiftKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
}

export class PreviewPress {
  private pointers = new Set<number>()
  private press: { id: number; x: number; y: number; time: number } | null = null

  down(event: Pointer, time: number) {
    this.pointers.add(event.pointerId)
    this.press =
      this.pointers.size === 1 && event.button === 0 && !this.modified(event)
        ? { id: event.pointerId, x: event.clientX, y: event.clientY, time }
        : null
  }
  private modified(event: Pointer) {
    return event.shiftKey || event.ctrlKey || event.metaKey || event.altKey
  }
  move(event: Pointer) {
    if (
      this.press &&
      (this.modified(event) ||
        Math.hypot(event.clientX - this.press.x, event.clientY - this.press.y) > 8)
    )
      this.cancel()
  }
  up(event: Pointer, time: number): PreviewGesture | null {
    this.move(event)
    const press = this.press
    this.press = null
    this.pointers.delete(event.pointerId)
    return press?.id === event.pointerId ? (time - press.time >= 520 ? 'hold' : 'tap') : null
  }
  cancel() {
    this.press = null
  }
  release(pointerId: number) {
    this.cancel()
    this.pointers.delete(pointerId)
  }
}

export function previewBindings(
  manifest: PreviewManifest,
  bindings: readonly EntityBinding[],
  coverWindowFor?: (id: string) => string | undefined,
) {
  const objects = new Set(manifest.objects.filter((o) => o.authoredVisible).map((o) => o.id))
  const result = new Map<string, EntityBinding[]>()
  for (const binding of bindings) {
    if (!binding.enabled || !objects.has(binding.nodeId)) continue
    const windowId = binding.domain === 'cover' ? coverWindowFor?.(binding.nodeId) : undefined
    for (const id of windowId && objects.has(windowId)
      ? [binding.nodeId, windowId]
      : [binding.nodeId]) {
      const group = result.get(id) ?? []
      if (!group.some((b) => b.entityId === binding.entityId)) group.push(binding)
      result.set(id, group)
    }
  }
  return result
}

export function canTogglePreviewEntity(binding: EntityBinding, state?: string) {
  return (
    binding.enabled &&
    isPowerToggleDomain(binding.domain) &&
    !!homeAssistantPowerToggleService(state)
  )
}

export function canPressPreviewButton(binding: EntityBinding, state?: string) {
  return (
    binding.enabled &&
    isMomentaryButtonDomain(binding.domain) &&
    state !== undefined &&
    state !== 'unavailable'
  )
}

export async function activatePreviewBinding(
  binding: EntityBinding,
  gesture: PreviewGesture | 'press',
  host: Pick<HomeAssistantHassLike, 'states' | 'callService'> & {
    onShowMoreInfo: (entityId: string) => void
  },
) {
  if (!binding.enabled) return
  const entity = host.states[binding.entityId]
  if (gesture === 'press') {
    if (canPressPreviewButton(binding, entity?.state)) {
      await host.callService(binding.domain, 'press', undefined, { entity_id: binding.entityId })
    }
    return
  }
  const action = resolveDashboardInteractionAction(binding, gesture)
  if (action === 'none') return
  if (!entity) throw new Error(`Entity missing: ${binding.entityId}`)
  const service =
    action === 'toggle' && isPowerToggleDomain(binding.domain)
      ? homeAssistantPowerToggleService(entity.state)
      : undefined
  if (service) {
    await host.callService(binding.domain, service, undefined, {
      entity_id: binding.entityId,
    })
  } else host.onShowMoreInfo(binding.entityId)
}
