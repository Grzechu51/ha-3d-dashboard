'use client'

import { useScene } from '@pascal-app/core'
import { LOCAL_LIGHT_OCCLUDER_LAYER, SceneKeyLight, useViewer } from '@pascal-app/viewer'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, Vector3 } from 'three/webgpu'
import { getHomeAssistantRuntimeSnapshot } from '../../lib/ha3d/runtime'
import { type Ha3dEnvironmentMode, useSolarPreference } from '../../lib/ha3d/solar-preferences'
import {
  manualSolarInstant,
  solarDirection,
  solarIllumination,
  solarLocation,
  solarPosition,
} from '../../lib/ha3d/solar-time'
import { Ha3dIndoorReadability } from './ha3d-indoor-readability'

export type { Ha3dEnvironmentMode } from '../../lib/ha3d/solar-preferences'

export function Ha3dSunEnvironment({ mode }: { mode: Ha3dEnvironmentMode }) {
  const { manualTime } = useSolarPreference()
  const previousTheme = useRef<string | null>(null)
  const source = useMemo(
    () => ({
      direction: [0, 1, 0] as [number, number, number],
      color: '#fff3d2',
      intensity: 0,
      daylight: 0,
      fill: {
        direction: [0.4, 0.8, 0.3] as [number, number, number],
        color: '#aabfff',
        intensity: 0,
      },
      shadowCasterLayer: LOCAL_LIGHT_OCCLUDER_LAYER,
      ambientIntensity: 0,
      hemisphereIntensity: 0,
      environmentIntensity: 0,
      background: '#1f2433',
      backgroundSky: '#12161f',
    }),
    [],
  )
  const scratch = useMemo(
    () => ({
      direction: new Vector3(),
      targetDirection: new Vector3(),
      sun: new Color(),
      sky: new Color(),
      background: new Color(),
      zenith: new Color(),
      currentSun: new Color('#fff3d2'),
      currentSky: new Color('#aabfff'),
      currentBackground: new Color('#1f2433'),
      currentZenith: new Color('#12161f'),
      night: new Color('#1f2433'),
      day: new Color('#e2e7ee'),
      nightSky: new Color('#12161f'),
      daySky: new Color('#91b8dd'),
      warm: new Color('#ffb47a'),
      white: new Color('#fff3d2'),
      skyNight: new Color('#aabfff'),
      skyDay: new Color('#c9ddff'),
    }),
    [],
  )
  const initialized = useRef(false)
  const target = useRef({
    direction: [0, 1, 0] as [number, number, number],
    ...solarIllumination(-20),
  })
  const lastSample = useRef(-Infinity)
  const previousInput = useRef('')

  useEffect(() => {
    const viewer = useViewer.getState()
    previousTheme.current = viewer.sceneTheme
    viewer.setSceneTheme('studio')
    return () => {
      if (previousTheme.current) useViewer.getState().setSceneTheme(previousTheme.current)
    }
  }, [])

  useFrame((state, delta) => {
    const runtime = getHomeAssistantRuntimeSnapshot()
    const context = runtime.adapter?.getSolarContext?.()
    const input = `${mode}:${manualTime}:${runtime.revision}`
    if (input !== previousInput.current || state.clock.elapsedTime - lastSample.current >= 1) {
      previousInput.current = input
      lastSample.current = state.clock.elapsedTime
      const location = solarLocation(context?.config)
      const now = context?.clock
        ? context.clock.epochMs + Date.now() - context.clock.receivedAt
        : Date.now()
      const instant =
        mode === 'manual' ? manualSolarInstant(now, manualTime, location.timeZone) : now
      const position = solarPosition(instant, location.latitude, location.longitude)
      const site = Object.values(useScene.getState().nodes).find((node) => node.type === 'site')
      target.current = {
        direction: solarDirection(
          position.azimuth,
          position.elevation,
          site?.type === 'site' ? (site.northRotation ?? 0) : 0,
        ),
        ...solarIllumination(position.elevation),
      }
    }
    const t = initialized.current ? 1 - Math.exp(-Math.min(delta, 0.1) * 5) : 1
    const next = target.current
    scratch.direction.set(...source.direction)
    scratch.targetDirection.set(...next.direction)
    scratch.direction.lerp(scratch.targetDirection, t)
    if (scratch.direction.lengthSq() < 1e-8) scratch.direction.copy(scratch.targetDirection)
    scratch.direction.normalize().toArray(source.direction)
    source.intensity += (next.sunIntensity - source.intensity) * t
    source.fill.intensity += (next.skyIntensity - source.fill.intensity) * t
    if (Math.abs(source.fill.intensity - next.skyIntensity) < 0.0001)
      source.fill.intensity = next.skyIntensity
    if (Math.abs(source.intensity - next.sunIntensity) < 0.0001)
      source.intensity = next.sunIntensity
    source.daylight += (next.daylight - source.daylight) * t
    scratch.sun.copy(scratch.warm).lerp(scratch.white, next.warmth)
    scratch.sky.copy(scratch.skyNight).lerp(scratch.skyDay, next.daylight)
    source.color = `#${scratch.currentSun.lerp(scratch.sun, t).getHexString()}`
    source.fill.color = `#${scratch.currentSky.lerp(scratch.sky, t).getHexString()}`
    scratch.background.copy(scratch.night).lerp(scratch.day, next.daylight)
    scratch.zenith.copy(scratch.nightSky).lerp(scratch.daySky, next.daylight)
    source.background = `#${scratch.currentBackground.lerp(scratch.background, t).getHexString()}`
    source.backgroundSky = `#${scratch.currentZenith.lerp(scratch.zenith, t).getHexString()}`
    state.gl.toneMappingExposure = 0.9
    initialized.current = true
  }, -2)

  return (
    <>
      <SceneKeyLight source={source} />
      <Ha3dIndoorReadability daylight={source} />
    </>
  )
}
