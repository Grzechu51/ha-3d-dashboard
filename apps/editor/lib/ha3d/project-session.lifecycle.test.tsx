import { afterEach, expect, test } from 'bun:test'
import { clearSceneHistory, useScene } from '@pascal-app/core'
import { create } from '@react-three/test-renderer'
import { useEffect } from 'react'
import { useAutoSave } from '../../../../packages/editor/src/hooks/use-auto-save'
import type { SceneGraph } from '../../../../packages/editor/src/lib/scene'
import type { HomeAssistantProjectApiHost } from './project-api'
import { createHomeAssistantProjectSession } from './project-session'

const originalWindow = globalThis.window
const originalScene = useScene.getState()
let renderer: Awaited<ReturnType<typeof create>> | undefined

afterEach(async () => {
  await renderer?.unmount()
  renderer = undefined
  globalThis.window = originalWindow
  useScene.setState(originalScene, true)
  clearSceneHistory()
})

function scene(count: number): SceneGraph {
  const nodes = Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`site_${i}`, { id: `site_${i}`, type: 'site' }]),
  )
  return { nodes, rootNodeIds: Object.keys(nodes) }
}

test.each([
  'idle',
  'in-flight',
])('native parent cleanup drains %s autosave before session disposal and store replacement', async (phase) => {
  globalThis.window = new EventTarget() as unknown as Window & typeof globalThis
  const blocked = Promise.withResolvers<void>()
  const started = Promise.withResolvers<void>()
  let revision = 1
  let storedScene = scene(12)
  const saves: Readonly<Record<string, unknown>>[] = []
  const host: HomeAssistantProjectApiHost = {
    callWS: async <T,>(message: Readonly<Record<string, unknown>>) => {
      if (message.type === 'ha_3d_dashboard/project/save') {
        saves.push(message)
        if (phase === 'in-flight' && saves.length === 1) {
          started.resolve()
          await blocked.promise
        }
        expect(message.expected_revision).toBe(revision)
        storedScene = message.scene as SceneGraph
        revision += 1
      }
      return {
        schema_version: 1,
        id: 'main',
        name: 'Main',
        revision,
        scene: storedScene,
        ha_config: { version: 1, bindings: [] },
        created_at: '2026-10-07',
        updated_at: '2026-10-07',
      } as T
    },
  }
  const session = createHomeAssistantProjectSession(host, 'main')
  await session.load()
  let flush: (() => Promise<void>) | null = null
  let disposal: Promise<void> | undefined
  let controls: ReturnType<typeof useAutoSave> | undefined
  function Child() {
    controls = useAutoSave({
      onSave: (snapshot) => session.saveScene(snapshot),
      onAutoSaveFlushChange: (value) => {
        flush = value
      },
    })
    return null
  }
  function Parent() {
    useEffect(
      () => () => {
        disposal = session.dispose({ flushScene: flush ?? undefined })
      },
      [],
    )
    return <Child />
  }
  renderer = await create(<Parent />)
  useScene.setState({ ...scene(12), readOnly: false })
  controls!.completeSceneLoad()
  useScene.setState(scene(13))
  if (phase === 'in-flight') {
    controls!.saveNow()
    await started.promise
  }
  useScene.setState(scene(14))
  await renderer.unmount()
  renderer = undefined
  useScene.getState().unloadScene()
  blocked.resolve()
  await disposal
  expect(saves.map((message) => Object.keys((message.scene as SceneGraph).nodes).length)).toEqual(
    phase === 'in-flight' ? [13, 14] : [14],
  )
  expect(Object.keys(storedScene.nodes)).toHaveLength(14)
  expect(session.getSnapshot().status).toBe('disposed')
})
