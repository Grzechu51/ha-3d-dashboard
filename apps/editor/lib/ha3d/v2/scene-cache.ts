import type { Ha3dStoredProject } from '../project-api'
import {
  type PreviewManifest,
  SCENE_COMPILER_VERSION,
  validateGlb,
  validateManifest,
} from './artifact'

export type PreparedScene = { manifest: PreviewManifest; glb: ArrayBuffer }

export function sceneCacheKey(project: Pick<Ha3dStoredProject, 'id' | 'revision'>) {
  return JSON.stringify([SCENE_COMPILER_VERSION, project.id, project.revision])
}

async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('ha3d-v2-scenes', 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('scenes', { keyPath: 'key' })
      store.createIndex('projectId', 'projectId')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(Error('Scene cache is busy'))
  })
}

export async function readSceneCache(project: Ha3dStoredProject): Promise<PreparedScene | null> {
  let db: IDBDatabase | undefined
  try {
    db = await database()
    const cached = await new Promise<PreparedScene | undefined>((resolve, reject) => {
      const request = db!.transaction('scenes').objectStore('scenes').get(sceneCacheKey(project))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    if (!cached) return null
    validateManifest(cached.manifest, project)
    validateGlb(cached.glb, cached.manifest)
    return { manifest: cached.manifest, glb: cached.glb }
  } catch {
    return null
  } finally {
    db?.close()
  }
}

export async function writeSceneCache(project: Ha3dStoredProject, scene: PreparedScene) {
  let db: IDBDatabase | undefined
  try {
    db = await database()
    await new Promise<void>((resolve, reject) => {
      const transaction = db!.transaction('scenes', 'readwrite')
      const store = transaction.objectStore('scenes')
      const key = sceneCacheKey(project)
      store.put({ ...scene, key, projectId: project.id })
      const request = store.index('projectId').openKeyCursor(IDBKeyRange.only(project.id))
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) return
        if (cursor.primaryKey !== key) store.delete(cursor.primaryKey)
        cursor.continue()
      }
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } catch {
    // A full or disabled browser cache must not prevent opening the generated scene.
  } finally {
    db?.close()
  }
}
