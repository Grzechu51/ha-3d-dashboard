'use client'

import { ChevronLeft, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { resolveHomeAssistantClimateState } from '../../lib/ha3d/climate-state'
import {
  coverSupportsService,
  type HomeAssistantCoverService,
  resolveHomeAssistantCoverServiceCall,
  resolveHomeAssistantCoverState,
} from '../../lib/ha3d/cover-state'
import {
  type EntityBinding,
  homeAssistantPowerToggleService,
  isPowerToggleDomain,
} from '../../lib/ha3d/entity-binding'
import {
  entityFriendlyName,
  formatHomeAssistantEntityDetail,
  formatHomeAssistantEntityValue,
  numericEntityAttribute,
  stringListEntityAttribute,
} from '../../lib/ha3d/entity-display'
import type {
  HomeAssistantEntityState,
  HomeAssistantServiceCall,
} from '../../lib/ha3d/home-assistant-adapter'
import { resolveHomeAssistantLightVisualState } from '../../lib/ha3d/light-state'
import { Ha3dFanSpeed } from './ha3d-fan-speed'
import {
  HA3D_NAV_ACTIVE,
  HA3D_NAV_BUTTON,
  HA3D_PRIMARY_BUTTON,
  HA3D_VIEW_SELECT,
} from './ha3d-view-menu'

const coverAxes = [
  {
    key: 'position',
    label: 'Position',
    setter: 'set_cover_position',
    actions: [
      ['close_cover', 'Close'],
      ['stop_cover', 'Stop'],
      ['open_cover', 'Open'],
    ],
  },
  {
    key: 'tilt',
    label: 'Tilt',
    setter: 'set_cover_tilt_position',
    actions: [
      ['close_cover_tilt', 'Close tilt'],
      ['stop_cover_tilt', 'Stop tilt'],
      ['open_cover_tilt', 'Open tilt'],
    ],
  },
] as const

function lightColorModes(
  entity: { attributes: Readonly<Record<string, unknown>> } | undefined,
): readonly string[] {
  const raw = entity?.attributes.supported_color_modes
  return Array.isArray(raw) ? raw.filter((mode): mode is string => typeof mode === 'string') : []
}

function lightSupportsBrightness(
  entity: { attributes: Readonly<Record<string, unknown>> } | undefined,
): boolean {
  return lightColorModes(entity).some((mode) => mode !== 'onoff')
}

function lightSupportsColor(
  entity: { attributes: Readonly<Record<string, unknown>> } | undefined,
): boolean {
  const modes = lightColorModes(entity)
  return ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'].some((mode) => modes.includes(mode))
}

function lightColorTemperature(
  entity: { attributes: Readonly<Record<string, unknown>> } | undefined,
): { value: number; min: number; max: number } | null {
  if (!entity || !lightColorModes(entity).includes('color_temp')) return null

  const readNumber = (key: string) => {
    const value = entity.attributes[key]
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }
  const min = readNumber('min_color_temp_kelvin') ?? 2000
  const max = readNumber('max_color_temp_kelvin') ?? 6500
  const value = readNumber('color_temp_kelvin') ?? Math.round((min + max) / 2)
  return {
    value: Math.max(Math.min(min, max), Math.min(Math.max(min, max), value)),
    min: Math.min(min, max),
    max: Math.max(min, max),
  }
}

function hexToRgb(value: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{6})$/i.exec(value)
  if (!match) return null
  const packed = Number.parseInt(match[1]!, 16)
  return [(packed >> 16) & 0xff, (packed >> 8) & 0xff, packed & 0xff]
}

