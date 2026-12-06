import { sha256 } from '@noble/hashes/sha256'
import { bytesToHex } from '@noble/hashes/utils'
import {
  type AnyNode,
  type AnyNodeDefinition,
  type AnyNodeId,
  nodeRegistry,
  registerNode,
  sceneRegistry,
  useScene,
} from '@pascal-app/core'
import { builtinPlugin } from '@pascal-app/nodes'
import { useViewer, Viewer } from '@pascal-app/viewer'
import { useThree } from '@react-three/fiber'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Scene } from 'three'
import { createExportTextureUtils } from '../../../packages/editor/src/lib/export-texture-utils'
import {
  nextFrames,
  preparePortableSceneFromViewer,
  serializePreparedSceneToGlb,
} from '../../../packages/editor/src/lib/glb-export'
import { withCurrentAquariumModels } from '../lib/ha3d/aquarium'
import { importProject } from '../lib/ha3d/v2/compiler-project'
import {
  buildManifest,
  completeExportNormals,
  completeExportTextureCoordinates,
  prepareCoverWidths,
  stripEditorProxies,
  validatePreparedGeometry,
} from '../lib/ha3d/v2/compiler-scene'
import { appendGateContactClips } from '../lib/ha3d/v2/gate-contact-clip'
import { appendWindowTiltClips } from '../lib/ha3d/v2/window-contact-clips'

async function compile(raw: unknown, port: MessagePort) {
  const progress = (message: string) => port.postMessage({ type: 'progress', message })
  for (const definition of builtinPlugin.nodes ?? []) {
    if (!nodeRegistry.has(definition.kind)) registerNode(definition as AnyNodeDefinition)
  }
  const project = importProject(raw)
  const projectNodes = withCurrentAquariumModels(project.graph.nodes as Record<AnyNodeId, AnyNode>)
  const bytes = new TextEncoder().encode(JSON.stringify(raw))
  const sourceHash = bytesToHex(sha256(bytes))
  useScene.getState().setScene(projectNodes, project.graph.rootNodeIds as AnyNodeId[], {
    materials: project.graph.materials,
    collections: project.graph.collections,
    installedPlugins: project.graph.installedPlugins,
    hasExplicitPluginInstallState: project.graph.installedPlugins !== undefined,
  })
  useViewer.setState({
    wallMode: 'up',
    levelMode: 'stacked',
    showGrid: false,
    showGuides: false,
    textures: true,
    shading: 'rendered',
    cameraMode: 'perspective',
    hoveredId: null,
    selection: {
      ...useViewer.getState().selection,
      selectedIds: [],
      levelId: null,
    },
  })
  let scene: Scene | undefined
  function Capture() {
    scene = useThree((state) => state.scene)
    return null
  }
  const container = document.createElement('div')
  container.style.cssText = 'width:100%;height:100%'
  document.body.append(container)
  const root = createRoot(container)
  const utilities = createExportTextureUtils()
  let prepared: Awaited<ReturnType<typeof preparePortableSceneFromViewer>> | undefined
  try {
    progress('Preparing project geometry…')
    await new Promise<void>((resolve, reject) => {
      root.render(
        createElement(
          Viewer,
          {
            disablePostFx: true,
            defaultRender: { shading: 'rendered', textures: true },
            selectionManager: 'custom',
            sceneReadyKey: sourceHash,
            sceneReadyMaxWaitMs: 120_000,
            onSceneReadyChange: (ready: boolean) => {
              if (ready) resolve()
            },
            onRenderError: reject,
          },
          createElement(Capture),
        ),
      )
    })
    useViewer.getState().setExporting(true)
    await nextFrames()
    const source = scene?.getObjectByName('scene-renderer')
    if (!source) throw Error('Project geometry is not ready')
    const { itemLoadFailures } = useViewer.getState()
    const unavailable = Object.values(useScene.getState().nodes).filter(
      (node) =>
        node.type === 'item' &&
        node.asset.src.startsWith('asset://') &&
        (Object.hasOwn(itemLoadFailures, node.id) ||
          sceneRegistry.nodes.get(node.id)?.userData.itemModelSettled !== true),
    )
    if (unavailable.length) {
      throw Error(
        `Imported GLB unavailable: ${unavailable.map((node) => node.name ?? node.id).join(', ')}. Prepare the scene in the browser that imported the file.`,
      )
    }
    progress('Converting geometry, materials and models for V2…')
    prepareCoverWidths(source, project)
    prepared = await preparePortableSceneFromViewer(source, useScene.getState().nodes, {
      textures: 'embed',
      purpose: 'portable',
      onlyVisible: false,
      animations: 'keep',
      textureUtils: utilities,
    })
    appendWindowTiltClips(prepared, useScene.getState().nodes)
    appendGateContactClips(prepared, useScene.getState().nodes)
    const editorProxiesRemoved = stripEditorProxies(prepared.scene)
    const generatedNormals = completeExportNormals(prepared.scene)
    const textureCoordinateFallbacks = completeExportTextureCoordinates(prepared.scene)
    const manifest = buildManifest(prepared.scene, project, sourceHash)
    const geometry = validatePreparedGeometry(prepared.scene)
    const exported = new Set(manifest.objects.map((object) => object.id))
    const excluded = new Set(['guide', 'scan', 'measurement', 'construction-dimension'])
    const missing = Object.values(projectNodes).filter(
      (node) => !excluded.has(node.type) && !exported.has(node.id),
    )
    if (missing.length)
      throw Error(`Missing exported nodes: ${missing.map((node) => node.id).join(', ')}`)
    progress('Packing the V2 scene…')
    const glb = await serializePreparedSceneToGlb(prepared, {
      textures: 'embed',
      onlyVisible: false,
      textureUtils: utilities,
    })
    const glbHash = bytesToHex(sha256(new Uint8Array(glb)))
    Object.assign(manifest, {
      geometry,
      editorProxiesRemoved,
      generatedNormals,
      textureCoordinateFallbacks,
      glb: { file: 'scene.glb', sha256: glbHash, bytes: glb.byteLength },
      exportWarnings: prepared.warnings,
    })
    return { manifest, glb }
  } finally {
    prepared?.dispose()
    await utilities.dispose()
    useViewer.getState().setExporting(false)
    root.unmount()
  }
}

async function acceptCompilation(event: MessageEvent) {
  if (event.source !== window.parent || event.origin !== location.origin) return
  if (event.data?.type !== 'ha3d-compile-scene' || !event.ports[0]) return
  window.removeEventListener('message', acceptCompilation)
  const port = event.ports[0]
  try {
    const result = await compile(event.data.project, port)
    port.postMessage({ type: 'complete', ...result }, [result.glb])
  } catch (cause) {
    port.postMessage({
      type: 'error',
      message: cause instanceof Error ? cause.message : String(cause),
    })
  } finally {
    port.close()
  }
}
window.addEventListener('message', acceptCompilation)
window.parent.postMessage({ type: 'ha3d-scene-compiler-ready' }, location.origin)
