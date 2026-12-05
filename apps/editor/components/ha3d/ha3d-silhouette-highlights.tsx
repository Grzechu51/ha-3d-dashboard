'use client'

import { sceneRegistry } from '@pascal-app/core'
import { SCENE_LAYER, useGraphicsQuality, useViewer } from '@pascal-app/viewer'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { Object3D } from 'three'
import { RendererUtils, type WebGPURenderer } from 'three/webgpu'
import {
  createHa3dObjectMask,
  createHa3dSilhouetteMask,
  getHa3dSilhouetteSize,
  isHa3dHighlightVisible,
} from '../../lib/ha3d/highlight-contour'

type ObjectMask = ReturnType<typeof createHa3dObjectMask>

export function Ha3dSilhouetteHighlights({
  nodeIds,
  selectedNodeId,
}: {
  nodeIds: string[]
  selectedNodeId: string | null
}) {
  const quality = useGraphicsQuality()
  const renderer = useThree((state) => state.gl) as unknown as WebGPURenderer
  const mask = useMemo(createHa3dSilhouetteMask, [])
  const cache = useRef(
    new Map<string, { root: Object3D; revision: number; objectId: number; mask: ObjectMask }>(),
  )
  const failed = useRef(false)
  const rendererState = useRef<ReturnType<typeof RendererUtils.resetRendererState> | undefined>(
    undefined,
  )

  useEffect(
    () => () => {
      for (const entry of cache.current.values()) entry.mask.dispose()
      cache.current.clear()
      mask.dispose()
    },
    [mask],
  )

  useFrame(({ camera, size }) => {
    if (failed.current) return
    const revision = useViewer.getState().geometryRevision
    const active = new Set(nodeIds)
    for (const [id, entry] of cache.current) {
      if (!active.has(id)) {
        entry.mask.dispose()
        cache.current.delete(id)
      }
    }
    let visible = 0
    for (const [index, id] of nodeIds.entries()) {
      const root = sceneRegistry.nodes.get(id)
      let entry = cache.current.get(id)
      if (!root) {
        if (entry) {
          entry.mask.dispose()
          cache.current.delete(id)
        }
        continue
      }
      if (
        !entry ||
        entry.root !== root ||
        entry.revision !== revision ||
        entry.objectId !== index + 1
      ) {
        entry?.mask.dispose()
        const objectMask = createHa3dObjectMask(root, index + 1, id === selectedNodeId)
        entry = { root, revision, objectId: index + 1, mask: objectMask }
        cache.current.set(id, entry)
        for (const { proxy } of objectMask.entries) mask.scene.add(proxy)
      }
      entry.mask.selection.value = id === selectedNodeId ? 1 : 0
      root.updateWorldMatrix(true, true)
      for (const { source, proxy } of entry.mask.entries) {
        proxy.visible = root.layers.isEnabled(SCENE_LAYER) && isHa3dHighlightVisible(source)
        proxy.matrix.copy(source.matrixWorld)
        proxy.matrixWorldNeedsUpdate = true
        if (proxy.visible) visible++
      }
    }
    mask.quad.visible = visible > 0 && size.width > 0 && size.height > 0
    if (!mask.quad.visible) return
    const [width, height] = getHa3dSilhouetteSize(
      size.width,
      size.height,
      renderer.getPixelRatio(),
      quality?.silhouetteMaxEdge ?? 1536,
    )
    mask.target.setSize(width, height)
    mask.coverage.setSize(width, height)
    mask.pixel.value.set(1 / size.width, 1 / size.height)
    rendererState.current ??= RendererUtils.saveRendererState(renderer)
    RendererUtils.resetRendererState(renderer, rendererState.current)
    const previousMask = camera.layers.mask
    try {
      camera.layers.set(SCENE_LAYER)
      renderer.autoClear = true
      renderer.setClearColor(0, 0)
      renderer.setRenderTarget(mask.target)
      renderer.render(mask.scene, camera)
      renderer.setRenderTarget(mask.coverage)
      mask.coverageQuad.render(renderer)
    } catch (error) {
      mask.quad.visible = false
      failed.current = true
      console.error('[ha3d] silhouette mask failed', error)
    } finally {
      camera.layers.mask = previousMask
      RendererUtils.restoreRendererState(renderer, rendererState.current)
    }
  }, 0.5)

  return <primitive object={mask.quad} />
}
