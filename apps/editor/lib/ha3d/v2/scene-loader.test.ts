import { expect, test } from 'bun:test'
import { sha256 } from '@noble/hashes/sha256'
import { bytesToHex } from '@noble/hashes/utils'
import type { Ha3dStoredProject } from '../project-api'
import { parseHa3dProjectConfig } from '../project-config'
import { type PreviewManifest, SCENE_COMPILER_VERSION } from './artifact'
import { readSceneCache, sceneCacheKey, writeSceneCache } from './scene-cache'
import {
  loadLatestProjectScene,
  loadProjectScene,
  type PrepareScene,
  shareProjectScene,
} from './scene-loader'

function fixture() {
  const project: Ha3dStoredProject = {
    id: 'test-project',
    name: 'Test',
    revision: 3,
    createdAt: 'now',
    updatedAt: 'now',
    schemaVersion: 1,
    scene: { nodes: { site: { id: 'site', type: 'site' } }, rootNodeIds: ['site'] },
    haConfig: parseHa3dProjectConfig({ version: 1, bindings: [] }),
  }
  const json = new TextEncoder().encode(
    JSON.stringify({ asset: { version: '2.0' }, nodes: [{ name: 'site' }] }),
  )
  const length = Math.ceil(json.length / 4) * 4
  const glb = new ArrayBuffer(20 + length)
  const view = new DataView(glb)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, glb.byteLength, true)
  view.setUint32(12, length, true)
  view.setUint32(16, 0x4e4f534a, true)
  const payload = new Uint8Array(glb, 20)
  payload.fill(32)
  payload.set(json)
  const manifest: PreviewManifest = {
    version: 1,
    compilerVersion: SCENE_COMPILER_VERSION,
    coordinateSystem: { up: 'Y', handedness: 'right', units: 'meters' },
    source: { id: project.id, revision: 3, sha256: '0'.repeat(64) },
    glb: { bytes: glb.byteLength, sha256: bytesToHex(sha256(new Uint8Array(glb))) },
    bounds: { min: [0, 0, 0], max: [1, 1, 1] },
    objects: [{ id: 'site', type: 'site', authoredVisible: true }],
    rooms: [],
    emitters: [],
    warnings: [],
    lighting: { exposure: 1 },
  }
  return { project, manifest, glb }
}

test('valid installed scenes load without conversion or source writes', async () => {
  const f = fixture(),
    before = JSON.stringify(f.project)
  const result = await loadProjectScene(
    f.project,
    async (path) => (path.endsWith('.json') ? Response.json(f.manifest) : new Response(f.glb)),
    new AbortController().signal,
    () => {},
    async () => {
      throw Error('must not compile')
    },
  )
  expect(result.source).toBe('installed')
  expect(result.glb.byteLength).toBe(f.glb.byteLength)
  expect(JSON.stringify(f.project)).toBe(before)
})

test('missing and stale scenes convert automatically using the exact project revision', async () => {
  for (const status of [404, 409]) {
    const f = fixture()
    let calls = 0
    const prepare: PrepareScene = async (project) => {
      calls++
      expect(project).toBe(f.project)
      return { ...f, source: 'converted' }
    }
    expect(
      (
        await loadProjectScene(
          f.project,
          async () => new Response(null, { status }),
          new AbortController().signal,
          () => {},
          prepare,
        )
      ).source,
    ).toBe('converted')
    expect(calls).toBe(1)
  }
})

test('an installed scene from an older compiler is rebuilt without changing the saved project', async () => {
  const f = fixture(),
    before = JSON.stringify(f.project)
  let conversions = 0
  for (const compilerVersion of [undefined, SCENE_COMPILER_VERSION - 1]) {
    const result = await loadProjectScene(
      f.project,
      async () => Response.json({ ...f.manifest, compilerVersion }),
      new AbortController().signal,
      () => {},
      async () => {
        conversions++
        return { ...f, source: 'converted' }
      },
    )
    expect(result.manifest.compilerVersion).toBe(SCENE_COMPILER_VERSION)
    expect(result.source).toBe('converted')
  }
  expect(conversions).toBe(2)
  expect(JSON.stringify(f.project)).toBe(before)
  expect(JSON.parse(sceneCacheKey(f.project))[0]).toBe(SCENE_COMPILER_VERSION)
})

test('authentication and server failures never trigger conversion', async () => {
  for (const status of [401, 403, 503]) {
    const f = fixture()
    let called = false
    await expect(
      loadProjectScene(
        f.project,
        async () => new Response(null, { status }),
        new AbortController().signal,
        () => {},
        async () => {
          called = true
          return { ...f, source: 'converted' }
        },
      ),
    ).rejects.toThrow(String(status))
    expect(called).toBe(false)
  }
})

test('invalid installed scene data is regenerated, while a mismatched conversion is rejected', async () => {
  const f = fixture()
  const result = await loadProjectScene(
    f.project,
    async () => Response.json({}),
    new AbortController().signal,
    () => {},
    async () => ({ ...f, source: 'cached' }),
  )
  expect(result.source).toBe('cached')
  await expect(
    loadProjectScene(
      f.project,
      async () => new Response(null, { status: 404 }),
      new AbortController().signal,
      () => {},
      async () => ({
        ...f,
        manifest: { ...f.manifest, source: { ...f.manifest.source, revision: 2 } },
        source: 'converted',
      }),
    ),
  ).rejects.toThrow('another project or revision')
})

