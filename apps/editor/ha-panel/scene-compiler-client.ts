import type { Ha3dStoredProject } from '../lib/ha3d/project-api'
import { validateGlb, validateManifest } from '../lib/ha3d/v2/artifact'
import { type PreparedScene, readSceneCache, writeSceneCache } from '../lib/ha3d/v2/scene-cache'

export async function prepareProjectScene(
  project: Ha3dStoredProject,
  signal: AbortSignal,
  progress: (message: string) => void,
): Promise<PreparedScene & { source: 'cached' | 'converted' }> {
  signal.throwIfAborted()
  progress('Checking the prepared scene…')
  const cached = await readSceneCache(project)
  signal.throwIfAborted()
  if (cached) return { ...cached, source: 'cached' }
  progress('Preparing this project for V2 automatically…')
  const iframe = document.createElement('iframe')
  iframe.title = 'HA3D scene conversion'
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.cssText =
    'position:fixed;left:-10000px;top:0;width:256px;height:256px;border:0;pointer-events:none'
  iframe.src = new URL('./ha3d-scene-compiler.html', import.meta.url).href
  const channel = new MessageChannel()
  const lifecycle = new AbortController()
  let connected = false
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const prepared = await new Promise<PreparedScene>((resolve, reject) => {
      const abort = () =>
        reject(signal.reason ?? new DOMException('Conversion cancelled', 'AbortError'))
      signal.addEventListener('abort', abort, { once: true, signal: lifecycle.signal })
      timer = setTimeout(
        () => reject(Error('Scene preparation timed out. Check model availability and retry.')),
        180_000,
      )
      window.addEventListener(
        'message',
        (event: MessageEvent) => {
          if (event.origin !== location.origin || event.source !== iframe.contentWindow) return
          if (connected || event.data?.type !== 'ha3d-scene-compiler-ready') return
          connected = true
          iframe.contentWindow!.postMessage(
            {
              type: 'ha3d-compile-scene',
              project: {
                schema_version: project.schemaVersion,
                id: project.id,
                name: project.name,
                revision: project.revision,
                scene: project.scene,
                ha_config: project.haConfig,
              },
            },
            location.origin,
            [channel.port2],
          )
        },
        { signal: lifecycle.signal },
      )
      channel.port1.onmessage = (event: MessageEvent) => {
        if (event.data?.type === 'progress' && typeof event.data.message === 'string')
          progress(event.data.message)
        else if (event.data?.type === 'complete') resolve(event.data)
        else if (event.data?.type === 'error') reject(Error(String(event.data.message)))
      }
      iframe.addEventListener('error', () => reject(Error('Cannot load the scene converter')), {
        signal: lifecycle.signal,
      })
      document.body.append(iframe)
      if (signal.aborted) abort()
    })
    signal.throwIfAborted()
    const manifest = validateManifest(prepared.manifest, project)
    validateGlb(prepared.glb, manifest)
    progress('Remembering the prepared scene…')
    await writeSceneCache(project, { manifest, glb: prepared.glb })
    signal.throwIfAborted()
    return { manifest, glb: prepared.glb, source: 'converted' }
  } finally {
    clearTimeout(timer)
    lifecycle.abort()
    channel.port1.close()
    channel.port2.close()
    iframe.remove()
  }
}