export function Ha3dMoreInfoPopup({
  binding,
  entity,
  getCurrentEntity,
  sendServiceCall,
  onClose,
  onShowMoreInfo,
  onBack,
}: {
  binding: EntityBinding
  entity: HomeAssistantEntityState | undefined
  getCurrentEntity: () => HomeAssistantEntityState | undefined
  sendServiceCall: (call: HomeAssistantServiceCall) => Promise<unknown>
  onClose: () => void
  onShowMoreInfo?: () => void
  onBack?: () => void
}) {
  const panelRef = useRef<HTMLElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [textDraft, setTextDraft] = useState('')

  useEffect(() => {
    panelRef.current?.focus()
  }, [])

  useEffect(() => {
    setError(null)
    setTextDraft(entity?.state ?? '')
  }, [entity?.state])

  const run = async (call: HomeAssistantServiceCall) => {
    setError(null)
    try {
      await sendServiceCall(call)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Home Assistant service call failed')
    }
  }

  const callService = (
    domain: string,
    service: string,
    data?: Readonly<Record<string, unknown>>,
  ) => {
    const current = getCurrentEntity()
    if (
      !binding.enabled ||
      !current ||
      current.state === 'unavailable' ||
      current.state === 'unknown'
    )
      return
    if (domain === 'climate' && !resolveHomeAssistantClimateState(current).available) return
    return run({ domain, service, data, target: { entityId: binding.entityId } })
  }

  const callCoverService = (service: HomeAssistantCoverService, position?: number) => {
    const call = resolveHomeAssistantCoverServiceCall(getCurrentEntity(), service, position)
    if (binding.enabled && call) void run(call)
  }

  const detail = entity ? formatHomeAssistantEntityDetail(entity) : null
  const value = entity ? formatHomeAssistantEntityValue(entity) : 'Unavailable'
  const powerService = homeAssistantPowerToggleService(entity?.state)
  const editable =
    binding.enabled && !!entity && entity.state !== 'unavailable' && entity.state !== 'unknown'
  const brightness = numericEntityAttribute(entity, 'brightness')
  const brightnessPct =
    entity && binding.domain === 'light' && lightSupportsBrightness(entity)
      ? brightness == null
        ? 100
        : Math.max(0, Math.min(100, Math.round((brightness / 255) * 100)))
      : null
  const lightColor =
    entity && binding.domain === 'light' && lightSupportsColor(entity)
      ? resolveHomeAssistantLightVisualState(entity).color
      : null
  const colorTemperature =
    entity && binding.domain === 'light' ? lightColorTemperature(entity) : null
  const cover = resolveHomeAssistantCoverState(entity)
  const climateTarget = numericEntityAttribute(entity, 'temperature')
  const climateModes = stringListEntityAttribute(entity, 'hvac_modes')
  const numberValue = Number.parseFloat(entity?.state ?? '')
  const numberMin = numericEntityAttribute(entity, 'min') ?? 0
  const numberMax = numericEntityAttribute(entity, 'max') ?? 100
  const numberStep = numericEntityAttribute(entity, 'step') ?? 1
  const selectOptions = stringListEntityAttribute(entity, 'options')

  return (
    <section
      aria-label="Device controls"
      className="flex min-h-0 w-full flex-col focus:outline-none"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) onClose()
      }}
      ref={panelRef}
      tabIndex={-1}
    >
      <header className="flex shrink-0 items-center gap-3 border-[var(--ha3d-dashboard-border)] border-b px-4 py-2">
        {onBack ? (
          <button
            aria-label="Back to devices"
            className={HA3D_NAV_BUTTON}
            onClick={onBack}
            type="button"
          >
            <ChevronLeft aria-hidden className="size-4" />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-semibold text-base">
            {entity ? entityFriendlyName(entity) : 'Unavailable device'}
          </h2>
        </div>
        <button
          aria-label="Close more info"
          className={`${HA3D_NAV_BUTTON} min-w-9 px-1`}
          onClick={onClose}
          type="button"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 overflow-y-auto px-4 py-4">
        <div>
          <div className="break-words font-semibold text-xl first-letter:uppercase" role="status">
            {value}
          </div>
          {detail ? (
            <div className="mt-1 text-[var(--ha3d-dashboard-muted)] text-xs">{detail}</div>
          ) : null}
        </div>

        {error ? (
          <div className="mt-4 rounded-md bg-[var(--ha3d-dashboard-error-soft)] px-3 py-2 text-[var(--ha3d-dashboard-error)] text-sm">
            {error}
          </div>
        ) : null}

        {binding.enabled && powerService && isPowerToggleDomain(binding.domain) ? (
          <button
            className={`${HA3D_NAV_BUTTON} ${powerService === 'turn_on' ? HA3D_PRIMARY_BUTTON : HA3D_NAV_ACTIVE} mt-4 w-full`}
            onClick={() => {
              const service = homeAssistantPowerToggleService(getCurrentEntity()?.state)
              if (service) void callService(binding.domain, service)
            }}
            type="button"
          >
            {powerService === 'turn_off' ? 'Turn off' : 'Turn on'}
          </button>
        ) : null}

        {binding.domain === 'fan' && binding.enabled ? (
          <Ha3dFanSpeed
            entity={entity}
            getCurrentEntity={getCurrentEntity}
            sendServiceCall={sendServiceCall}
          />
        ) : null}

        {editable && binding.domain === 'light' ? (
          <div className="mt-5 space-y-5">
            {brightnessPct !== null ? (
              <label className="block">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-[var(--ha3d-dashboard-muted)]">Brightness</span>
                  <span>{brightnessPct}%</span>
                </div>
                <input
                  className="block w-full accent-[var(--ha3d-dashboard-primary)]"
                  max="100"
                  min="1"
                  onChange={(event) =>
                    void callService('light', 'turn_on', {
                      brightness_pct: Number(event.target.value),
                    })
                  }
                  type="range"
                  value={Math.max(1, brightnessPct)}
                />
              </label>
            ) : null}

            {lightColor ? (
              <label className="flex items-center justify-between border-[var(--ha3d-dashboard-border)] border-y py-2">
                <span className="text-[var(--ha3d-dashboard-muted)] text-sm">Color</span>
                <input
                  aria-label="Light color"
                  className="h-9 w-16 cursor-pointer rounded-md border border-[var(--ha3d-dashboard-border)] bg-transparent"
                  onChange={(event) => {
                    const rgb = hexToRgb(event.target.value)
                    if (rgb) void callService('light', 'turn_on', { rgb_color: rgb })
                  }}
                  type="color"
                  value={lightColor}
                />
              </label>
            ) : null}

            {colorTemperature ? (
              <label className="block">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-[var(--ha3d-dashboard-muted)]">Color temperature</span>
                  <span>{Math.round(colorTemperature.value)} K</span>
                </div>
                <input
                  className="block w-full accent-[var(--ha3d-dashboard-primary)]"
                  max={colorTemperature.max}
                  min={colorTemperature.min}
                  onChange={(event) =>
                    void callService('light', 'turn_on', {
                      color_temp_kelvin: Number(event.target.value),
                    })
                  }
                  step="50"
                  type="range"
                  value={colorTemperature.value}
                />
              </label>
            ) : null}
          </div>
        ) : null}

        {binding.enabled &&
          binding.domain === 'cover' &&
          coverAxes.map(({ key, label, setter, actions }) => {
            const availableActions = actions.filter(([service]) =>
              coverSupportsService(cover, service),
            )
            const fraction = cover[key]
            const position =
              fraction !== null && coverSupportsService(cover, setter)
                ? Math.round(fraction * 100)
                : null
            if (availableActions.length === 0 && position === null) return null
            return (
              <div className="mt-5 space-y-4" key={key}>
                {availableActions.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {availableActions.map(([service, name]) => (
                      <button
                        className={`${HA3D_NAV_BUTTON} ${HA3D_NAV_ACTIVE} flex-1`}
                        key={service}
                        onClick={() => callCoverService(service)}
                        type="button"
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                ) : null}
                {position !== null ? (
                  <label className="block">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="text-[var(--ha3d-dashboard-muted)]">{label}</span>
                      <span>{position}%</span>
                    </div>
                    <input
                      className="block w-full accent-[var(--ha3d-dashboard-primary)]"
                      max="100"
                      min="0"
                      onChange={(event) => callCoverService(setter, event.target.valueAsNumber)}
                      type="range"
                      value={position}
                    />
                  </label>
                ) : null}
              </div>
            )
          })}

        {editable &&
        entity &&
        binding.domain === 'climate' &&
        resolveHomeAssistantClimateState(entity).available &&
        (climateTarget !== null || climateModes.length > 0) ? (
          <div className="mt-5 grid grid-cols-2 gap-3">
            {climateTarget !== null ? (
              <label className="min-w-0 text-sm">
                Target temperature
                <input
                  className={`${HA3D_VIEW_SELECT} mt-1.5 w-full`}
                  onChange={(event) => {
                    if (!event.target.value.trim()) return
                    const temperature = Number(event.target.value)
                    if (Number.isFinite(temperature)) {
                      void callService('climate', 'set_temperature', { temperature })
                    }
                  }}
                  step="0.5"
                  type="number"
                  value={climateTarget}
                />
              </label>
            ) : null}
            {climateModes.length > 0 ? (
              <label className="min-w-0 text-sm">
                Mode
                <select
                  className={`${HA3D_VIEW_SELECT} mt-1.5 w-full`}
                  onChange={(event) =>
                    void callService('climate', 'set_hvac_mode', {
                      hvac_mode: event.target.value,
                    })
                  }
                  value={entity.state}
                >
                  {climateModes.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}

        {editable &&
        entity &&
        (binding.domain === 'input_number' || binding.domain === 'number') &&
        Number.isFinite(numberValue) ? (
          <label className="mt-5 block">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-[var(--ha3d-dashboard-muted)]">Value</span>
              <span>{entity.state}</span>
            </div>
            <input
              className="block w-full accent-[var(--ha3d-dashboard-primary)]"
              max={numberMax}
              min={numberMin}
              onChange={(event) =>
                void callService(binding.domain, 'set_value', {
                  value: Number(event.target.value),
                })
              }
              step={numberStep}
              type="range"
              value={numberValue}
            />
          </label>
        ) : null}

        {editable &&
        entity &&
        (binding.domain === 'input_select' || binding.domain === 'select') ? (
          <label className="mt-4 block text-sm">
            Option
            <select
              className={`${HA3D_VIEW_SELECT} mt-1.5 w-full`}
              onChange={(event) =>
                void callService(binding.domain, 'select_option', { option: event.target.value })
              }
              value={entity.state}
            >
              {selectOptions.length > 0 ? (
                selectOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))
              ) : (
                <option value={entity.state}>{entity.state}</option>
              )}
            </select>
          </label>
        ) : null}

        {editable && (binding.domain === 'input_text' || binding.domain === 'text') ? (
          <form
            className="mt-5 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              void callService(binding.domain, 'set_value', { value: textDraft })
            }}
          >
            <input
              className={`${HA3D_VIEW_SELECT} flex-1`}
              onChange={(event) => setTextDraft(event.target.value)}
              value={textDraft}
            />
            <button className={`${HA3D_NAV_BUTTON} ${HA3D_NAV_ACTIVE}`} type="submit">
              Set
            </button>
          </form>
        ) : null}

        {onShowMoreInfo ? (
          <button
            className={`${HA3D_NAV_BUTTON} mt-4 border border-[var(--ha3d-dashboard-border)]`}
            onClick={() => {
              onClose()
              onShowMoreInfo()
            }}
            type="button"
          >
            Open in Home Assistant
          </button>
        ) : null}
      </div>
    </section>
  )
}
