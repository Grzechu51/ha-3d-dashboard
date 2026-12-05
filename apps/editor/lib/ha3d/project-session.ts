import type { SceneGraph } from '@pascal-app/editor'
import {
  getHomeAssistantProject,
  type Ha3dStoredProject,
  type HomeAssistantProjectApiHost,
  homeAssistantProjectApiErrorCode,
  saveHomeAssistantProject,
} from './project-api'
import {
  getHa3dProjectConfigSnapshot,
  ha3dProjectConfiguration,
  parseHa3dProjectConfig,
  subscribeHa3dProjectConfig,
} from './project-config'

const DEFAULT_CONFIGURATION_FLUSH_DELAY_MS = 250

export type HomeAssistantProjectSessionStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'saving'
  | 'conflict'
  | 'error'
  | 'disposed'

export type HomeAssistantProjectSessionSnapshot = Readonly<{
  projectId: string
  status: HomeAssistantProjectSessionStatus
  revision: number | null
  errorCode: string | null
  errorMessage: string | null
}>

export type HomeAssistantProjectConfigurationPort = Readonly<{
  getSnapshot: () => unknown
  restore: (raw: unknown) => void
  reset: () => void
  subscribe: (listener: () => void) => () => void
}>

export type HomeAssistantProjectSessionOptions = Readonly<{
  configuration?: HomeAssistantProjectConfigurationPort
  configurationFlushDelayMs?: number
}>

export type SaveHomeAssistantProjectSceneOptions = Readonly<{
  forceEmptyScene?: boolean
}>

export type HomeAssistantProjectSession = Readonly<{
  getSnapshot: () => HomeAssistantProjectSessionSnapshot
  subscribe: (listener: () => void) => () => void
  load: () => Promise<SceneGraph | null>
  saveScene: (scene: SceneGraph, options?: SaveHomeAssistantProjectSceneOptions) => Promise<void>
  flushConfiguration: () => Promise<void>
  getProject: () => Ha3dStoredProject | null
  dispose: (options?: { flushScene?: () => Promise<void> }) => Promise<void>
}>

