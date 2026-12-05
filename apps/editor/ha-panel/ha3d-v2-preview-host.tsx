import { useEffect, useRef, useState } from 'react'
import type { PreviewMountProps } from '../components/ha3d/ha3d-v2-preview'
import { readGraphicsPreference, setGraphicsPreference } from '../lib/ha3d/graphics-preferences'
import type { Ha3dStoredProject } from '../lib/ha3d/project-api'
import { getHomeAssistantRuntimeSnapshot } from '../lib/ha3d/runtime'
import type { PreviewQuality } from '../lib/ha3d/v2/artifact'
import { shareProjectScene } from '../lib/ha3d/v2/scene-loader'
import type { NativeHomeAssistant } from './ha3d-native-app'
import { prepareProjectScene } from './scene-compiler-client'

export function Ha3dV2PreviewHost({
  hass,
  ...props
}: Omit<PreviewMountProps, 'fetchWithAuth' | 'states' | 'callService' | 'prepareScene'> & {
  hass: NativeHomeAssistant
}) {
  const element = useRef<HTMLDivElement>(null)
  const currentHass = useRef(hass)
  currentHass.current = hass
  const currentProps = useRef(props)
  currentProps.current = props
  const projectId = props.projectId
  const mounted = useRef<{
    updateStates: (states: NativeHomeAssistant['states']) => void
    dispose: () => void
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    setError(null)
    void import(new URL('./ha3d-v2-preview.js', import.meta.url).href)
      .then((module) => {
        if (cancelled || !element.current) return
        const fetchWithAuth = (path: string, init: RequestInit) => {
          const host = currentHass.current
          if (!host.fetchWithAuth)
            throw new Error('This HA host does not support authenticated artifact requests')
          return host.fetchWithAuth(path, init)
        }
        mounted.current = module.mountPreview(element.current, {
          ...currentProps.current,
          projectId,
          prepareScene: async (
            project: Ha3dStoredProject,
            signal: AbortSignal,
            progress: (message: string) => void,
          ) => {
            const scene = await prepareProjectScene(project, signal, progress)
            let sharingNotice =
              'The scene is ready on this device. An administrator can open it once to share it with other devices.'
            if (currentHass.current.user?.is_admin) {
              progress('Saving the prepared scene for other devices…')
              sharingNotice = (await shareProjectScene(project, scene, fetchWithAuth, signal)) ?? ''
            }
            return { ...scene, sharingNotice }
          },
          onProjects: () => currentProps.current.onProjects(),
          onShowMoreInfo: (entityId: string) => currentProps.current.onShowMoreInfo(entityId),
          onEdit: currentProps.current.onEdit
            ? (tab?: 'build' | 'items') => currentProps.current.onEdit?.(tab)
            : undefined,
          getHass: () => currentHass.current,
          getSolarContext: () =>
            getHomeAssistantRuntimeSnapshot().adapter?.getSolarContext?.() ?? {
              config: currentHass.current.config,
            },
          getQuality: () => {
            const quality = readGraphicsPreference()
            return (quality[0]!.toUpperCase() + quality.slice(1)) as PreviewQuality
          },
          setQualityPreference: (quality: PreviewQuality) =>
            setGraphicsPreference(
              quality.toLowerCase() as ReturnType<typeof readGraphicsPreference>,
            ),
          callService: (...args: Parameters<NativeHomeAssistant['callService']>) =>
            currentHass.current.callService(...args),
          states: currentHass.current.states,
          fetchWithAuth,
        })
      })
      .catch((cause) => {
        if (!cancelled) setError(String(cause))
      })
    return () => {
      cancelled = true
      mounted.current?.dispose()
      mounted.current = null
    }
  }, [projectId])
  useEffect(() => {
    mounted.current?.updateStates(hass.states)
  }, [hass.states])
  return (
    <div className="h-full w-full">
      {error ? (
        <div className="p-4" role="alert">
          <p>{error}</p>
          <button onClick={props.onProjects} type="button">
            Projects
          </button>
        </div>
      ) : null}
      <div className="h-full w-full" ref={element} />
    </div>
  )
}
