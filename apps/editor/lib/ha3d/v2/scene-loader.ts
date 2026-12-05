import type { Ha3dStoredProject } from '../project-api'
import { validateGlb, validateManifest } from './artifact'
import type { PreparedScene } from './scene-cache'

export type PrepareScene = (
  project: Ha3dStoredProject,
  signal: AbortSignal,
  progress: (message: string) => void,
) => Promise<PreparedScene & { source: 'cached' | 'converted'; sharingNotice?: string }>

type FetchScene = (path: string, init: RequestInit) => Promise<Response>

export async function shareProjectScene(
  project: Ha3dStoredProject,
  scene: PreparedScene,
  fetchWithAuth: FetchScene,
  signal: AbortSignal,
): Promise<string | undefined> {
  signal.throwIfAborted()
  validateManifest(scene.manifest, project)
  validateGlb(scene.glb, scene.manifest)
  const body = new FormData()
  body.append(
    'manifest',
    new Blob([JSON.stringify(scene.manifest)], { type: 'application/json' }),
    'manifest.json',
  )
  body.append('glb', new Blob([scene.glb], { type: 'model/gltf-binary' }), 'scene.glb')
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), 20_000)
  try {
    const response = await fetchWithAuth(
      `/api/ha_3d_dashboard/v2-preview/${encodeURIComponent(project.id)}/scene`,
      { method: 'POST', body, signal: AbortSignal.any([signal, timeout.signal]) },
    )
    signal.throwIfAborted()
    if (response.status !== 204) throw Error(`HTTP ${response.status}`)
    return undefined
  } catch (cause) {
    signal.throwIfAborted()
    return `The scene is ready on this device, but could not be saved for other devices (${cause instanceof Error ? cause.message : String(cause)}). Reload V2 to retry sharing.`
  } finally {
    clearTimeout(timer)
  }
}

export async function loadLatestProjectScene(
  getProject: () => Promise<Ha3dStoredProject>,
  fetchWithAuth: FetchScene,
  signal: AbortSignal,
  progress: (message: string) => void,
  prepare?: PrepareScene,
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    signal.throwIfAborted()
    const project = await getProject()
    signal.throwIfAborted()
    const scene = await loadProjectScene(project, fetchWithAuth, signal, progress, prepare)
    const current = await getProject()
    signal.throwIfAborted()
    if (current.id !== project.id) throw Error('The selected project changed. Reopen it to retry.')
    if (current.revision !== project.revision) {
      progress('The project changed. Preparing its latest saved revision…')
      continue
    }
    validateManifest(scene.manifest, current)
    return { ...scene, project: current }
  }
  throw Error(
    'The project keeps changing in another client. Wait for editing to finish, then reload V2.',
  )
}

class UnpreparedScene extends Error {
  constructor() {
    super(
      'The scene needs preparing. Reopen this project in the HA 3D panel to prepare it automatically.',
    )
  }
}

export async function loadProjectScene(
  project: Ha3dStoredProject,
  fetchWithAuth: FetchScene,
  signal: AbortSignal,
  progress: (message: string) => void,
  prepare?: PrepareScene,
) {
  signal.throwIfAborted()
  if (!project.scene?.nodes || !Object.keys(project.scene.nodes).length) {
    throw Error('This project has no 3D scene yet. Open Edit to start building.')
  }
  const fetchAsset = async (asset: string) => {
    const response = await fetchWithAuth(
      `/api/ha_3d_dashboard/v2-preview/${encodeURIComponent(project.id)}/${asset}`,
      { signal, cache: 'no-store' },
    )
    if (response.status === 404 || response.status === 409) throw new UnpreparedScene()
    if (!response.ok) throw Error(`Cannot load the V2 scene (${response.status})`)
    return response
  }
  try {
    const response = await fetchAsset('manifest.json')
    let manifest
    try {
      manifest = validateManifest(await response.json(), project)
    } catch {
      throw new UnpreparedScene()
    }
    const glb = await (await fetchAsset('scene.glb')).arrayBuffer()
    signal.throwIfAborted()
    try {
      validateGlb(glb, manifest)
    } catch {
      throw new UnpreparedScene()
    }
    return { manifest, glb, source: 'installed' as const, sharingNotice: undefined }
  } catch (cause) {
    signal.throwIfAborted()
    if (!(cause instanceof UnpreparedScene) || !prepare) throw cause
    const prepared = await prepare(project, signal, progress)
    signal.throwIfAborted()
    validateManifest(prepared.manifest, project)
    validateGlb(prepared.glb, prepared.manifest)
    return prepared
  }
}