test('switching projects cancels preparation and does not accept the previous result', async () => {
  const f = fixture(),
    controller = new AbortController()
  await expect(
    loadProjectScene(
      f.project,
      async () => new Response(null, { status: 404 }),
      controller.signal,
      () => {},
      async () => {
        controller.abort(new Error('Project switched'))
        return { ...f, source: 'converted' }
      },
    ),
  ).rejects.toThrow('Project switched')
})

test('cache identity separates projects and revisions, and disabled storage is optional', async () => {
  const f = fixture()
  expect(sceneCacheKey(f.project)).not.toBe(sceneCacheKey({ ...f.project, id: 'another-project' }))
  expect(sceneCacheKey(f.project)).not.toBe(sceneCacheKey({ ...f.project, revision: 4 }))
  expect(await readSceneCache(f.project)).toBeNull()
  await writeSceneCache(f.project, f)
})

test('sharing sends the validated pair with authentication and never changes the project', async () => {
  const f = fixture(),
    before = JSON.stringify(f.project)
  const notice = await shareProjectScene(
    f.project,
    f,
    async (path, init) => {
      expect(path).toBe('/api/ha_3d_dashboard/v2-preview/test-project/scene')
      expect(init.method).toBe('POST')
      const body = init.body as FormData
      expect(JSON.parse(await (body.get('manifest') as Blob).text())).toEqual(f.manifest)
      expect(await (body.get('glb') as Blob).arrayBuffer()).toEqual(f.glb)
      return new Response(null, { status: 204 })
    },
    new AbortController().signal,
  )
  expect(notice).toBeUndefined()
  expect(JSON.stringify(f.project)).toBe(before)
})

test('sharing failures leave the prepared scene usable and explain how to retry', async () => {
  const f = fixture()
  for (const status of [403, 409, 413, 503]) {
    const notice = await shareProjectScene(
      f.project,
      f,
      async () => new Response(null, { status }),
      new AbortController().signal,
    )
    expect(notice).toContain(`HTTP ${status}`)
    expect(notice).toContain('Reload V2')
  }
})

test('switching projects cancels sharing and corrupt data is never uploaded', async () => {
  const f = fixture(),
    controller = new AbortController()
  await expect(
    shareProjectScene(
      f.project,
      f,
      async () => {
        controller.abort(Error('Project switched'))
        throw Error('Network aborted')
      },
      controller.signal,
    ),
  ).rejects.toThrow('Project switched')
  await expect(
    shareProjectScene(
      f.project,
      { ...f, glb: new ArrayBuffer(20) },
      async () => {
        throw Error('Must not upload')
      },
      new AbortController().signal,
    ),
  ).rejects.toThrow('hash or size')
})

test('a save during conversion automatically prepares the latest revision', async () => {
  const f = fixture(),
    before = JSON.stringify(f.project)
  let revision = 3
  const prepared: number[] = []
  const result = await loadLatestProjectScene(
    async () => ({ ...f.project, revision }),
    async () => new Response(null, { status: 409 }),
    new AbortController().signal,
    () => {},
    async (project) => {
      prepared.push(project.revision)
      if (revision === 3) revision = 4
      return {
        ...f,
        manifest: { ...f.manifest, source: { ...f.manifest.source, revision: project.revision } },
        source: 'converted',
      }
    },
  )
  expect(prepared).toEqual([3, 4])
  expect(result.project.revision).toBe(4)
  expect(result.manifest.source.revision).toBe(4)
  expect(JSON.stringify(f.project)).toBe(before)
})

test('continuous editing has a bounded retry and preparation errors remain retryable', async () => {
  const f = fixture()
  let revision = 3,
    attempts = 0
  const getProject = async () => ({ ...f.project, revision })
  const missing = async () => new Response(null, { status: 404 })
  await expect(
    loadLatestProjectScene(
      getProject,
      missing,
      new AbortController().signal,
      () => {},
      async (project) => {
        attempts++
        revision++
        return {
          ...f,
          manifest: { ...f.manifest, source: { ...f.manifest.source, revision: project.revision } },
          source: 'converted',
        }
      },
    ),
  ).rejects.toThrow('keeps changing')
  expect(attempts).toBe(3)
  revision = 3
  await expect(
    loadLatestProjectScene(
      getProject,
      missing,
      new AbortController().signal,
      () => {},
      async () => {
        throw Error('Model unavailable')
      },
    ),
  ).rejects.toThrow('Model unavailable')
  expect(
    (
      await loadLatestProjectScene(
        getProject,
        missing,
        new AbortController().signal,
        () => {},
        async () => ({ ...f, source: 'converted' }),
      )
    ).project.revision,
  ).toBe(3)
})

test('late project reads after navigation never open the old scene', async () => {
  const f = fixture(),
    controller = new AbortController()
  let reads = 0
  await expect(
    loadLatestProjectScene(
      async () => {
        if (++reads === 2) controller.abort(Error('Left Dashboard'))
        return f.project
      },
      async (path) => (path.endsWith('.json') ? Response.json(f.manifest) : new Response(f.glb)),
      controller.signal,
      () => {},
    ),
  ).rejects.toThrow('Left Dashboard')
})
