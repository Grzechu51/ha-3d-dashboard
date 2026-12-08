import {
  Activity,
  ArrowLeftToLine,
  ArrowRightToLine,
  Bubbles,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Lightbulb,
  List,
  LoaderCircle,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import {
  type AquariumState,
  aquariumBinding,
  aquariumSettings,
  isAquarium,
} from '../../lib/ha3d/aquarium'
import { coverWindowId } from '../../lib/ha3d/cover-assets'
import {
  setDashboardPreference,
  useDashboardPreference,
} from '../../lib/ha3d/dashboard-preferences'
import {
  type EntityBinding,
  entityDomain,
  homeAssistantPowerToggleService,
  switchChannelLabel,
} from '../../lib/ha3d/entity-binding'
import { entityFriendlyName, formatHomeAssistantEntityValue } from '../../lib/ha3d/entity-display'
import { drivewayGateCommands, GATE_CONTROLS, isDrivewayGate } from '../../lib/ha3d/gate-asset'
import type { HomeAssistantHassLike, HomeAssistantHassState } from '../../lib/ha3d/hass-adapter'
import type { Ha3dStoredProject } from '../../lib/ha3d/project-api'
import {
  getHomeAssistantProject,
  type HomeAssistantProjectApiHost,
} from '../../lib/ha3d/project-api'
import { setSolarPreference, useSolarPreference } from '../../lib/ha3d/solar-preferences'
import { sprinklerSettings } from '../../lib/ha3d/sprinkler-asset'
import { type PreviewQuality, QUALITY_PROFILES } from '../../lib/ha3d/v2/artifact'
import { authoredColorObjects, authoredTextureObjects } from '../../lib/ha3d/v2/authored-colors'
import {
  activatePreviewBinding,
  type PreviewGesture,
  previewBindings,
} from '../../lib/ha3d/v2/interaction'
import { createPreviewRuntime, type PreviewRuntime } from '../../lib/ha3d/v2/runtime'
import { loadLatestProjectScene, type PrepareScene } from '../../lib/ha3d/v2/scene-loader'
import { type PreviewSolarContext, previewSolar } from '../../lib/ha3d/v2/solar'
import { HA3D_SPATIAL_THEME_STYLE } from './ha3d-dashboard-theme'
import {
  type DashboardView,
  type DashboardViewProps,
  HA3D_SETTING_CHECK,
  HA3D_SETTING_ROW,
  Ha3dDashboardViewSettings,
} from './ha3d-dashboard-toolbar'
import { Ha3dDeviceList } from './ha3d-device-list'
import { Ha3dLovelaceCard } from './ha3d-lovelace-card'
import { Ha3dSpatialCamera, Ha3dSpatialHeader } from './ha3d-spatial-header'
import { HA3D_NAV_BUTTON, HA3D_PRIMARY_BUTTON } from './ha3d-view-menu'

export type PreviewMountProps = {
  projectId: string
  host: HomeAssistantProjectApiHost
  fetchWithAuth: (path: string, init: RequestInit) => Promise<Response>
  prepareScene?: PrepareScene
  states: Readonly<Record<string, HomeAssistantHassState>>
  callService: HomeAssistantHassLike['callService']
  onShowMoreInfo: (entityId: string) => void
  onProjects: () => void
  onEdit?: (tab?: 'build' | 'items') => void
  getHass?: () => HomeAssistantHassLike
  getSolarContext?: () => PreviewSolarContext | undefined
  getQuality?: () => PreviewQuality
  setQualityPreference?: (quality: PreviewQuality) => void
  buildVersion?: string | null
}
declare global {
  interface Window {
    ha3dV2Preview?: PreviewRuntime
  }
}

const button = HA3D_NAV_BUTTON

function Preview({
  props,
  getStates,
  subscribeStates,
}: {
  props: PreviewMountProps
  getStates: () => PreviewMountProps['states']
  subscribeStates: (callback: () => void) => () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const labelLayer = useRef<HTMLDivElement>(null)
  const runtime = useRef<PreviewRuntime | null>(null)
  const [quality, setQuality] = useState<PreviewQuality>(() => props.getQuality?.() ?? 'Medium')
  const [orthographic, setOrthographic] = useState(false)
  const [ceilings, setCeilings] = useState(false)
  const [currentLevelId, setCurrentLevelId] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<ReturnType<PreviewRuntime['snapshot']> | null>(null)
  const [name, setName] = useState(props.projectId)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMessage, setLoadingMessage] = useState('Loading project…')
  const [sceneSource, setSceneSource] = useState<string | null>(null)
  const [sharingNotice, setSharingNotice] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [epoch, setEpoch] = useState(0)
  const [project, setProject] = useState<Ha3dStoredProject | null>(null)
  const [dock, setDock] = useState<'devices' | 'view' | null>(null)
  const [cameraAngle, setCameraAngle] = useState<Exclude<DashboardView, 'fit'>>('iso')
  const toolbar = useRef<HTMLElement>(null)
  const closeDock = () => {
    const control = toolbar.current?.querySelector<HTMLButtonElement>(
      'button[aria-expanded="true"]',
    )
    setDock(null)
    control?.focus()
  }
  const { labels, highlights } = useDashboardPreference()
  const solarPreference = useSolarPreference()
  const [solar, setSolar] = useState<ReturnType<typeof previewSolar> | null>(null)
  const nodes = (project?.scene?.nodes ?? {}) as Record<
    string,
    {
      type: string
      name?: string
      level?: number
      northRotation?: number
      asset?: { id?: string; name?: string }
      metadata?: unknown
      scale?: number[]
    }
  >
  const northRotation = Object.values(nodes).find((n) => n.type === 'site')?.northRotation ?? 0
  const levels = Object.entries(nodes)
    .filter(([, n]) => n.type === 'level')
    .sort(([, a], [, b]) => (b.level ?? 0) - (a.level ?? 0))
    .map(([id, n]) => ({ id, name: n.name || `Level ${n.level ?? 0}` }))
  const menuConfig = project?.haConfig.dashboardMenu
  const hass = props.getHass?.()
  const changeQuality = (next: PreviewQuality) => {
    props.setQualityPreference?.(next)
    setQuality(next)
  }
  const exportProject = async () => {
    try {
      const raw = await props.host.callWS<Record<string, unknown>>({
        type: 'ha_3d_dashboard/project/get',
        project_id: props.projectId,
      })
      if (raw.id !== props.projectId || raw.schema_version !== 1)
        throw Error('Invalid project export')
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(raw, null, 2)], { type: 'application/json' }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = `ha3d-project-rev${raw.revision}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setActionError(String(cause))
    }
  }
  const [bindings, setBindings] = useState(new Map<string, EntityBinding[]>())
  const [selected, setSelected] = useState<string | null>(null)
  const closeSelection = () => {
    setSelected(null)
    runtime.current?.selection(null)
  }
  const dismissSelection = () => {
    closeSelection()
    toolbar.current?.querySelector<HTMLButtonElement>('[data-ha3d-devices-trigger]')?.focus()
  }
  const toggleDock = (panel: 'devices' | 'view') => {
    closeSelection()
    setDock((open) => (open === panel ? null : panel))
  }
  const [actionError, setActionError] = useState<string | null>(null)
  const [localAquariums, setLocalAquariums] = useState<Record<string, AquariumState>>({})
  const pendingRef = useRef(new Set<string>())
  const states = useSyncExternalStore(subscribeStates, getStates, getStates)
  const perform = async (binding: EntityBinding, gesture: PreviewGesture) => {
    if (pendingRef.current.has(binding.entityId)) return
    pendingRef.current.add(binding.entityId)
    setActionError(null)
    try {
      await activatePreviewBinding(binding, gesture, {
        states: getStates(),
        callService: props.callService,
        onShowMoreInfo: props.onShowMoreInfo,
      })
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      pendingRef.current.delete(binding.entityId)
    }
  }
  const activate = useRef(perform)
  activate.current = perform
  const loadMs = useRef(0)
  const runtimeKey = `${props.projectId}:${epoch}`
  const currentSettings = useEffectEvent(() => ({
    quality,
    orthographic,
    ceilings,
    currentLevelId,
    labels,
    highlights,
    solar,
    solarPreference,
    solarContext: props.getSolarContext?.(),
    northRotation,
  }))

  useEffect(() => {
    const controller = new AbortController()
    let active: PreviewRuntime | undefined,
      unsubscribe: (() => void) | undefined,
      statesUnsubscribe: (() => void) | undefined
    setLoading(true)
    setLoadingMessage('Loading project…')
    setSceneSource(null)
    setSharingNotice(null)
    setError(null)
    setSnapshot(null)
    setSelected(null)
    setLocalAquariums({})
    setActionError(null)
    const start = performance.now()
    void (async () => {
      const {
        manifest,
        glb,
        source,
        project: current,
        sharingNotice,
      } = await loadLatestProjectScene(
        () => getHomeAssistantProject(props.host, props.projectId),
        props.fetchWithAuth,
        controller.signal,
        setLoadingMessage,
        props.prepareScene,
      )
      controller.signal.throwIfAborted()
      setProject(current)
      setName(current.name)
      setSceneSource(source)
      setSharingNotice(sharingNotice ?? null)
      setLoadingMessage('Opening the scene…')
      const nodes = current.scene?.nodes as
        | Record<
            string,
            {
              type: string
              name?: string
              asset?: { id?: string; name?: string }
              scale?: number[]
              metadata?: unknown
            }
          >
        | undefined
      const coverWindowFor = (id: string) => coverWindowId(nodes?.[id])
      const objectBindings = previewBindings(manifest, current.haConfig.bindings, coverWindowFor)
      const hasControls = (id: string) => {
        const node = nodes?.[id]
        return (
          isAquarium(node) ||
          (isDrivewayGate(node) && Object.keys(drivewayGateCommands(node)).length > 0)
        )
      }
      setBindings(objectBindings)
      if (!canvas.current || canvas.current.dataset.runtimeKey !== runtimeKey) return
      const initial = currentSettings()
      active = await createPreviewRuntime(
        canvas.current,
        glb,
        manifest,
        initial.quality,
        controller.signal,
        labelLayer.current ?? undefined,
        {
          bindings: current.haConfig.bindings,
          authoredColors: authoredColorObjects(current.scene?.nodes),
          authoredTextures: authoredTextureObjects(current.scene?.nodes),
          objectLabelFor: (id) => nodes?.[id]?.name?.trim() || nodes?.[id]?.asset?.name,
          sprinklerSettingsFor: (id) => sprinklerSettings(nodes?.[id]),
          coverWindowFor,
          selectableFor: hasControls,
          aquariumFor: (id) => {
            const node = nodes?.[id]
            return isAquarium(node)
              ? { state: aquariumSettings(node), scale: node?.scale ?? [1, 1, 1] }
              : undefined
          },
          onSelect: (objectId, gesture) => {
            setDock(null)
            setActionError(null)
            const group = objectBindings.get(objectId)
            if (hasControls(objectId) || (gesture === 'hold' && (group?.length ?? 0) > 1)) {
              setSelected(objectId)
              return
            }
            if (group?.length) {
              setSelected(null)
              active?.selection(null)
              const binding =
                group.find(({ domain }) => domain === 'cover') ??
                group.find(({ domain }) => domain === 'light') ??
                group[0]!
              const action = gesture === 'tap' ? binding.tapAction : binding.holdAction
              void activate.current(
                action === 'default'
                  ? {
                      ...binding,
                      [gesture === 'tap' ? 'tapAction' : 'holdAction']: 'more-info',
                    }
                  : binding,
                gesture,
              )
              return
            }
            setSelected(group?.length ? objectId : null)
          },
          onError: (cause) => setActionError(String(cause)),
        },
      )
      if (controller.signal.aborted) {
        active.dispose()
        return
      }
      runtime.current = active
      const latest = currentSettings()
      if (latest.quality !== initial.quality) active.quality(latest.quality)
      active.states(getStates())
      active.lights('REAL', 'HA')
      active.projection(latest.orthographic)
      active.ceilings(latest.ceilings)
      active.sun(
        latest.solar ??
          previewSolar(
            latest.solarContext,
            latest.solarPreference,
            Date.now(),
            latest.northRotation,
          ),
      )
      active.labels(latest.labels)
      active.highlights(latest.highlights)
      active.style('Soft')
      setCurrentLevelId(active.level(latest.currentLevelId))
      loadMs.current = performance.now() - start
      unsubscribe = active.subscribe(() => setSnapshot(active!.snapshot()))
      statesUnsubscribe = subscribeStates(() => active!.states(getStates()))
      setName(current.name)
      setWarnings(manifest.warnings)
      setSnapshot(active.snapshot())
      setLoading(false)
      if (new URLSearchParams(location.search).get('ha3d_v2') === '1') window.ha3dV2Preview = active
    })().catch((cause) => {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : String(cause))
        setLoading(false)
      }
    })
    return () => {
      controller.abort()
      unsubscribe?.()
      statesUnsubscribe?.()
      active?.dispose()
      runtime.current = null
      if (window.ha3dV2Preview === active) delete window.ha3dV2Preview
    }
  }, [
    props.projectId,
    props.host,
    props.fetchWithAuth,
    props.prepareScene,
    getStates,
    subscribeStates,
    runtimeKey,
  ])

  useEffect(() => {
    runtime.current?.quality(quality)
  }, [quality])
  useEffect(() => {
    runtime.current?.projection(orthographic)
  }, [orthographic])
  useEffect(() => {
    runtime.current?.ceilings(ceilings)
  }, [ceilings])
  useEffect(() => {
    if (runtime.current) runtime.current.level(currentLevelId)
    setSelected(null)
  }, [currentLevelId])
  useEffect(() => {
    runtime.current?.labels(labels)
  }, [labels])
  useEffect(() => {
    runtime.current?.highlights(highlights)
  }, [highlights])
  useEffect(() => {
    const tick = () => {
      const next = previewSolar(
        props.getSolarContext?.(),
        solarPreference,
        Date.now(),
        northRotation,
      )
      setSolar(next)
      runtime.current?.sun(next)
      if (props.getQuality) setQuality(props.getQuality())
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [solarPreference, props.getSolarContext, props.getQuality, northRotation])

  const selectedNode = selected ? nodes[selected] : undefined
  const selectedTitle = selectedNode?.name?.trim() || selectedNode?.asset?.name || 'Device'
  const gateCommands = isDrivewayGate(selectedNode) ? drivewayGateCommands(selectedNode) : {}
  const sendCommand = async (id: string, service: string) => {
    const domain = entityDomain(id)
    if (
      !domain ||
      !getStates()[id] ||
      getStates()[id]?.state === 'unavailable' ||
      pendingRef.current.has(id)
    )
      return
    pendingRef.current.add(id)
    setActionError(null)
    try {
      await props.callService(domain, service, undefined, { entity_id: id })
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      pendingRef.current.delete(id)
    }
  }
  const view: DashboardViewProps = {
    levels,
    currentLevelId,
    onLevelChange: setCurrentLevelId,
    onCameraPreset: (angle) => {
      if (angle !== 'fit') setCameraAngle(angle)
      runtime.current?.camera(angle)
    },
    activeCameraPreset: cameraAngle,
    cameraMode: orthographic ? 'orthographic' : 'perspective',
    onCameraModeChange: (mode) => setOrthographic(mode === 'orthographic'),
    highlightsEnabled: highlights,
    onHighlightsEnabledChange: (value) => setDashboardPreference({ highlights: value }),
    markersEnabled: labels,
    onMarkersEnabledChange: (value) => setDashboardPreference({ labels: value }),
    graphicsQuality: quality,
    onQualityChange: (value) => changeQuality(value as PreviewQuality),
    qualities: Object.keys(QUALITY_PROFILES).map((id) => ({ id, label: id, description: '' })),
    environmentMode: solarPreference.mode,
    onEnvironmentModeChange: (mode) => setSolarPreference({ mode }),
    displayOptions: (
      <label className={HA3D_SETTING_ROW}>
        Show roofs
        <input
          checked={ceilings}
          className={HA3D_SETTING_CHECK}
          onChange={(event) => setCeilings(event.currentTarget.checked)}
          type="checkbox"
        />
      </label>
    ),
    projectTools: (
      <>
        <details>
          <summary>
            <FolderOpen aria-hidden className="size-4" />
            Project tools
            <ChevronDown aria-hidden className="ha3d-disclosure-chevron size-4" />
          </summary>
          <div className="ha3d-disclosure-body">
            {sharingNotice ? (
              <p className="my-2 text-xs" role="status">
                {sharingNotice}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button
                className="ha3d-setting-action"
                onClick={() => void exportProject()}
                type="button"
              >
                Export project
              </button>
              <button
                className="ha3d-setting-action"
                onClick={() => setEpoch((n) => n + 1)}
                type="button"
              >
                Reload scene
              </button>
            </div>
          </div>
        </details>
        <details>
          <summary>
            <Activity aria-hidden className="size-4" />
            Diagnostics
            <ChevronDown aria-hidden className="ha3d-disclosure-chevron size-4" />
          </summary>
          <div className="ha3d-disclosure-body">
            <p className="text-xs">
              Revision {project?.revision ?? '…'} · {snapshot?.level.visibleObjects ?? 0} visible
              objects
            </p>
            <p className="text-xs">
              Time zone {solar?.location.timeZone ?? '…'} · clock {solar?.clockSource ?? '…'}
            </p>
            {solar?.fallback ? (
              <p className="text-xs">
                Using Warsaw defaults for missing Home Assistant location data.
              </p>
            ) : null}
            <p className="text-xs">
              {props.buildVersion} / PlayCanvas WebGL2 / {snapshot?.fps?.toFixed(1) ?? '-'} FPS /
              load {loadMs.current.toFixed(0)} ms / context {snapshot?.context ?? 'loading'}
            </p>
            <p className="text-xs">{warnings.length} compiler warnings</p>
            <p className="text-xs">Scene source: {sceneSource ?? 'preparing'}</p>
            {snapshot ? (
              <>
                <p className="text-xs">
                  Draw calls {snapshot.lastDrawCalls ?? '-'} · frame P95{' '}
                  {snapshot.p95FrameMs?.toFixed(1) ?? '-'} ms
                </p>
                <p className="text-xs">
                  Wall response {snapshot.lights.response.visibleWallMeshes} active /{' '}
                  {snapshot.lights.response.wallMeshes} prepared · cache{' '}
                  {snapshot.lights.response.generation}
                  {snapshot.lights.response.pending ? ' (preparing)' : ''}
                </p>
                <p className="text-xs">
                  Lamp state texture uploads {snapshot.lights.response.lampDataUploads}
                </p>
                {snapshot.lights.response.generation > 0 ? (
                  <p className="text-xs">
                    Surface cache {snapshot.lights.response.prepareMs.toFixed(1)} ms worker /{' '}
                    {snapshot.lights.response.mainThreadInstallMs.toFixed(1)} ms install
                  </p>
                ) : null}
                {snapshot.lights.response.cacheError ? (
                  <p className="text-xs" role="alert">
                    {snapshot.lights.response.cacheError}
                  </p>
                ) : null}
              </>
            ) : null}
            <ul className="text-xs">
              {warnings.map((warning, i) => (
                <li key={i}>{warning}</li>
              ))}
            </ul>
          </div>
        </details>
      </>
    ),
  }
  const dockTitle = dock === 'devices' ? 'Devices' : 'View settings'
  const floorName =
    levels.find(({ id }) => id === currentLevelId)?.name ??
    (levels.length === 1 ? levels[0]?.name : 'All floors')
  const showSelection = !loading && !error && !dock ? selected : null

  return (
    <main
      className="ha3d-spatial-workspace relative h-full min-h-0 w-full overflow-hidden"
      style={HA3D_SPATIAL_THEME_STYLE}
      data-ha3d-v2-preview="true"
      data-ha3d-dock={dock ?? undefined}
      data-ha3d-scene-source={sceneSource}
      data-ha3d-scene-revision={project?.revision}
      data-ha3d-level={currentLevelId ?? 'all'}
    >
      <Ha3dSpatialHeader
        name={project ? name : 'Scene'}
        floor={project ? floorName : undefined}
        onProjects={props.onProjects}
        ref={toolbar}
        actions={
          <>
            <button
              aria-expanded={dock === 'devices'}
              data-ha3d-devices-trigger
              className={HA3D_NAV_BUTTON}
              onClick={() => toggleDock('devices')}
              type="button"
            >
              <List aria-hidden className="size-4" />
              Devices
            </button>
            <button
              aria-expanded={dock === 'view'}
              className={HA3D_NAV_BUTTON}
              onClick={() => toggleDock('view')}
              type="button"
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              View settings
            </button>
          </>
        }
      />
      <div className="ha3d-spatial-stage">
        <canvas
          key={epoch}
          data-runtime-key={runtimeKey}
          aria-label="PlayCanvas house preview"
          className="block h-full w-full touch-none"
          ref={canvas}
        />
        <div
          key={epoch}
          ref={labelLayer}
          data-ha3d-marker-density="compact"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        />
        {actionError ? (
          <div
            className="absolute inset-x-5 top-24 z-20 rounded-lg border border-[var(--ha3d-dashboard-error-ring)] bg-[var(--ha3d-dashboard-chrome)] p-3 text-sm text-[var(--ha3d-dashboard-error)]"
            role="alert"
          >
            {actionError}{' '}
            <button className={button} type="button" onClick={() => setActionError(null)}>
              Dismiss
            </button>
          </div>
        ) : null}

        {loading ? (
          <div
            className="absolute inset-0 flex items-center justify-center gap-2 bg-[var(--ha3d-dashboard-chrome)]"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
            {loadingMessage}
          </div>
        ) : null}
        {error ? (
          <div className="absolute inset-0 flex items-center justify-center overflow-auto bg-[var(--ha3d-dashboard-chrome)] p-4">
            <section
              aria-label="Scene could not open"
              className="max-h-full w-full max-w-xl overflow-auto rounded-lg border border-[var(--ha3d-dashboard-border)] bg-[var(--ha3d-dashboard-surface)] p-5 text-sm"
            >
              <h1 className="font-semibold text-lg">Could not open this scene</h1>
              <p className="my-3 text-[var(--ha3d-dashboard-muted)]">
                Try reloading, or open the project in Edit.
              </p>
              <details>
                <summary>Details</summary>
                <p role="alert">{error}</p>
              </details>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className={button} onClick={props.onProjects} type="button">
                  Projects
                </button>
                {props.onEdit ? (
                  <button className={button} onClick={() => props.onEdit?.()} type="button">
                    Edit
                  </button>
                ) : null}
                <button className={button} onClick={() => void exportProject()} type="button">
                  Export current project
                </button>
                <button
                  className={`${button} ${HA3D_PRIMARY_BUTTON}`}
                  onClick={() => setEpoch((n) => n + 1)}
                  type="button"
                >
                  Reload scene
                </button>
              </div>
            </section>
          </div>
        ) : null}
      </div>
      {!error && (!loading || props.onEdit) ? (
        <Ha3dSpatialCamera
          angle={cameraAngle}
          cameraDisabled={loading}
          mode="dashboard"
          onCamera={view.onCameraPreset}
          onSwitchMode={props.onEdit}
        />
      ) : null}
      {showSelection ? (
        <section
          aria-label="Choose an entity"
          className="ha3d-spatial-panel ha3d-spatial-context overflow-y-auto overscroll-contain p-4"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.defaultPrevented) dismissSelection()
          }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="min-w-0 break-words font-semibold text-base">{selectedTitle}</h2>
            <button
              aria-label="Close entity list"
              className={button}
              onClick={dismissSelection}
              type="button"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          {isAquarium(selectedNode) ? (
            <div
              className="mb-3 grid grid-cols-2 gap-2"
              role="group"
              aria-label="Aquarium controls"
            >
              {(
                [
                  { key: 'light', label: 'Lighting', icon: Lightbulb },
                  { key: 'pump', label: 'Air pump', icon: Bubbles },
                ] as const
              ).map(({ key, label, icon: Icon }) => {
                const binding = aquariumBinding(bindings.get(showSelection) ?? [], key)
                const local = localAquariums[showSelection] ?? aquariumSettings(selectedNode)
                const state = binding ? states[binding.entityId]?.state : undefined
                const service = homeAssistantPowerToggleService(state)
                const enabled = binding ? state === 'on' : local[key]
                return (
                  <button
                    aria-label={label}
                    aria-pressed={enabled}
                    className="ha3d-device-control"
                    disabled={!!binding && !service}
                    key={key}
                    onClick={() => {
                      if (binding && service) void sendCommand(binding.entityId, service)
                      if (!binding) {
                        runtime.current?.aquarium(showSelection, key, !local[key])
                        setLocalAquariums((current) => ({
                          ...current,
                          [showSelection]: { ...local, [key]: !local[key] },
                        }))
                      }
                    }}
                    type="button"
                  >
                    <Icon aria-hidden className="size-5 shrink-0" />
                    <span>
                      {label}
                      <small>{binding && !service ? 'Unavailable' : enabled ? 'On' : 'Off'}</small>
                    </span>
                  </button>
                )
              })}
            </div>
          ) : null}
          {Object.keys(gateCommands).length ? (
            <div aria-label="Gate controls" className="mb-3 grid grid-cols-2 gap-2" role="group">
              {GATE_CONTROLS.map(({ key, label }) => {
                const id = gateCommands[key]
                const state = id ? states[id] : undefined
                const available = !!state && state.state !== 'unavailable'
                const Icon = { pulse: Zap, open: ArrowRightToLine, close: ArrowLeftToLine }[key]
                return id ? (
                  <button
                    aria-label={label}
                    className="ha3d-device-control"
                    disabled={!available}
                    key={key}
                    onClick={() => void sendCommand(id, 'press')}
                    type="button"
                  >
                    <Icon aria-hidden className="size-5 shrink-0" />
                    <span className="min-w-0">
                      {label}
                      <small className="truncate" title={id}>
                        {available ? entityFriendlyName({ ...state, entityId: id }) : 'Unavailable'}
                      </small>
                    </span>
                  </button>
                ) : null
              })}
            </div>
          ) : null}
          {bindings.get(showSelection)?.map((binding) => {
            const state = states[binding.entityId]
            const entity = state ? { ...state, entityId: binding.entityId } : undefined
            return (
              <button
                className={`${button} flex min-h-12 w-full justify-between gap-2 border-[var(--ha3d-dashboard-border)] border-t px-2 text-left`}
                disabled={!entity}
                key={binding.entityId}
                onClick={() => {
                  dismissSelection()
                  props.onShowMoreInfo(binding.entityId)
                }}
                type="button"
              >
                <span className="min-w-0">
                  <span className="block truncate">
                    {binding.channel ? `${switchChannelLabel(binding.channel)} · ` : ''}
                    {entity ? entityFriendlyName(entity) : binding.entityId}
                  </span>
                  <span className="block text-xs text-[var(--ha3d-dashboard-muted)]">
                    {entity ? formatHomeAssistantEntityValue(entity) : 'Unavailable'}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0" />
              </button>
            )
          })}
        </section>
      ) : null}
      {dock ? (
        <aside
          aria-label={dockTitle}
          className="ha3d-spatial-panel ha3d-spatial-context"
          data-dock={dock}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.defaultPrevented) closeDock()
          }}
        >
          <div className="ha3d-panel-heading">
            <span aria-hidden className="ha3d-panel-heading-icon">
              {dock === 'devices' ? (
                <List className="size-5" />
              ) : (
                <SlidersHorizontal className="size-5" />
              )}
            </span>
            <h2 className="font-semibold text-base">{dockTitle}</h2>
            <button
              aria-label={`Close ${dockTitle.toLowerCase()}`}
              className={`${HA3D_NAV_BUTTON} min-w-9 px-1`}
              onClick={closeDock}
              type="button"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <div className="ha3d-panel-scroll">
            {dock === 'view' ? (
              <Ha3dDashboardViewSettings {...view} />
            ) : (
              <div className="ha3d-device-cards">
                {!hass ? (
                  <p className="text-[var(--ha3d-dashboard-muted)] text-sm">
                    Home Assistant is disconnected.
                  </p>
                ) : menuConfig?.mode === 'lovelace' ? (
                  <Ha3dLovelaceCard config={menuConfig.lovelaceCard} hass={hass} />
                ) : (
                  <Ha3dDeviceList bindings={project?.haConfig.bindings ?? []} hass={hass} />
                )}
              </div>
            )}
          </div>
        </aside>
      ) : null}
    </main>
  )
}

export function mountPreview(element: HTMLElement, props: PreviewMountProps) {
  const root = createRoot(element)
  let states = props.states
  const listeners = new Set<() => void>()
  root.render(
    <Preview
      props={props}
      getStates={() => states}
      subscribeStates={(callback) => {
        listeners.add(callback)
        return () => {
          listeners.delete(callback)
        }
      }}
    />,
  )
  return {
    updateStates(next: PreviewMountProps['states']) {
      states = next
      listeners.forEach((f) => {
        f()
      })
    },
    dispose() {
      listeners.clear()
      queueMicrotask(() => root.unmount())
    },
  }
}
