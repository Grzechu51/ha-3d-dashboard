'use client'

import { useRef, useState } from 'react'
import {
  fanSpeedPercentage,
  resolveFanSpeedCall,
  resolveFanSpeedControl,
} from '../../lib/ha3d/fan-state'
import type {
  HomeAssistantEntityState,
  HomeAssistantServiceCall,
} from '../../lib/ha3d/home-assistant-adapter'

export function Ha3dFanSpeed({
  entity,
  getCurrentEntity,
  sendServiceCall,
}: {
  entity: HomeAssistantEntityState | undefined
  getCurrentEntity: () => HomeAssistantEntityState | undefined
  sendServiceCall: (call: HomeAssistantServiceCall) => Promise<unknown>
}) {
  const [draft, setDraft] = useState<{ level: number; from: number; levels: number } | null>(null)
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const control = resolveFanSpeedControl(entity)
  if (!control) return null

  const { percentage, levels } = control
  const level = draft?.from === percentage && draft.levels === levels ? draft.level : control.level
  const requested = level === control.level ? percentage : fanSpeedPercentage(level, levels)
  const apply = async () => {
    if (pendingRef.current || requested === percentage) return
    const call = resolveFanSpeedCall(getCurrentEntity(), requested)
    if (!call) return
    pendingRef.current = true
    setPending(true)
    setError(null)
    try {
      await sendServiceCall(call)
      setDraft(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not set fan speed')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  return (
    <div className="mt-3 space-y-2 border-border/70 border-t pt-3 text-xs">
      <label className="block">
        <span className="flex justify-between gap-2">
          <span>Fan speed</span>
          <span aria-hidden="true">{requested}%</span>
        </span>
        <input
          aria-label="Fan speed"
          aria-valuetext={`${requested}%`}
          className="mt-1 block w-full"
          disabled={pending}
          max={levels}
          min={0}
          onChange={(event) =>
            setDraft({ level: event.target.valueAsNumber, from: percentage, levels })
          }
          type="range"
          value={level}
        />
      </label>
      <button
        className="rounded border border-border px-2 py-1 text-xs hover:bg-accent disabled:opacity-50"
        disabled={pending || requested === percentage}
        onClick={() => void apply()}
        type="button"
      >
        {pending ? 'Sending…' : 'Set speed'}
      </button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  )
}
