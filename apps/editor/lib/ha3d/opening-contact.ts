import { resolveHomeAssistantCoverOpenFraction, stepCoverOffset } from './cover-state'
import { isDrivewayGate, isWicketGate } from './gate-asset'
import type { HomeAssistantEntityState } from './home-assistant-adapter'

export const FULL_CASEMENT_OPEN_ANGLE = 90
const FULL_TILT_OPEN_ANGLE = 60
export const DEFAULT_WINDOW_CONTACT_OPEN_ANGLE = 30
export const DEFAULT_DOOR_CONTACT_OPEN_ANGLE = 30

export type ContactOpeningKind =
  | 'door'
  | 'sliding-door'
  | 'window'
  | 'french-window'
  | 'tilting-window'
  | 'tilting-casement'
  | 'garage-door'
  | 'wicket-gate'
  | 'driveway-gate'

export function openingBindingDomain(kind: ContactOpeningKind): 'cover' | 'binary_sensor' {
  return kind === 'garage-door' || kind === 'driveway-gate' ? 'cover' : 'binary_sensor'
}

export function drivewayGatePositionState<T extends { state: string }>(
  cover: T | undefined,
  contact: T | undefined,
): T | undefined {
  if (contact?.state === 'off' && cover?.state !== 'opening') return contact
  if (cover && ['open', 'closed', 'opening', 'closing'].includes(cover.state)) return cover
  return contact ?? cover
}

export function isGarageDoor(
  node: { type: string; doorType?: unknown; openingKind?: unknown } | undefined,
) {
  return (
    node?.type === 'door' &&
    node.openingKind !== 'opening' &&
    (node.doorType === 'garage-sectional' || node.doorType === 'garage-tiltup')
  )
}

export function isNativeOpeningCover(
  node: (NonNullable<Parameters<typeof isGarageDoor>[0]> & { asset?: { id?: string } }) | undefined,
) {
  return isGarageDoor(node) || isDrivewayGate(node)
}

export function windowContactMaxAngle(windowType: unknown, mode?: 'turn' | 'tilt') {
  return windowType === 'awning' ||
    windowType === 'hopper' ||
    (windowType === 'casement' && mode === 'tilt')
    ? FULL_TILT_OPEN_ANGLE
    : FULL_CASEMENT_OPEN_ANGLE
}

export function windowContactOpenAngle(maxAngle: number, savedAngle?: number) {
  return Math.min(
    savedAngle ??
      (maxAngle === FULL_TILT_OPEN_ANGLE ? DEFAULT_WINDOW_CONTACT_OPEN_ANGLE : maxAngle),
    maxAngle,
  )
}

function isSlidingDoor(doorType: unknown) {
  return doorType === 'sliding' || doorType === 'pocket' || doorType === 'barn'
}

export function contactOpeningKind(node: {
  type: string
  doorType?: unknown
  windowType?: unknown
  casementStyle?: unknown
  asset?: { id?: string }
}): ContactOpeningKind {
  if (isWicketGate(node)) return 'wicket-gate'
  if (isDrivewayGate(node)) return 'driveway-gate'
  if (isGarageDoor(node)) return 'garage-door'
  if (node.type === 'door') return isSlidingDoor(node.doorType) ? 'sliding-door' : 'door'
  if (node.windowType === 'casement' && node.casementStyle === 'french') return 'french-window'
  return windowContactMaxAngle(node.windowType) === FULL_TILT_OPEN_ANGLE
    ? 'tilting-window'
    : 'window'
}

export function configuredOpeningKind(
  kind: ContactOpeningKind,
  mode?: 'turn' | 'tilt',
): ContactOpeningKind {
  return kind === 'window' && mode === 'tilt' ? 'tilting-casement' : kind
}

export function contactWindowRestPose(
  node:
    | {
        type: string
        windowType?: unknown
        openingKind?: unknown
        operationState?: unknown
      }
    | undefined,
): number | undefined {
  if (
    node?.type !== 'window' ||
    node.openingKind === 'opening' ||
    !(
      node.windowType === 'awning' ||
      node.windowType === 'hopper' ||
      node.windowType === 'casement'
    )
  )
    return undefined
  const value = node.operationState
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
}

