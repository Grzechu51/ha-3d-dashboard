'use client'

import { type AnyNodeId, useScene } from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'
import {
  Box,
  Bubbles,
  ChevronDown,
  Lightbulb,
  Link2,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Unlink,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  type AquariumState,
  aquariumBinding,
  aquariumSettings,
  isAquarium,
} from '../../lib/ha3d/aquarium'
import { resolveHomeAssistantClimateState } from '../../lib/ha3d/climate-state'
import { coverAssetKind } from '../../lib/ha3d/cover-assets'
import {
  coverSupportsService,
  type HomeAssistantCoverService,
  resolveHomeAssistantCoverServiceCall,
  resolveHomeAssistantCoverState,
} from '../../lib/ha3d/cover-state'
import {
  DOUBLE_WALL_SWITCH_ASSET_ID,
  isDeviceEntityCompatible,
  isTouchPanelNode,
  preferredDeviceEntityDomain,
  STANDARD_OUTLET_ASSET_ID,
} from '../../lib/ha3d/device-assets'
import {
  createEntityBinding,
  type DashboardInteractionAction,
  DEFAULT_COVER_MOTION,
  type EntityBinding,
  entityDomain,
  homeAssistantPowerToggleService,
  isMomentaryButtonDomain,
  isPowerToggleDomain,
  isSupportedHomeAssistantDomain,
  type SwitchChannel,
  switchChannelLabel,
} from '../../lib/ha3d/entity-binding'
import {
  entityFriendlyName,
  formatHomeAssistantEntityValue,
  numericEntityAttribute,
  stringListEntityAttribute,
  switchRockerStatuses,
} from '../../lib/ha3d/entity-display'
import { drivewayGateCommands, GATE_CONTROLS, isDrivewayGate } from '../../lib/ha3d/gate-asset'
import type { HomeAssistantEntityState } from '../../lib/ha3d/home-assistant-adapter'
import {
  contactOpeningKind,
  contactOpeningRestPose,
  contactWindowRestPose,
  DEFAULT_DOOR_CONTACT_OPEN_ANGLE,
  DEFAULT_WINDOW_CONTACT_OPEN_ANGLE,
  isNativeOpeningCover,
  isWindowContact,
  windowContactMaxAngle,
  windowContactOpenAngle,
} from '../../lib/ha3d/opening-contact'
import {
  isPoweredDeviceBinding,
  POWERED_DEVICES,
  poweredDeviceKindForNode,
  poweredDeviceStatus,
} from '../../lib/ha3d/powered-device'
import {
  getHa3dProjectConfigSnapshot,
  removeEntityBinding,
  subscribeHa3dProjectConfig,
  upsertEntityBinding,
} from '../../lib/ha3d/project-config'
import {
  getHomeAssistantRuntimeSnapshot,
  subscribeHomeAssistantRuntime,
} from '../../lib/ha3d/runtime'
import { isSprinkler } from '../../lib/ha3d/sprinkler-asset'
import { Ha3dEntityPicker } from './ha3d-entity-picker'
import { Ha3dFanSpeed } from './ha3d-fan-speed'
import { Ha3dSegments } from './ha3d-panel-controls'
import { Ha3dSprinklerSettings } from './ha3d-sprinkler-settings'

