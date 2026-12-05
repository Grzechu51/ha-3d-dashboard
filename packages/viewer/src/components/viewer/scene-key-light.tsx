'use client'

import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import type { Scene } from 'three/webgpu'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

export type SceneKeyLightSource = Readonly<{
  direction: readonly [number, number, number]
  color: string
  intensity: number
  shadowCasterLayer?: number
  fill?: Readonly<{
    direction: readonly [number, number, number]
    color: string
    intensity: number
  }>
  ambientIntensity?: number
  hemisphereIntensity?: number
  environmentIntensity?: number
  background?: string
  backgroundSky?: string
}>

const sources = new WeakMap<Scene, StoreApi<{ source: SceneKeyLightSource | null }>>()

function storeFor(scene: Scene) {
  let store = sources.get(scene)
  if (!store) {
    store = createStore<{ source: SceneKeyLightSource | null }>(() => ({ source: null }))
    sources.set(scene, store)
  }
  return store
}

export function useSceneKeyLight() {
  const scene = useThree((state) => state.scene)
  const store = useMemo(() => storeFor(scene), [scene])
  return useStore(store, (state) => state.source)
}

/** Supplies the existing key light; it does not mount another light or renderer. */
export function SceneKeyLight({ source }: { source: SceneKeyLightSource }) {
  const scene = useThree((state) => state.scene)
  const store = useMemo(() => storeFor(scene), [scene])
  useLayoutEffect(() => {
    const previous = store.getState().source
    store.setState({ source })
    return () => {
      if (store.getState().source === source) store.setState({ source: previous })
    }
  }, [source, store])
  return null
}
