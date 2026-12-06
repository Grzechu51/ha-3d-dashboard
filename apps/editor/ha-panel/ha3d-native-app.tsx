import {
  type AnyNode,
  type AnyNodeId,
  emitter,
  getLevelDisplayName,
  useScene,
  validateBuildJson,
} from '@pascal-app/core'
import {
  Editor,
  ItemsPanel,
  type SaveStatus,
  type SceneGraph,
  type SidebarTab,
  SitePanel,
  useEditor,
} from '@pascal-app/editor'
import { useViewer } from '@pascal-app/viewer'
import {
  ArrowUpFromLine,
  ChevronRight,
  Ellipsis,
  Hammer,
  Layers,
  Package,
  PanelsTopLeft,
  Plus,
  RefreshCw,
  Settings,
} from 'lucide-react'
import {
  Component,
  type ComponentType,
  type ErrorInfo,
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { BuildTab } from '../components/build-tab'
import { Ha3dCustomObjectTile } from '../components/ha3d/ha3d-custom-object-tile'
import {
  Ha3dCameraFraming,
  type Ha3dDashboardCameraRequest,
} from '../components/ha3d/ha3d-dashboard-camera'
import { Ha3dDashboardMenuPanel } from '../components/ha3d/ha3d-dashboard-menu-panel'
import {
  HA3D_EDITOR_THEME_STYLE,
  HA3D_SPATIAL_EDITOR_THEME_STYLE,
} from '../components/ha3d/ha3d-dashboard-theme'
import { Ha3dEditorBindingShortcut } from '../components/ha3d/ha3d-editor-binding-shortcut'
import { Ha3dEditorSettings } from '../components/ha3d/ha3d-editor-settings'
import {
  Ha3dEditorCameraToolbar,
  Ha3dEditorViewMenu,
} from '../components/ha3d/ha3d-editor-viewport-toolbar'
import { Ha3dSpatialHeader } from '../components/ha3d/ha3d-spatial-header'
import {
  HA3D_NAV_ACTIVE,
  HA3D_NAV_BUTTON,
  HA3D_PRIMARY_BUTTON,
} from '../components/ha3d/ha3d-view-menu'
import { withCurrentAquariumModels } from '../lib/ha3d/aquarium'
import { HA3D_CATALOG_ITEMS, HA3D_ITEM_TREE } from '../lib/ha3d/asset-library'
import type { HomeAssistantHassLike } from '../lib/ha3d/hass-adapter'
import { setHomeAssistantLovelaceHost } from '../lib/ha3d/lovelace-host'
import {
  createHomeAssistantProject,
  deleteHomeAssistantProject,
  type Ha3dProjectMetadata,
  type HomeAssistantProjectApiHost,
  homeAssistantProjectApiErrorCode,
  listHomeAssistantProjects,
  saveHomeAssistantProject,
} from '../lib/ha3d/project-api'
import { copyEntityBindings } from '../lib/ha3d/project-config'
import {
  clearLastProjectId,
  readLastProjectId,
  writeLastProjectId,
} from '../lib/ha3d/project-preferences'
import {
  createHomeAssistantProjectSession,
  type HomeAssistantProjectSession,
} from '../lib/ha3d/project-session'
import { dashboardStartupProject } from '../lib/ha3d/project-startup'
import { useHa3dEnvironmentMode } from '../lib/ha3d/solar-preferences'
import { playCanvasEditorBackend } from '../lib/ha3d/v2/editor-renderer'
import { syncWindowCoverSizes } from '../lib/ha3d/window-cover'
import { Ha3dV2PreviewHost } from './ha3d-v2-preview-host'

type NativeHomeAssistantUser = Readonly<{
  is_admin?: boolean
}>

export type NativeHomeAssistant = HomeAssistantHassLike &
  HomeAssistantProjectApiHost &
  Readonly<{
    user?: NativeHomeAssistantUser
    fetchWithAuth?: (path: string, init?: RequestInit) => Promise<Response>
  }>

type PanelMode = 'dashboard' | 'edit'

type Ha3dNativeAppProps = Readonly<{
  buildVersion?: string | null
  hass: NativeHomeAssistant | null
  narrow: boolean
  onShowMoreInfo: (entityId: string) => void
  onTeardownChange?: (teardown: (() => Promise<void>) | null) => void
}>

function HaEditorItemsPanel() {
  return (
    <ItemsPanel
      functionTree={HA3D_ITEM_TREE}
      items={HA3D_CATALOG_ITEMS}
      leadingTile={<Ha3dCustomObjectTile />}
      showSourceFilter={false}
      showTagFilters={false}
    />
  )
}

const HA_EDITOR_PRIMARY_TABS = ['site', 'build', 'items'] as const

function HaEditorBuildPanel() {
  return <BuildTab labeled />
}

const HA_EDITOR_SIDEBAR_TABS: (SidebarTab & { component: ComponentType })[] = [
  {
    id: 'site',
    label: 'Scene',
    component: SitePanel,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Layers className="h-5 w-5" />,
    icon: <Layers className="h-5 w-5" />,
  },
  {
    id: 'build',
    label: 'Build',
    component: HaEditorBuildPanel,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Hammer className="h-5 w-5" />,
    icon: <Hammer className="h-5 w-5" />,
  },
  {
    id: 'items',
    label: 'Library',
    component: HaEditorItemsPanel,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Package className="h-5 w-5" />,
    icon: <Package className="h-5 w-5" />,
  },
  {
    id: 'ha-menu',
    label: 'Dashboard controls',
    component: Ha3dDashboardMenuPanel,
    mobileDefaultSnap: 0.7,
    mobileIcon: <PanelsTopLeft className="h-5 w-5" />,
    icon: <PanelsTopLeft className="h-5 w-5" />,
  },
]

type EditorCrashBoundaryProps = Readonly<{
  children: ReactNode
  onProjects: () => void
  onRetry: () => void
}>

type EditorCrashBoundaryState = Readonly<{
  error: Error | null
  componentStack: string
}>

class EditorCrashBoundary extends Component<EditorCrashBoundaryProps, EditorCrashBoundaryState> {
  state: EditorCrashBoundaryState = {
    error: null,
    componentStack: '',
  }

  static getDerivedStateFromError(error: unknown): Partial<EditorCrashBoundaryState> {
    return {
      error: error instanceof Error ? error : new Error(String(error)),
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ha3d] Pascal editor render failed', error, info.componentStack)
    this.setState({ componentStack: info.componentStack ?? '' })
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="absolute inset-0 z-[120] flex items-center justify-center bg-background p-6 text-foreground">
        <div className="w-full max-w-2xl rounded-xl border border-destructive/50 bg-card p-5 shadow-2xl">
          <h2 className="font-semibold text-lg">3D editor failed to render</h2>
          <p className="mt-2 text-destructive text-sm">{this.state.error.message}</p>
          {this.state.componentStack ? (
            <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-background/70 p-3 text-[11px] text-muted-foreground">
              {this.state.componentStack}
            </pre>
          ) : null}
          <div className="mt-4 flex gap-2">
            <button
              className="rounded-lg bg-primary px-3 py-2 font-medium text-primary-foreground text-sm"
              onClick={this.props.onRetry}
              type="button"
            >
              Retry editor
            </button>
            <button
              className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-accent"
              onClick={this.props.onProjects}
              type="button"
            >
              Projects
            </button>
          </div>
        </div>
      </div>
    )
  }
}

function projectErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object') {
    const message = (error as Record<string, unknown>).message
    if (typeof message === 'string') return message
  }
  return 'Home Assistant project operation failed'
}

function ProjectPicker({
  projects,
  loading,
  error,
  canManage,
  recentProjectId,
  busyProjectId,
  onOpen,
  onCreate,
  onImport,
  onRename,
  onDelete,
  onRefresh,
}: Readonly<{
  projects: readonly Ha3dProjectMetadata[]
  loading: boolean
  error: string | null
  canManage: boolean
  recentProjectId: string | null
  busyProjectId: string | null
  onOpen: (projectId: string) => void
  onCreate: (name: string) => Promise<void>
  onImport: (file: File) => Promise<void>
  onRename: (project: Ha3dProjectMetadata, name: string) => Promise<void>
  onDelete: (project: Ha3dProjectMetadata) => Promise<void>
  onRefresh: () => Promise<void>
}>) {
  const [name, setName] = useState('My home')
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const [projectActionsId, setProjectActionsId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteProjectId, setDeleteProjectId] = useState<string | null>(null)

  const orderedProjects =
    recentProjectId === null
      ? projects
      : [
          ...projects.filter((project) => project.id === recentProjectId),
          ...projects.filter((project) => project.id !== recentProjectId),
        ]

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || creating) return
    setCreating(true)
    try {
      await onCreate(trimmed)
      setName('My home')
    } catch {
      // The parent already surfaces the Home Assistant error in the picker.
    } finally {
      setCreating(false)
    }
  }

  const importPascalProject = async (file: File | undefined) => {
    if (!file || importing || busyProjectId) return
    setImporting(true)
    try {
      await onImport(file)
      if (importInputRef.current) importInputRef.current.value = ''
    } catch {
      // The parent surfaces the validation / Home Assistant error.
    } finally {
      setImporting(false)
    }
  }

  const submitRename = async (event: FormEvent, project: Ha3dProjectMetadata) => {
    event.preventDefault()
    const trimmed = renameValue.trim()
    if (!trimmed || busyProjectId) return
    try {
      await onRename(project, trimmed)
      setEditingProjectId(null)
      setRenameValue('')
    } catch {
      // Keep the rename form open; the parent surfaces the Home Assistant error.
    }
  }

  const confirmDelete = async (project: Ha3dProjectMetadata) => {
    if (busyProjectId) return
    try {
      await onDelete(project)
      setDeleteProjectId(null)
    } catch {
      // Keep the confirmation open; the parent surfaces the Home Assistant error.
    }
  }

  return (
    <main
      className="dark @container/ha3d h-full w-full overflow-y-auto bg-background px-4 py-8 text-foreground sm:px-8 sm:py-12"
      style={HA3D_EDITOR_THEME_STYLE}
    >
      <section className="mx-auto w-full max-w-3xl">
        <header className="flex flex-wrap items-center justify-between gap-2 border-border border-b pb-4">
          <h1 className="font-semibold text-2xl">Projects</h1>
          <div className="flex flex-wrap items-center gap-1">
            <button
              aria-label="Refresh projects"
              className={HA3D_NAV_BUTTON}
              disabled={loading || busyProjectId !== null}
              onClick={() => void onRefresh()}
              title="Refresh projects"
              type="button"
            >
              <RefreshCw aria-hidden className="size-4" />
            </button>
            {canManage ? (
              <>
                <input
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(event) => void importPascalProject(event.currentTarget.files?.[0])}
                  ref={importInputRef}
                  type="file"
                />
                <button
                  className={HA3D_NAV_BUTTON}
                  disabled={importing || creating || busyProjectId !== null}
                  onClick={() => importInputRef.current?.click()}
                  title="Import a Pascal project from JSON"
                  type="button"
                >
                  <ArrowUpFromLine aria-hidden className="size-4" />
                  {importing ? 'Importing…' : 'Import'}
                </button>
                <button
                  aria-expanded={newProjectOpen}
                  className={`${HA3D_NAV_BUTTON} ${HA3D_PRIMARY_BUTTON}`}
                  disabled={creating || importing || busyProjectId !== null}
                  onClick={() => setNewProjectOpen((open) => !open)}
                  type="button"
                >
                  <Plus aria-hidden className="size-4" />
                  New project
                </button>
              </>
            ) : null}
          </div>
        </header>

        {newProjectOpen && canManage ? (
          <form
            aria-label="New project"
            className="my-4 flex flex-wrap items-end gap-2 rounded-lg border border-border p-3"
            onSubmit={submit}
          >
            <label className="min-w-32 flex-1 text-sm">
              Project name
              <input
                className="mt-1 block min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-foreground text-sm focus-visible:ring-2 focus-visible:ring-ring"
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
                value={name}
              />
            </label>
            <button
              className={`${HA3D_NAV_BUTTON} min-h-[44px] ${HA3D_PRIMARY_BUTTON}`}
              disabled={creating || !name.trim() || busyProjectId !== null}
              type="submit"
            >
              {creating ? 'Creating…' : 'Create and open'}
            </button>
          </form>
        ) : null}

        {loading ? (
          <p className="py-6 text-muted-foreground text-sm" role="status">
            Loading projects…
          </p>
        ) : orderedProjects.length === 0 ? (
          <p className="py-6 text-muted-foreground text-sm">No projects yet.</p>
        ) : (
          <ul aria-label="Available projects" className="divide-y divide-border">
            {orderedProjects.map((project) => {
              const isBusy = busyProjectId === project.id
              const isEditing = editingProjectId === project.id
              const isDeleting = deleteProjectId === project.id
              const actionsOpen = projectActionsId === project.id

              return (
                <li className="py-1.5" key={project.id}>
                  <div className="flex items-center gap-1">
                    <button
                      className="flex min-h-[52px] min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                      disabled={isBusy}
                      onClick={() => onOpen(project.id)}
                      type="button"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium" title={project.name}>
                          {project.name}
                        </span>
                        {recentProjectId === project.id ? (
                          <span className="text-muted-foreground text-xs">Last opened</span>
                        ) : null}
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                    {canManage ? (
                      <button
                        aria-expanded={actionsOpen}
                        aria-label={`Manage ${project.name}`}
                        className={`${HA3D_NAV_BUTTON} min-w-[44px] ${actionsOpen ? HA3D_NAV_ACTIVE : ''}`}
                        disabled={isBusy}
                        onClick={() => {
                          setProjectActionsId(actionsOpen ? null : project.id)
                          setEditingProjectId(null)
                          setDeleteProjectId(null)
                        }}
                        title="Manage project"
                        type="button"
                      >
                        <Ellipsis aria-hidden className="size-4" />
                      </button>
                    ) : null}
                  </div>

                  {actionsOpen && !isEditing && !isDeleting ? (
                    <div className="flex justify-end gap-2">
                      <button
                        className={HA3D_NAV_BUTTON}
                        disabled={isBusy}
                        onClick={() => {
                          setEditingProjectId(project.id)
                          setRenameValue(project.name)
                        }}
                        type="button"
                      >
                        Rename
                      </button>
                      <button
                        className={`${HA3D_NAV_BUTTON} [--ha3d-dashboard-text:var(--destructive)]`}
                        disabled={isBusy}
                        onClick={() => setDeleteProjectId(project.id)}
                        type="button"
                      >
                        Delete
                      </button>
                    </div>
                  ) : null}

                  {isEditing ? (
                    <form
                      className="flex flex-wrap items-center gap-1 px-2 pb-2"
                      onSubmit={(event) => void submitRename(event, project)}
                    >
                      <input
                        aria-label="Project name"
                        className="min-h-[44px] min-w-32 flex-1 rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                        maxLength={120}
                        onChange={(event) => setRenameValue(event.target.value)}
                        value={renameValue}
                      />
                      <button
                        className={`${HA3D_NAV_BUTTON} ${HA3D_PRIMARY_BUTTON}`}
                        disabled={isBusy || !renameValue.trim()}
                        type="submit"
                      >
                        {isBusy ? 'Saving…' : 'Save'}
                      </button>
                      <button
                        className={HA3D_NAV_BUTTON}
                        onClick={() => setEditingProjectId(null)}
                        type="button"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : null}

                  {isDeleting ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2">
                      <p className="text-sm">Permanently delete {project.name}?</p>
                      <div className="flex gap-1">
                        <button
                          className={HA3D_NAV_BUTTON}
                          onClick={() => setDeleteProjectId(null)}
                          type="button"
                        >
                          Cancel
                        </button>
                        <button
                          className={`${HA3D_NAV_BUTTON} [--ha3d-dashboard-text:var(--destructive)]`}
                          disabled={isBusy}
                          onClick={() => void confirmDelete(project)}
                          type="button"
                        >
                          {isBusy ? 'Deleting…' : 'Delete project'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}

        {error ? (
          <p
            className="mt-3 rounded-md border border-destructive/40 px-3 py-2 text-destructive text-sm"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </section>
    </main>
  )
}

function SessionStatus({
  session,
  saveStatus,
}: Readonly<{
  session: HomeAssistantProjectSession
  saveStatus: SaveStatus
}>) {
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot)

  const label =
    snapshot.status === 'conflict'
      ? 'Conflict — reload required'
      : snapshot.status === 'error'
        ? 'Project error'
        : saveStatus === 'error'
          ? 'Scene save error'
          : saveStatus === 'saving' || snapshot.status === 'saving'
            ? 'Saving…'
            : saveStatus === 'pending'
              ? 'Pending…'
              : saveStatus === 'paused'
                ? 'Save paused'
                : 'Saved'

  return (
    <span
      className={
        snapshot.status === 'conflict' || snapshot.status === 'error' || saveStatus === 'error'
          ? 'text-destructive'
          : 'text-muted-foreground'
      }
    >
      {label}
    </span>
  )
}

function NativeProject({
  metadata,
  session,
  host,
  leavingProject,
  navigationError,
  onClearNavigationError,
  onModeChange,
  onProjects,
  onAutoSaveFlushChange,
}: Readonly<{
  metadata: Ha3dProjectMetadata
  session: HomeAssistantProjectSession
  host: HomeAssistantProjectApiHost
  leavingProject: boolean
  navigationError: string | null
  onClearNavigationError: () => void
  onModeChange: (mode: PanelMode) => void
  onProjects: () => Promise<void>
  onAutoSaveFlushChange: (flush: (() => Promise<void>) | null) => void
}>) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const sidebarTabs = useMemo(
    () => [
      ...HA_EDITOR_SIDEBAR_TABS,
      {
        id: 'ha-settings',
        label: 'Project settings',
        component: () => <Ha3dEditorSettings structureHost={host} />,
        mobileDefaultSnap: 0.5,
        mobileIcon: <Settings className="h-5 w-5" />,
        icon: <Settings className="h-5 w-5" />,
      },
    ],
    [host],
  )
  const levelId = useViewer((state) => state.selection.levelId)
  const floor = useScene((state) => {
    const node = levelId ? state.nodes[levelId] : undefined
    return node?.type === 'level' ? getLevelDisplayName(node) : undefined
  })
  const [editorCameraRequest, setEditorCameraRequest] = useState<Ha3dDashboardCameraRequest | null>(
    null,
  )
  const requestEditorCameraPreset = useCallback((preset: Ha3dDashboardCameraRequest['preset']) => {
    setEditorCameraRequest((current) => ({ id: (current?.id ?? 0) + 1, preset }))
  }, [])
  const [editorEpoch, setEditorEpoch] = useState(0)
  const [environmentMode, setEnvironmentMode] = useHa3dEnvironmentMode()
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot)
  const sceneSaveBlocked =
    saveStatus === 'pending' ||
    saveStatus === 'saving' ||
    saveStatus === 'error' ||
    snapshot.status === 'saving' ||
    snapshot.status === 'error' ||
    snapshot.status === 'conflict'

  // Keep Editor callback identities stable. Editor's scene-load effect depends on
  // onLoad; session.load() publishes snapshot updates that re-render this parent.
  // An inline onLoad callback would therefore retrigger the load effect forever.
  const loadScene = useCallback(async () => {
    const scene = await session.load()
    if (!scene) return scene
    const nodes = withCurrentAquariumModels(scene.nodes as Record<AnyNodeId, AnyNode>)
    return nodes === scene.nodes ? scene : { ...scene, nodes }
  }, [session])
  const pendingCopies = useRef(new Map<AnyNodeId, AnyNodeId>())
  useEffect(() => syncWindowCoverSizes(useScene), [])
  useEffect(() => {
    const copies = pendingCopies.current
    const onCopy = (map: ReadonlyMap<AnyNodeId, AnyNodeId>) => {
      for (const [source, target] of map) copies.set(target, copies.get(source) ?? source)
    }
    emitter.on('scene:nodes-copied', onCopy)
    return () => {
      emitter.off('scene:nodes-copied', onCopy)
      copies.clear()
    }
  }, [session])
  const saveScene = useCallback(
    (scene: SceneGraph) => {
      for (const [target, source] of pendingCopies.current) {
        if (!scene.nodes[target]) continue
        copyEntityBindings(new Map([[source, target]]))
        pendingCopies.current.delete(target)
      }
      return session.saveScene(scene)
    },
    [session],
  )
  const reloadEditor = useCallback(() => {
    onClearNavigationError()
    setEditorEpoch((value) => value + 1)
  }, [onClearNavigationError])

  return (
    <main
      className="dark ha3d-spatial-workspace ha3d-spatial-editor relative h-full w-full min-w-0 overflow-hidden"
      data-ceiling-mounts-from-floor=""
      style={HA3D_SPATIAL_EDITOR_THEME_STYLE}
    >
      <EditorCrashBoundary
        key={`editor-boundary:${editorEpoch}`}
        onProjects={() => {
          void onProjects()
        }}
        onRetry={reloadEditor}
      >
        <Editor
          viewerRenderBackend={playCanvasEditorBackend}
          compactOverlayControls
          floatingSidebar
          inspectorFooter={<Ha3dEditorBindingShortcut />}
          key={editorEpoch}
          layoutVersion="v2"
          manageDocumentDarkClass={false}
          navbarSlot={
            <Ha3dSpatialHeader
              name={metadata.name}
              floor={floor}
              disabled={sceneSaveBlocked || leavingProject}
              onProjects={() => void onProjects()}
              status={
                leavingProject ? (
                  'Saving…'
                ) : (
                  <SessionStatus saveStatus={saveStatus} session={session} />
                )
              }
              actions={
                <Ha3dEditorViewMenu
                  environmentMode={environmentMode}
                  onEnvironmentModeChange={setEnvironmentMode}
                  onCameraPreset={requestEditorCameraPreset}
                />
              }
            />
          }
          onLoad={loadScene}
          onSave={saveScene}
          onSaveStatusChange={setSaveStatus}
          onAutoSaveFlushChange={onAutoSaveFlushChange}
          presentationPersistenceMode="external"
          primarySidebarTabs={HA_EDITOR_PRIMARY_TABS}
          projectId={metadata.id}
          sidebarTabs={sidebarTabs}
          viewerBottomToolbar={
            <Ha3dEditorCameraToolbar
              onCameraPreset={requestEditorCameraPreset}
              onSwitchMode={() => onModeChange('dashboard')}
              switchDisabled={sceneSaveBlocked || leavingProject}
            />
          }
          viewerSceneSlot={
            <>
              <Ha3dCameraFraming editor request={editorCameraRequest} />
            </>
          }
        />
      </EditorCrashBoundary>

      {snapshot.status === 'conflict' ? (
        <div className="absolute inset-x-3 bottom-3 z-[95] mx-auto max-w-xl rounded-xl border border-destructive/50 bg-background/95 p-4 shadow-2xl backdrop-blur">
          <div className="font-semibold text-sm">This project changed in another client.</div>
          <p className="mt-1 text-muted-foreground text-xs">
            Further writes are blocked. Reload the server copy before continuing.
          </p>
          <button
            className="mt-3 rounded-lg bg-primary px-3 py-2 font-medium text-primary-foreground text-sm"
            onClick={reloadEditor}
            type="button"
          >
            Reload server copy
          </button>
        </div>
      ) : snapshot.status === 'error' || saveStatus === 'error' ? (
        <div className="absolute inset-x-3 bottom-3 z-[95] mx-auto max-w-xl rounded-xl border border-destructive/50 bg-background/95 p-4 shadow-2xl backdrop-blur">
          <div className="font-semibold text-sm">The project has unsaved changes.</div>
          <p className="mt-1 text-destructive text-xs">
            {snapshot.errorMessage ?? 'The scene save was rejected before reaching Home Assistant.'}
          </p>
          <p className="mt-1 text-muted-foreground text-xs">
            Navigation is blocked to avoid discarding local edits. Resolve the cause and press
            Ctrl/Cmd+S to retry the save.
          </p>
        </div>
      ) : navigationError ? (
        <div className="absolute inset-x-3 bottom-3 z-[95] mx-auto max-w-xl rounded-xl border border-destructive/50 bg-background/95 p-4 shadow-2xl backdrop-blur">
          <div className="font-semibold text-sm">Could not safely leave the project.</div>
          <p className="mt-1 text-destructive text-xs">{navigationError}</p>
          <p className="mt-1 text-muted-foreground text-xs">
            The project stays open so unsaved Home Assistant configuration is not discarded.
          </p>
          <button
            className="mt-3 rounded-lg border border-border px-3 py-2 text-sm hover:bg-accent"
            onClick={onClearNavigationError}
            type="button"
          >
            Dismiss
          </button>
        </div>
      ) : null}
    </main>
  )
}

export function Ha3dNativeApp({
  buildVersion,
  hass,
  narrow,
  onShowMoreInfo,
  onTeardownChange,
}: Ha3dNativeAppProps) {
  const hassRef = useRef(hass)
  hassRef.current = hass

  const api = useMemo<HomeAssistantProjectApiHost>(
    () => ({
      callWS: async <T,>(message: Readonly<Record<string, unknown>>) => {
        const current = hassRef.current
        if (!current) throw new Error('[ha3d] Home Assistant is not connected')
        return current.callWS<T>(message)
      },
    }),
    [],
  )

  const [projects, setProjects] = useState<readonly Ha3dProjectMetadata[]>([])
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [projectError, setProjectError] = useState<string | null>(null)
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null)
  const [recentProjectId, setRecentProjectId] = useState<string | null>(() => readLastProjectId())
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [mode, setMode] = useState<PanelMode>('dashboard')
  const autoResume = useRef(true)
  const [leavingProject, setLeavingProject] = useState(false)
  const [navigationError, setNavigationError] = useState<string | null>(null)
  const autoSaveFlushRef = useRef<(() => Promise<void>) | null>(null)
  const handleAutoSaveFlushChange = useCallback((flush: (() => Promise<void>) | null) => {
    autoSaveFlushRef.current = flush
  }, [])

  const refreshProjects = useCallback(async () => {
    if (!hassRef.current) return
    setLoadingProjects(true)
    setProjectError(null)
    try {
      const result = await listHomeAssistantProjects(api)
      setProjects(result)

      const lastProjectId = readLastProjectId()
      if (lastProjectId && !result.some((project) => project.id === lastProjectId)) {
        clearLastProjectId(lastProjectId)
        setRecentProjectId(null)
      } else {
        setRecentProjectId(lastProjectId)
      }
      const startupProject = dashboardStartupProject(result, lastProjectId)
      if (autoResume.current && startupProject) {
        setMode('dashboard')
        writeLastProjectId(startupProject)
        setRecentProjectId(startupProject)
        setSelectedProjectId(startupProject)
      }
      autoResume.current = false
    } catch (error) {
      setProjectError(projectErrorMessage(error))
    } finally {
      setLoadingProjects(false)
    }
  }, [api])

  const connected = hass !== null

  useEffect(() => {
    setHomeAssistantLovelaceHost(hass)
  }, [hass])

  useEffect(
    () => () => {
      setHomeAssistantLovelaceHost(null)
    },
    [],
  )

  useEffect(() => {
    if (!connected) return
    void refreshProjects()
  }, [connected, refreshProjects])

  const session = useMemo(
    () => (selectedProjectId ? createHomeAssistantProjectSession(api, selectedProjectId) : null),
    [api, selectedProjectId],
  )

  useEffect(() => {
    const teardown = () =>
      session?.dispose({ flushScene: autoSaveFlushRef.current ?? undefined }) ?? Promise.resolve()
    onTeardownChange?.(teardown)
    return () => {
      onTeardownChange?.(null)
      void teardown().catch((error) => {
        console.error('[ha3d] project teardown did not finish saving', error)
      })
    }
  }, [onTeardownChange, session])

  const rememberProject = useCallback((projectId: string) => {
    writeLastProjectId(projectId)
    setRecentProjectId(projectId)
  }, [])

  const openProject = useCallback(
    (projectId: string) => {
      setProjectError(null)
      setNavigationError(null)
      rememberProject(projectId)
      setMode('dashboard')
      setSelectedProjectId(projectId)
    },
    [rememberProject],
  )

  const createProject = useCallback(
    async (name: string) => {
      setProjectError(null)
      try {
        const project = await createHomeAssistantProject(api, { name })
        setProjects((current) => [
          ...current.filter((candidate) => candidate.id !== project.id),
          project,
        ])
        rememberProject(project.id)
        setMode('edit')
        setSelectedProjectId(project.id)
      } catch (error) {
        setProjectError(projectErrorMessage(error))
        throw error
      }
    },
    [api, rememberProject],
  )

  const importPascalProject = useCallback(
    async (file: File) => {
      setProjectError(null)
      try {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error('Pascal project is larger than the 10 MB project import limit.')
        }

        let parsed: unknown
        try {
          parsed = JSON.parse(await file.text()) as unknown
        } catch {
          throw new Error('The selected file is not valid JSON.')
        }

        const validation = validateBuildJson(parsed)
        if (!validation.ok || !validation.parsed) {
          const firstIssue = validation.errors[0] ?? validation.schemaIssues[0]
          throw new Error(
            firstIssue?.message
              ? `Pascal project validation failed: ${firstIssue.message}`
              : 'Pascal project validation failed.',
          )
        }

        const sourceName = file.name.replace(/\.json$/i, '').trim()
        const name = sourceName || 'Imported Pascal project'
        const project = await createHomeAssistantProject(api, {
          name,
          scene: validation.parsed as unknown as Readonly<Record<string, unknown>>,
        })

        setProjects((current) => [
          ...current.filter((candidate) => candidate.id !== project.id),
          project,
        ])
        rememberProject(project.id)
        setMode('edit')
        setSelectedProjectId(project.id)
      } catch (error) {
        setProjectError(projectErrorMessage(error))
        throw error
      }
    },
    [api, rememberProject],
  )

  const renameProject = useCallback(
    async (project: Ha3dProjectMetadata, name: string) => {
      setBusyProjectId(project.id)
      setProjectError(null)
      try {
        const updated = await saveHomeAssistantProject(api, {
          projectId: project.id,
          expectedRevision: project.revision,
          name,
        })
        setProjects((current) =>
          current.map((candidate) => (candidate.id === updated.id ? updated : candidate)),
        )
      } catch (error) {
        setProjectError(projectErrorMessage(error))
        if (homeAssistantProjectApiErrorCode(error) === 'version_conflict') {
          await refreshProjects()
        }
        throw error
      } finally {
        setBusyProjectId(null)
      }
    },
    [api, refreshProjects],
  )

  const deleteProject = useCallback(
    async (project: Ha3dProjectMetadata) => {
      setBusyProjectId(project.id)
      setProjectError(null)
      try {
        await deleteHomeAssistantProject(api, project.id, project.revision)
        setProjects((current) => current.filter((candidate) => candidate.id !== project.id))
        if (recentProjectId === project.id) {
          clearLastProjectId(project.id)
          setRecentProjectId(null)
        }
      } catch (error) {
        setProjectError(projectErrorMessage(error))
        if (
          homeAssistantProjectApiErrorCode(error) === 'version_conflict' ||
          homeAssistantProjectApiErrorCode(error) === 'not_found'
        ) {
          await refreshProjects()
        }
        throw error
      } finally {
        setBusyProjectId(null)
      }
    },
    [api, recentProjectId, refreshProjects],
  )

  const returnToProjects = useCallback(async () => {
    if (leavingProject) return
    setLeavingProject(true)
    setNavigationError(null)

    try {
      await autoSaveFlushRef.current?.()
      await session?.flushConfiguration()
    } catch (error) {
      setNavigationError(projectErrorMessage(error))
      setLeavingProject(false)
      return
    }

    setSelectedProjectId(null)
    setMode('dashboard')
    setLeavingProject(false)
    await refreshProjects()
  }, [leavingProject, refreshProjects, session])

  const changeMode = useCallback(
    async (nextMode: PanelMode) => {
      if (leavingProject) return
      setLeavingProject(true)
      setNavigationError(null)
      try {
        await autoSaveFlushRef.current?.()
        await session?.flushConfiguration()
        setMode(nextMode)
      } catch (error) {
        setNavigationError(projectErrorMessage(error))
      } finally {
        setLeavingProject(false)
      }
    },
    [leavingProject, session],
  )

  if (!hass) {
    return (
      <main className="dark flex min-h-full w-full min-w-0 items-center justify-center overflow-x-hidden bg-background text-muted-foreground">
        Waiting for Home Assistant…
      </main>
    )
  }

  const canManageProjects = hass.user?.is_admin === true

  if (!(selectedProjectId && session)) {
    return (
      <ProjectPicker
        busyProjectId={busyProjectId}
        canManage={canManageProjects}
        error={projectError}
        loading={loadingProjects}
        onCreate={createProject}
        onDelete={deleteProject}
        onImport={importPascalProject}
        onOpen={openProject}
        onRefresh={refreshProjects}
        onRename={renameProject}
        projects={projects}
        recentProjectId={recentProjectId}
      />
    )
  }

  if (mode === 'dashboard' || !canManageProjects)
    return (
      <Ha3dV2PreviewHost
        key={selectedProjectId}
        hass={hass}
        host={api}
        onShowMoreInfo={onShowMoreInfo}
        projectId={selectedProjectId}
        buildVersion={buildVersion}
        onEdit={
          canManageProjects
            ? (tab) => {
                void changeMode('edit').then(() => {
                  if (tab) useEditor.getState().setActiveSidebarPanel(tab)
                })
              }
            : undefined
        }
        onProjects={() => {
          void returnToProjects()
        }}
      />
    )

  const metadata = projects.find((project) => project.id === selectedProjectId) ?? {
    id: selectedProjectId,
    name: selectedProjectId,
    revision: 1,
    createdAt: '',
    updatedAt: '',
  }

  return (
    <div
      className="h-full w-full min-w-0 overflow-hidden"
      data-ha3d-layout={narrow ? 'narrow' : 'wide'}
    >
      <NativeProject
        key={selectedProjectId}
        host={api}
        leavingProject={leavingProject}
        metadata={metadata}
        navigationError={navigationError}
        onClearNavigationError={() => setNavigationError(null)}
        onModeChange={(nextMode) => {
          void changeMode(nextMode)
        }}
        onAutoSaveFlushChange={handleAutoSaveFlushChange}
        onProjects={returnToProjects}
        session={session}
      />
    </div>
  )
}