export default function Ha3dPanel() {
  const [rocker, setRocker] = useState<SwitchChannel>('left')
  const [bindingTarget, setBindingTarget] = useState({ nodeId: '', role: '' })
  const [refreshingEntities, setRefreshingEntities] = useState(false)
  const [refreshEntitiesError, setRefreshEntitiesError] = useState<string | null>(null)
  const selectedIds = useViewer((state) => state.selection.selectedIds)
  const selectedNodeId = selectedIds.length === 1 ? (selectedIds[0] as AnyNodeId) : null
  const selectedNode = useScene((state) =>
    selectedNodeId ? state.nodes[selectedNodeId] : undefined,
  )
  const runtime = useSyncExternalStore(
    subscribeHomeAssistantRuntime,
    getHomeAssistantRuntimeSnapshot,
    getHomeAssistantRuntimeSnapshot,
  )
  const project = useSyncExternalStore(
    subscribeHa3dProjectConfig,
    getHa3dProjectConfigSnapshot,
    getHa3dProjectConfigSnapshot,
  )

  const allEntities = useMemo(() => runtime.adapter?.listEntities() ?? [], [runtime])
  const assetId = selectedNode?.type === 'item' ? selectedNode.asset.id : undefined
  const selectedChannel = assetId === DOUBLE_WALL_SWITCH_ASSET_ID ? rocker : undefined
  const gate = isDrivewayGate(selectedNode)
  const aquarium = selectedNode?.type === 'item' && isAquarium(selectedNode)
  const aquariumLocal = aquariumSettings(selectedNode)
  const gateCommands = drivewayGateCommands(selectedNode)
  const setDeviceMetadata = (patch: Record<string, unknown>) => {
    if (!selectedNodeId) return
    const scene = useScene.getState()
    const node = scene.nodes[selectedNodeId]
    if (!node) return
    scene.updateNode(selectedNodeId, {
      metadata: { ...((node.metadata as object) ?? {}), ...patch },
    })
  }
  const bindableEntities = useMemo(
    () =>
      allEntities.filter((entity) => {
        const domain = entityDomain(entity.entityId)
        return (
          domain &&
          isSupportedHomeAssistantDomain(domain) &&
          isDeviceEntityCompatible(assetId, entity)
        )
      }),
    [allEntities, assetId],
  )

  const selectedBindings = selectedNodeId
    ? project.bindings.filter((binding) => binding.nodeId === selectedNodeId)
    : []
  const targets = gate
    ? [
        { id: 'drive', label: 'Gate drive' },
        { id: 'contact', label: 'Contact sensor' },
        ...GATE_CONTROLS,
      ].map((entry) => ({ id: 'key' in entry ? entry.key : entry.id, label: entry.label }))
    : aquarium
      ? [
          { id: 'light', label: 'Lighting' },
          { id: 'pump', label: 'Air pump' },
        ]
      : []
  const role =
    bindingTarget.nodeId === selectedNodeId && targets.some(({ id }) => id === bindingTarget.role)
      ? bindingTarget.role
      : targets[0]?.id
  const command = gate && GATE_CONTROLS.find(({ key }) => key === role)?.key
  const pump = role === 'pump'
  const tankRole = aquarium && (role === 'light' || role === 'pump') ? role : undefined
  const bindDomain =
    role === 'drive'
      ? 'cover'
      : role === 'contact'
        ? 'binary_sensor'
        : role === 'light'
          ? 'light'
          : pump
            ? 'switch'
            : command
              ? 'button'
              : undefined
  const roleEntities = command
    ? allEntities.filter(({ entityId }) => isMomentaryButtonDomain(entityDomain(entityId)))
    : bindableEntities.filter(({ entityId }) => {
        const domain = entityDomain(entityId)
        return (
          !bindDomain ||
          domain === bindDomain ||
          (tankRole && (domain === 'switch' || domain === 'input_boolean'))
        )
      })
  const tankBinding = tankRole ? aquariumBinding(selectedBindings, tankRole) : undefined
  const roleBindings = tankRole
    ? tankBinding
      ? [tankBinding]
      : []
    : bindDomain
      ? selectedBindings.filter(
          ({ domain }) =>
            !command && (domain === bindDomain || (pump && domain === 'input_boolean')),
        )
      : selectedBindings
  const rockerStatuses = selectedChannel
    ? switchRockerStatuses(
        selectedBindings,
        (entityId) => runtime.adapter?.getEntity(entityId)?.state,
      )
    : []
  const poweredKind = poweredDeviceKindForNode(selectedNode)
  const deviceStatus = poweredKind
    ? poweredDeviceStatus(
        poweredKind,
        selectedBindings
          .filter((binding) => isPoweredDeviceBinding(poweredKind, binding))
          .map((binding) => runtime.adapter?.getEntity(binding.entityId)),
      )
    : undefined
  const supportsWindowMotion = contactWindowRestPose(selectedNode) !== undefined
  const supportsDoorMotion =
    selectedNode &&
    contactOpeningRestPose(selectedNode) !== undefined &&
    ['door', 'wicket-gate'].includes(contactOpeningKind(selectedNode))
  const supportsWindowMode =
    supportsWindowMotion &&
    selectedNode?.type === 'window' &&
    selectedNode.windowType === 'casement' &&
    selectedNode.casementStyle !== 'french'

  const bindEntity = (entity: HomeAssistantEntityState, current: EntityBinding | undefined) => {
    if (!selectedNodeId) return
    if (command) {
      setDeviceMetadata({ ha3dGateCommands: { ...gateCommands, [command]: entity.entityId } })
      return
    }
    const domain = entityDomain(entity.entityId)
    const previous = current?.domain === domain ? current : undefined
    upsertEntityBinding(
      createEntityBinding({
        ...previous,
        nodeId: selectedNodeId,
        entityId: entity.entityId,
        channel: selectedChannel,
        aquariumRole: tankRole,
        doorOpenAngle:
          supportsDoorMotion && domain === 'binary_sensor' ? previous?.doorOpenAngle : undefined,
        windowOpenMode:
          supportsWindowMode && domain === 'binary_sensor' ? previous?.windowOpenMode : undefined,
        windowOpenAngle:
          supportsWindowMotion && domain === 'binary_sensor' && isWindowContact(entity)
            ? (previous?.windowOpenAngle ?? DEFAULT_WINDOW_CONTACT_OPEN_ANGLE)
            : undefined,
      }),
      tankRole ? tankBinding : undefined,
    )
  }

  const refreshEntities = useCallback(async () => {
    const adapter = runtime.adapter
    const refresh = adapter?.refreshEntities
    if (!refresh || refreshingEntities) return

    setRefreshingEntities(true)
    setRefreshEntitiesError(null)
    try {
      await refresh.call(adapter)
    } catch (error) {
      setRefreshEntitiesError(error instanceof Error ? error.message : 'Entity refresh failed')
    } finally {
      setRefreshingEntities(false)
    }
  }, [refreshingEntities, runtime.adapter])

  useEffect(() => {
    const adapter = runtime.adapter
    if (!adapter?.refreshEntities) return

    setRefreshingEntities(true)
    setRefreshEntitiesError(null)
    void adapter
      .refreshEntities()
      .catch((error) => {
        setRefreshEntitiesError(error instanceof Error ? error.message : 'Entity refresh failed')
      })
      .finally(() => setRefreshingEntities(false))
  }, [runtime.adapter])

  const togglePowerEntity = async (binding: EntityBinding) => {
    const { domain, enabled, entityId } = binding
    if (!enabled || !isPowerToggleDomain(domain)) return
    const adapter = runtime.adapter
    const service = homeAssistantPowerToggleService(adapter?.getEntity(entityId)?.state)
    if (adapter && service) await adapter.callService({ domain, service, target: { entityId } })
  }

  const callCoverService = async (
    binding: EntityBinding,
    service: HomeAssistantCoverService,
    position?: number,
  ) => {
    const adapter = runtime.adapter
    if (!binding.enabled) return
    const call = resolveHomeAssistantCoverServiceCall(
      adapter?.getEntity(binding.entityId),
      service,
      position,
    )
    if (call) await adapter?.callService(call)
  }

  const callClimateService = async (
    binding: EntityBinding,
    service: 'set_temperature' | 'set_hvac_mode',
    data: { temperature: number } | { hvac_mode: string },
  ) => {
    const adapter = runtime.adapter
    const { entityId, enabled } = binding
    if (
      !enabled ||
      !adapter ||
      !resolveHomeAssistantClimateState(adapter.getEntity(entityId)).available
    )
      return
    await adapter.callService({
      domain: 'climate',
      service,
      data,
      target: { entityId },
    })
  }

  const updateCoverMotion = (
    binding: EntityBinding,
    patch: Partial<NonNullable<EntityBinding['coverMotion']>>,
  ) => {
    upsertEntityBinding({
      ...binding,
      coverMotion: {
        ...(binding.coverMotion ?? DEFAULT_COVER_MOTION),
        ...patch,
      },
    })
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-4"
      key={selectedNodeId}
    >
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-sm">Home Assistant</span>
          <button
            className="ha3d-setting-action shrink-0"
            disabled={!runtime.adapter?.refreshEntities || refreshingEntities}
            onClick={() => void refreshEntities()}
            type="button"
          >
            <RefreshCw
              aria-hidden
              className={refreshingEntities ? 'size-4 animate-spin' : 'size-4'}
            />
            {refreshingEntities ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        {!runtime.connected ? (
          <p className="text-muted-foreground text-xs">Bridge not connected</p>
        ) : null}
        {refreshEntitiesError ? (
          <p className="mt-1 text-destructive text-xs" role="alert">
            {refreshEntitiesError}
          </p>
        ) : null}
      </div>

      <div className="ha3d-selection-banner shrink-0">
        <Box aria-hidden className="size-4 shrink-0" />
        {selectedNode ? (
          <div className="min-w-0">
            <div className="text-muted-foreground text-[13px]">Selected object</div>
            <div className="break-words font-semibold text-base" title={selectedNode.id}>
              {selectedNode.name ?? selectedNode.type}
            </div>
            {rockerStatuses.length > 0 && (
              <dl className="mt-2 space-y-1 text-xs">
                {rockerStatuses.map(({ channel, label, value }) => (
                  <div className="flex justify-between gap-2" key={channel}>
                    <dt>{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            Select exactly one object in the 2D or 3D scene to bind it.
          </p>
        )}
      </div>

      {selectedNodeId && isSprinkler(selectedNode) ? (
        <Ha3dSprinklerSettings nodeId={selectedNodeId} />
      ) : null}

      {poweredKind && deviceStatus ? (
        <div className="flex items-center justify-between rounded-lg border border-border bg-card p-3 text-sm">
          <span className="font-medium">{POWERED_DEVICES[poweredKind].statusTitle}</span>
          <span
            role="status"
            className="flex items-center gap-2"
            aria-label={`${POWERED_DEVICES[poweredKind].statusTitle}: ${deviceStatus.label}`}
          >
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: deviceStatus.color }}
            />
            {deviceStatus.label}
          </span>
        </div>
      ) : null}

      {selectedBindings.length > 0 || GATE_CONTROLS.some(({ key }) => gateCommands[key]) ? (
        <section aria-label="Linked entities">
          <h3 className="flex items-center gap-2 font-semibold text-sm">
            <Link2 aria-hidden className="size-4 text-primary" />
            Linked entities
          </h3>
          <div className="mt-2 space-y-2">
            {selectedBindings.map((binding) => {
              const entity = runtime.adapter?.getEntity(binding.entityId)
              const friendlyName = entity ? entityFriendlyName(entity) : binding.entityId
              const light = aquarium && aquariumBinding(selectedBindings, 'light') === binding
              const pump = aquarium && aquariumBinding(selectedBindings, 'pump') === binding
              const Icon = light || binding.domain === 'light' ? Lightbulb : pump ? Bubbles : Radio
              const label = binding.channel
                ? switchChannelLabel(binding.channel)
                : light
                  ? 'Lighting'
                  : pump
                    ? 'Air pump'
                    : gate
                      ? targets.find(
                          ({ id }) => id === (binding.domain === 'cover' ? 'drive' : 'contact'),
                        )?.label
                      : undefined
              const status = !binding.enabled
                ? 'Disabled binding'
                : entity
                  ? formatHomeAssistantEntityValue(entity)
                  : 'Unavailable'
              const active = binding.enabled && entity?.state === 'on'
              const powerService = homeAssistantPowerToggleService(entity?.state)
              const motion = binding.coverMotion ?? DEFAULT_COVER_MOTION
              const cover = resolveHomeAssistantCoverState(entity)
              const nativeCover =
                isNativeOpeningCover(selectedNode) ||
                coverAssetKind(selectedNode?.type === 'item' ? selectedNode.asset.id : undefined)
              const climateTarget = numericEntityAttribute(entity, 'temperature')
              const climateModes = stringListEntityAttribute(entity, 'hvac_modes')
              const maxWindowAngle = windowContactMaxAngle(
                selectedNode?.type === 'window' ? selectedNode.windowType : undefined,
                supportsWindowMode ? binding.windowOpenMode : undefined,
              )
              const windowOpenAngle = windowContactOpenAngle(
                maxWindowAngle,
                binding.windowOpenAngle,
              )

              return (
                <div
                  className="rounded-xl border border-border bg-card p-3"
                  key={`${binding.nodeId}:${binding.channel ?? binding.aquariumRole ?? binding.domain}`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <Icon aria-hidden className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      {label && <div className="font-semibold text-primary text-xs">{label}</div>}
                      <div className="break-words font-semibold text-sm">{friendlyName}</div>
                      {friendlyName !== binding.entityId && (
                        <div
                          className="truncate text-muted-foreground text-xs"
                          title={binding.entityId}
                        >
                          {binding.entityId}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-1 font-medium text-xs ${active ? 'bg-primary/10 text-primary' : 'bg-muted text-foreground'}`}
                      role="status"
                    >
                      <span
                        aria-hidden
                        className={`size-1.5 shrink-0 rounded-full bg-current ${active ? '' : 'opacity-50'}`}
                      />
                      {status}
                    </span>
                    <div className="flex gap-1">
                      {binding.enabled && powerService && isPowerToggleDomain(binding.domain) ? (
                        <button
                          className="min-h-8 rounded-lg border border-border bg-background px-2.5 py-1 font-medium text-xs hover:bg-accent"
                          onClick={() => void togglePowerEntity(binding)}
                          type="button"
                        >
                          {powerService === 'turn_off' ? 'Turn off' : 'Turn on'}
                        </button>
                      ) : null}
                      <button
                        aria-label={`Unlink ${label ?? friendlyName}`}
                        className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title="Unlink entity"
                        onClick={() =>
                          removeEntityBinding(
                            binding.nodeId,
                            binding.domain,
                            binding.channel,
                            binding.aquariumRole,
                          )
                        }
                        type="button"
                      >
                        <Unlink aria-hidden className="size-4" />
                      </button>
                    </div>
                  </div>

                  <details className="ha3d-options mt-3">
                    <summary className="font-medium text-xs">
                      <SlidersHorizontal aria-hidden className="size-3.5 text-muted-foreground" />
                      Controls and behavior
                      <ChevronDown aria-hidden className="ha3d-disclosure-chevron size-4" />
                    </summary>
                    <div className="px-2.5 pb-2.5">
                      {supportsWindowMotion &&
                      binding.domain === 'binary_sensor' &&
                      (isWindowContact(entity) || binding.windowOpenAngle !== undefined) ? (
                        <div className="mt-3 space-y-3 border-border/70 border-t pt-3 text-muted-foreground text-xs">
                          {supportsWindowMode ? (
                            <label className="block">
                              Show open contact as
                              <select
                                className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
                                value={binding.windowOpenMode ?? 'turn'}
                                onChange={(event) =>
                                  upsertEntityBinding({
                                    ...binding,
                                    windowOpenMode: event.target.value as 'turn' | 'tilt',
                                  })
                                }
                              >
                                <option value="turn">Turn</option>
                                <option value="tilt">Tilt</option>
                              </select>
                              <span className="mt-1 block">
                                Choose the pose to show. A single contact cannot distinguish tilt
                                from turn.
                              </span>
                            </label>
                          ) : null}
                          <label className="block">
                            Model opening angle · {windowOpenAngle}°
                            <input
                              aria-label="Model opening angle"
                              aria-valuetext={`${windowOpenAngle}°`}
                              className="mt-1 block w-full"
                              max={maxWindowAngle}
                              min={0}
                              onChange={(event) =>
                                upsertEntityBinding({
                                  ...binding,
                                  windowOpenAngle: event.target.valueAsNumber,
                                })
                              }
                              type="range"
                              value={windowOpenAngle}
                            />
                            <span className="mt-1 block">Used when the contact reports Open.</span>
                          </label>
                        </div>
                      ) : null}

                      {supportsDoorMotion && binding.domain === 'binary_sensor' ? (
                        <label className="mt-3 block border-border/70 border-t pt-3 text-muted-foreground text-xs">
                          Model opening angle ·{' '}
                          {binding.doorOpenAngle ?? DEFAULT_DOOR_CONTACT_OPEN_ANGLE}°
                          <input
                            aria-label="Model opening angle"
                            className="mt-1 block w-full"
                            type="range"
                            min={0}
                            max={90}
                            value={binding.doorOpenAngle ?? DEFAULT_DOOR_CONTACT_OPEN_ANGLE}
                            onChange={(event) =>
                              upsertEntityBinding({
                                ...binding,
                                doorOpenAngle: event.target.valueAsNumber,
                              })
                            }
                          />
                          <span className="mt-1 block">
                            Used when a door or opening contact reports Open.
                          </span>
                        </label>
                      ) : null}

                      {binding.domain === 'cover' && entity ? (
                        <div className="mt-3 space-y-3 border-border/70 border-t pt-3">
                          <div className="flex gap-2">
                            <button
                              className="flex-1 rounded border border-border px-2 py-1 text-xs hover:bg-accent"
                              disabled={
                                !binding.enabled || !coverSupportsService(cover, 'close_cover')
                              }
                              onClick={() => void callCoverService(binding, 'close_cover')}
                              type="button"
                            >
                              Close
                            </button>
                            <button
                              className="flex-1 rounded border border-border px-2 py-1 text-xs hover:bg-accent"
                              disabled={
                                !binding.enabled || !coverSupportsService(cover, 'stop_cover')
                              }
                              onClick={() => void callCoverService(binding, 'stop_cover')}
                              type="button"
                            >
                              Stop
                            </button>
                            <button
                              className="flex-1 rounded border border-border px-2 py-1 text-xs hover:bg-accent"
                              disabled={
                                !binding.enabled || !coverSupportsService(cover, 'open_cover')
                              }
                              onClick={() => void callCoverService(binding, 'open_cover')}
                              type="button"
                            >
                              Open
                            </button>
                          </div>

                          {cover.position !== null ? (
                            <label className="block text-muted-foreground text-xs">
                              Position · {Math.round(cover.position * 100)}%
                              <input
                                className="mt-1 block w-full"
                                disabled={
                                  !binding.enabled ||
                                  !coverSupportsService(cover, 'set_cover_position')
                                }
                                max="100"
                                min="0"
                                onChange={(event) =>
                                  void callCoverService(
                                    binding,
                                    'set_cover_position',
                                    event.target.valueAsNumber,
                                  )
                                }
                                type="range"
                                value={Math.round(cover.position * 100)}
                              />
                            </label>
                          ) : (
                            <p className="text-muted-foreground text-xs">
                              Position not reported · {cover.state}
                            </p>
                          )}

                          {cover.tilt !== null ? (
                            <label className="block text-muted-foreground text-xs">
                              Slat tilt · {Math.round(cover.tilt * 100)}%
                              <input
                                className="mt-1 block w-full"
                                disabled={
                                  !binding.enabled ||
                                  !coverSupportsService(cover, 'set_cover_tilt_position')
                                }
                                min="0"
                                max="100"
                                type="range"
                                value={Math.round(cover.tilt * 100)}
                                onChange={(event) =>
                                  void callCoverService(
                                    binding,
                                    'set_cover_tilt_position',
                                    event.target.valueAsNumber,
                                  )
                                }
                              />
                            </label>
                          ) : null}

                          <div className="grid grid-cols-3 gap-2">
                            {!nativeCover ? (
                              <label className="text-muted-foreground text-xs">
                                Axis
                                <select
                                  className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
                                  onChange={(event) =>
                                    updateCoverMotion(binding, {
                                      axis: event.target.value as 'x' | 'y' | 'z',
                                    })
                                  }
                                  value={motion.axis}
                                >
                                  <option value="x">X</option>
                                  <option value="y">Y</option>
                                  <option value="z">Z</option>
                                </select>
                              </label>
                            ) : null}

                            {!nativeCover ? (
                              <label className="text-muted-foreground text-xs">
                                Open offset
                                <input
                                  className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
                                  onChange={(event) => {
                                    const value = Number(event.target.value)
                                    if (Number.isFinite(value)) {
                                      updateCoverMotion(binding, { openOffsetMeters: value })
                                    }
                                  }}
                                  step="0.1"
                                  type="number"
                                  value={motion.openOffsetMeters}
                                />
                              </label>
                            ) : null}

                            <label className="text-muted-foreground text-xs">
                              Time ms
                              <input
                                className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
                                max="60000"
                                min="0"
                                onChange={(event) => {
                                  const value = Number(event.target.value)
                                  if (Number.isFinite(value)) {
                                    updateCoverMotion(binding, { durationMs: value })
                                  }
                                }}
                                step="100"
                                type="number"
                                value={motion.durationMs}
                              />
                            </label>
                          </div>
                        </div>
                      ) : null}

                      {binding.domain === 'fan' && binding.enabled && runtime.adapter ? (
                        <Ha3dFanSpeed
                          key={binding.entityId}
                          entity={entity}
                          getCurrentEntity={() => runtime.adapter?.getEntity(binding.entityId)}
                          sendServiceCall={async (call) => runtime.adapter?.callService(call)}
                        />
                      ) : null}

                      {binding.domain === 'climate' &&
                      entity &&
                      binding.enabled &&
                      resolveHomeAssistantClimateState(entity).available ? (
                        <div className="mt-3 grid grid-cols-2 gap-2 border-border/70 border-t pt-3">
                          <label className="text-muted-foreground text-xs">
                            Target temperature
                            <input
                              className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
                              onChange={(event) => {
                                if (!event.target.value.trim()) return
                                const value = Number(event.target.value)
                                if (Number.isFinite(value)) {
                                  void callClimateService(binding, 'set_temperature', {
                                    temperature: value,
                                  })
                                }
                              }}
                              disabled={climateTarget === null}
                              step="0.5"
                              type="number"
                              value={climateTarget ?? ''}
                            />
                          </label>

                          <label className="text-muted-foreground text-xs">
                            HVAC mode
                            <select
                              className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
                              onChange={(event) =>
                                void callClimateService(binding, 'set_hvac_mode', {
                                  hvac_mode: event.target.value,
                                })
                              }
                              disabled={climateModes.length === 0}
                              value={entity.state}
                            >
                              {climateModes.length > 0 ? (
                                climateModes.map((mode) => (
                                  <option key={mode} value={mode}>
                                    {mode}
                                  </option>
                                ))
                              ) : (
                                <option value={entity.state}>{entity.state}</option>
                              )}
                            </select>
                          </label>
                        </div>
                      ) : null}

                      {!binding.channel &&
                        !isTouchPanelNode(selectedNode) &&
                        !isMomentaryButtonDomain(binding.domain) && (
                          <div className="mt-3 border-border border-t pt-3">
                            <p className="font-medium text-sm">Dashboard actions</p>
                            <div className="mt-3 grid grid-cols-2 gap-2">
                              <label className="text-muted-foreground text-xs">
                                Tap action
                                <select
                                  className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
                                  onChange={(event) =>
                                    upsertEntityBinding({
                                      ...binding,
                                      tapAction: event.target.value as DashboardInteractionAction,
                                    })
                                  }
                                  value={binding.tapAction}
                                >
                                  <option value="default">
                                    Default (Home Assistant in Dashboard)
                                  </option>
                                  {binding.domain === 'light' ||
                                  binding.domain === 'switch' ||
                                  binding.domain === 'cover' ||
                                  binding.domain === 'input_boolean' ? (
                                    <option value="toggle">Toggle</option>
                                  ) : null}
                                  <option value="more-info">More info</option>
                                  <option value="none">None</option>
                                </select>
                              </label>
                              <label className="text-muted-foreground text-xs">
                                Hold action
                                <select
                                  className="mt-1 w-full rounded border border-border bg-background px-2 py-1 text-foreground"
                                  onChange={(event) =>
                                    upsertEntityBinding({
                                      ...binding,
                                      holdAction: event.target.value as DashboardInteractionAction,
                                    })
                                  }
                                  value={binding.holdAction}
                                >
                                  <option value="default">
                                    Default (Home Assistant in Dashboard)
                                  </option>
                                  {binding.domain === 'light' ||
                                  binding.domain === 'switch' ||
                                  binding.domain === 'cover' ||
                                  binding.domain === 'input_boolean' ? (
                                    <option value="toggle">Toggle</option>
                                  ) : null}
                                  <option value="more-info">More info</option>
                                  <option value="none">None</option>
                                </select>
                              </label>
                            </div>
                          </div>
                        )}
                    </div>
                  </details>
                </div>
              )
            })}
            {GATE_CONTROLS.map(({ key, label }) => {
              const entityId = gateCommands[key]
              if (!entityId) return null
              const entity = runtime.adapter?.getEntity(entityId)
              const friendlyName = entity ? entityFriendlyName(entity) : entityId
              return (
                <div
                  className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3"
                  key={key}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Zap aria-hidden className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-primary text-xs">{label}</div>
                    <div className="break-words font-semibold text-sm">{friendlyName}</div>
                    {friendlyName !== entityId && (
                      <div className="truncate text-muted-foreground text-xs" title={entityId}>
                        {entityId}
                      </div>
                    )}
                  </div>
                  <button
                    aria-label={`Unlink ${label}`}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() =>
                      setDeviceMetadata({
                        ha3dGateCommands: Object.fromEntries(
                          Object.entries(gateCommands).filter(([commandKey]) => commandKey !== key),
                        ),
                      })
                    }
                    title="Unlink entity"
                    type="button"
                  >
                    <Unlink aria-hidden className="size-4" />
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      ) : null}

      {assetId === STANDARD_OUTLET_ASSET_ID ? (
        <p className="rounded-lg border border-border bg-card p-3 text-muted-foreground text-xs">
          Standard outlets have no Home Assistant controls.
        </p>
      ) : selectedNodeId && runtime.connected ? (
        <Ha3dEntityPicker
          key={`${selectedNodeId}:${role ?? ''}`}
          bindings={roleBindings}
          channel={selectedChannel}
          entities={roleEntities}
          activeEntityId={command ? gateCommands[command] : tankBinding?.entityId}
          blockedEntityId={
            tankRole
              ? aquariumBinding(selectedBindings, tankRole === 'light' ? 'pump' : 'light')?.entityId
              : undefined
          }
          target={
            role ? (
              <div className="mb-2 grid gap-2">
                <div className="ha3d-control-field">
                  <span>Control to link</span>
                  <Ha3dSegments
                    label="Control to link"
                    onChange={(value) => setBindingTarget({ nodeId: selectedNodeId, role: value })}
                    options={targets}
                    value={role}
                  />
                </div>
              </div>
            ) : undefined
          }
          preferredDomain={
            command
              ? ''
              : (bindDomain ??
                (selectedNode?.type === 'item' &&
                selectedNode.asset.interactive?.effects.some((effect) => effect.kind === 'light')
                  ? 'light'
                  : coverAssetKind(assetId) || isNativeOpeningCover(selectedNode)
                    ? 'cover'
                    : selectedNode?.type === 'window'
                      ? 'binary_sensor'
                      : preferredDeviceEntityDomain(assetId)))
          }
          onBind={bindEntity}
          onChannelChange={setRocker}
        />
      ) : null}
      {aquarium ? (
        <section
          className="grid gap-2 rounded-lg border border-border p-3"
          aria-label="Aquarium settings"
        >
          <strong className="text-sm">Aquarium defaults</strong>
          {(
            [
              { key: 'light', title: 'Lighting', icon: Lightbulb },
              { key: 'pump', title: 'Air pump', icon: Bubbles },
            ] as const
          ).map(({ key, title, icon: Icon }) => {
            const linked = aquariumBinding(selectedBindings, key)?.enabled === true
            return (
              <button
                aria-checked={aquariumLocal[key]}
                aria-label={`${title} default`}
                className="ha3d-device-switch flex min-h-11 items-center gap-2 rounded-lg border border-border px-2 text-left enabled:hover:bg-accent"
                disabled={linked}
                key={key}
                onClick={() => {
                  const state: AquariumState = { ...aquariumLocal, [key]: !aquariumLocal[key] }
                  setDeviceMetadata({ ha3dAquarium: state })
                }}
                role="switch"
                type="button"
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 text-xs">
                  {title}
                  <span className="block text-muted-foreground">
                    {linked ? 'Controlled by Home Assistant' : 'Default without an entity'}
                  </span>
                </span>
                <span aria-hidden className="ha3d-device-switch-track" />
              </button>
            )
          })}
        </section>
      ) : null}
    </div>
  )
}