const defaultConfiguration: HomeAssistantProjectConfigurationPort = {
  getSnapshot: getHa3dProjectConfigSnapshot,
  restore: (raw) => ha3dProjectConfiguration.restore(raw),
  reset: () => ha3dProjectConfiguration.reset(),
  subscribe: subscribeHa3dProjectConfig,
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

class HomeAssistantProjectSessionImpl implements HomeAssistantProjectSession {
  private readonly api: HomeAssistantProjectApiHost
  private readonly projectId: string
  private readonly configuration: HomeAssistantProjectConfigurationPort
  private readonly configurationFlushDelayMs: number
  private readonly listeners = new Set<() => void>()
  private readonly unsubscribeConfiguration: () => void

  private project: Ha3dStoredProject | null = null
  private snapshot: HomeAssistantProjectSessionSnapshot
  private writeTail: Promise<void> = Promise.resolve()
  private configurationDirty = false
  private configurationGeneration = 0
  private configurationTimer: ReturnType<typeof setTimeout> | undefined
  private suppressConfigurationWrites = false
  private disposed = false
  private closing = false
  private disposal: Promise<void> | undefined
  private closingConfiguration: unknown
  private drainingScene = false

  constructor(
    api: HomeAssistantProjectApiHost,
    projectId: string,
    options: HomeAssistantProjectSessionOptions,
  ) {
    this.api = api
    this.projectId = projectId
    this.configuration = options.configuration ?? defaultConfiguration
    this.configurationFlushDelayMs =
      options.configurationFlushDelayMs ?? DEFAULT_CONFIGURATION_FLUSH_DELAY_MS
    this.snapshot = {
      projectId,
      status: 'idle',
      revision: null,
      errorCode: null,
      errorMessage: null,
    }
    this.unsubscribeConfiguration = this.configuration.subscribe(this.handleConfigurationChange)
  }

  getSnapshot = (): HomeAssistantProjectSessionSnapshot => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getProject = (): Ha3dStoredProject | null => this.project

  load = async (): Promise<SceneGraph | null> => {
    this.assertActive()
    this.clearConfigurationTimer()
    const recoveringFromConflict = this.snapshot.status === 'conflict'

    if (recoveringFromConflict) {
      await this.writeTail.catch(() => undefined)
      this.writeTail = Promise.resolve()
    } else {
      await this.writeTail
      if (this.configurationDirty) await this.flushConfiguration()
    }

    this.assertActive()
    this.publish('loading')

    try {
      const project = await getHomeAssistantProject(this.api, this.projectId)
      this.assertActive()
      this.suppressConfigurationWrites = true
      try {
        this.configuration.restore(project.haConfig)
      } finally {
        this.suppressConfigurationWrites = false
      }
      this.project = project
      this.configurationDirty = false
      this.configurationGeneration = 0
      this.publish('ready')
      return project.scene as SceneGraph | null
    } catch (error) {
      this.publishError(error)
      throw error
    }
  }

  saveScene = (
    scene: SceneGraph,
    options: SaveHomeAssistantProjectSceneOptions = {},
  ): Promise<void> =>
    this.enqueueWrite(
      () =>
        this.persistMutation({
          scene,
          forceEmptyScene: options.forceEmptyScene,
        }),
      this.drainingScene,
    )

  flushConfiguration = (): Promise<void> => {
    this.clearConfigurationTimer()
    this.assertActive()

    const run = this.writeTail.then(async () => {
      if (!this.configurationDirty) return
      this.assertWritable()
      while (this.configurationDirty) {
        await this.persistMutation({})
      }
      this.clearConfigurationTimer()
    })
    this.writeTail = run
    return run
  }

  dispose = (options: { flushScene?: () => Promise<void> } = {}): Promise<void> => {
    if (this.disposal) return this.disposal
    this.closingConfiguration = structuredClone(this.configuration.getSnapshot())
    this.closing = true
    this.clearConfigurationTimer()
    this.unsubscribeConfiguration()
    this.drainingScene = Boolean(options.flushScene)
    // Invoke before React removes children or a new project replaces the store.
    let sceneFlush: Promise<void> | undefined
    try {
      sceneFlush = options.flushScene?.()
    } catch (error) {
      sceneFlush = Promise.reject(error)
    }
    this.disposal = Promise.resolve()
      .then(async () => {
        let flushFailed = false
        let flushError: unknown
        try {
          await sceneFlush
        } catch (error) {
          flushFailed = true
          flushError = error
        }
        this.drainingScene = false
        await this.writeTail
        if (flushFailed) throw flushError
        if (this.configurationDirty) {
          this.assertWritable()
          await this.persistMutation({})
        }
      })
      .catch((error) => {
        if (this.snapshot.status !== 'conflict') this.publishError(error)
        throw error
      })
      .finally(() => {
        this.drainingScene = false
        this.disposed = true
        this.publish('disposed', this.snapshot.errorCode, this.snapshot.errorMessage)
        this.listeners.clear()
      })
    return this.disposal
  }

  private readonly handleConfigurationChange = (): void => {
    if (this.closing || this.disposed || this.suppressConfigurationWrites || !this.project) return
    this.configurationGeneration += 1
    this.configurationDirty = true
    this.scheduleConfigurationFlush()
  }

  private scheduleConfigurationFlush(): void {
    if (this.closing || this.disposed || !this.configurationDirty) return
    this.clearConfigurationTimer()
    this.configurationTimer = setTimeout(() => {
      this.configurationTimer = undefined
      void this.flushConfiguration().catch(() => undefined)
    }, this.configurationFlushDelayMs)
  }

  private clearConfigurationTimer(): void {
    if (this.configurationTimer === undefined) return
    clearTimeout(this.configurationTimer)
    this.configurationTimer = undefined
  }

  private enqueueWrite(operation: () => Promise<void>, drainingScene = false): Promise<void> {
    if (!drainingScene) this.assertActive()
    const run = this.writeTail
      .catch(() => undefined)
      .then(async () => {
        this.assertWritable()
        await operation()
      })
    this.writeTail = run
    return run
  }

  private async persistMutation(input: {
    scene?: SceneGraph
    forceEmptyScene?: boolean
  }): Promise<void> {
    const project = this.project
    if (!project) throw new Error('[ha3d] project session has not been loaded')

    const configurationGeneration = this.configurationGeneration
    const includeConfiguration = this.configurationDirty
    const haConfig = includeConfiguration
      ? parseHa3dProjectConfig(
          this.closing ? this.closingConfiguration : this.configuration.getSnapshot(),
        )
      : undefined

    this.publish('saving')

    try {
      const updated = await saveHomeAssistantProject(this.api, {
        projectId: this.projectId,
        expectedRevision: project.revision,
        scene: input.scene,
        haConfig,
        forceEmptyScene: input.forceEmptyScene,
      })
      this.project = updated

      if (includeConfiguration && configurationGeneration === this.configurationGeneration) {
        this.configurationDirty = false
      }

      this.publish('ready')
      if (this.configurationDirty) this.scheduleConfigurationFlush()
    } catch (error) {
      this.publishError(error)
      throw error
    }
  }

  private assertActive(): void {
    if (this.closing || this.disposed) throw new Error('[ha3d] project session is disposed')
  }

  private assertWritable(): void {
    if (this.disposed) throw new Error('[ha3d] project session is disposed')
    if (this.snapshot.status === 'conflict') {
      throw new Error('[ha3d] project session must reload after a version conflict')
    }
    if (!this.project) {
      throw new Error('[ha3d] project session has not been loaded')
    }
  }

  private publish(
    status: HomeAssistantProjectSessionStatus,
    errorCode: string | null = null,
    message: string | null = null,
  ): void {
    if (this.disposed && status !== 'disposed') return
    this.snapshot = {
      projectId: this.projectId,
      status,
      revision: this.project?.revision ?? null,
      errorCode,
      errorMessage: message,
    }
    for (const listener of this.listeners) listener()
  }

  private publishError(error: unknown): void {
    const code = homeAssistantProjectApiErrorCode(error)
    this.publish(code === 'version_conflict' ? 'conflict' : 'error', code, errorMessage(error))
  }
}

export function createHomeAssistantProjectSession(
  api: HomeAssistantProjectApiHost,
  projectId: string,
  options: HomeAssistantProjectSessionOptions = {},
): HomeAssistantProjectSession {
  return new HomeAssistantProjectSessionImpl(api, projectId, options)
}