export function isWindowContact(entity: Pick<HomeAssistantEntityState, 'attributes'> | undefined) {
  const deviceClass = entity?.attributes.device_class
  return deviceClass === 'window' || deviceClass === 'opening'
}

export function contactOpeningRestPose(
  node:
    | (NonNullable<Parameters<typeof contactWindowRestPose>[0]> & {
        doorType?: unknown
        swingAngle?: unknown
        asset?: { id?: string }
      })
    | undefined,
): number | undefined {
  if (isWicketGate(node) || isDrivewayGate(node)) return 0
  if (node?.type !== 'door') return contactWindowRestPose(node)
  if (node.openingKind === 'opening') return undefined
  if (isSlidingDoor(node.doorType) || isGarageDoor(node)) {
    const value = node.operationState
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
  }
  const doorType = node.doorType ?? 'hinged'
  if (doorType !== 'hinged' && doorType !== 'double' && doorType !== 'french') return undefined
  const angle = node.swingAngle
  return typeof angle === 'number' && Number.isFinite(angle)
    ? Math.min(1, Math.max(0, angle / (Math.PI / 2)))
    : 0
}

export function contactOpeningTarget(
  kind: ContactOpeningKind,
  entity: Pick<HomeAssistantEntityState, 'state' | 'attributes'> | undefined,
  windowOpenAngle?: number,
) {
  if (
    kind === 'driveway-gate' &&
    ['door', 'garage_door', 'opening'].includes(String(entity?.attributes.device_class))
  ) {
    if (entity?.state === 'off') return 0
    if (entity?.state === 'on') return 1
  }
  if (openingBindingDomain(kind) === 'cover')
    return resolveHomeAssistantCoverOpenFraction(entity ? { ...entity, entityId: '' } : undefined)
  const deviceClass = entity?.attributes.device_class
  const window =
    kind === 'window' ||
    kind === 'french-window' ||
    kind === 'tilting-window' ||
    kind === 'tilting-casement'
  if (
    window
      ? !isWindowContact(entity)
      : deviceClass !== 'door' && !(kind === 'wicket-gate' && deviceClass === 'opening')
  )
    return null
  if (entity?.state === 'off') return 0
  if (entity?.state !== 'on') return null
  if (kind === 'sliding-door') return 1
  if (kind === 'tilting-window' || kind === 'tilting-casement') {
    return windowContactOpenAngle(FULL_TILT_OPEN_ANGLE, windowOpenAngle) / FULL_TILT_OPEN_ANGLE
  }
  const openAngle =
    kind === 'door' || kind === 'wicket-gate'
      ? (windowOpenAngle ?? DEFAULT_DOOR_CONTACT_OPEN_ANGLE)
      : (windowOpenAngle ?? FULL_CASEMENT_OPEN_ANGLE)
  return openAngle / FULL_CASEMENT_OPEN_ANGLE
}

export function contactClipTime(kind: ContactOpeningKind, fraction: number) {
  if (
    kind === 'sliding-door' ||
    openingBindingDomain(kind) === 'cover' ||
    kind === 'tilting-casement'
  )
    return fraction
  // PlayCanvas normalizes a linear blend of the end quaternions.
  const halfAngle = kind === 'tilting-window' ? Math.PI / 6 : Math.PI / 4
  const fromClosed = Math.sin(fraction * halfAngle)
  const fromOpen = Math.sin((1 - fraction) * halfAngle)
  return fromClosed / (fromClosed + fromOpen)
}

export class ContactOpeningMotion {
  private current: number | null = null

  constructor(readonly kind: ContactOpeningKind) {}

  get hasConfirmedState() {
    return this.current !== null
  }

  update(
    entity: Pick<HomeAssistantEntityState, 'state' | 'attributes'> | undefined,
    restPose: number,
    deltaSeconds: number,
    openAngle?: number,
    durationMs = 500,
  ) {
    const target = contactOpeningTarget(this.kind, entity, openAngle)
    if (target === null) return this.current ?? restPose
    this.current = stepCoverOffset(this.current ?? target, target, deltaSeconds, durationMs)
    return this.current
  }
}
