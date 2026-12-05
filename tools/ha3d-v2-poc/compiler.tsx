import { type AnyNode, type AnyNodeDefinition, nodeRegistry, registerNode, useScene } from '@pascal-app/core'
import { builtinPlugin } from '@pascal-app/nodes'
import { Viewer, useViewer } from '@pascal-app/viewer'
import { useThree } from '@react-three/fiber'
import { createElement, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { createExportTextureUtils } from '../../packages/editor/src/lib/export-texture-utils'
import { nextFrames, preparePortableSceneFromViewer, serializePreparedSceneToGlb } from '../../packages/editor/src/lib/glb-export'
import { importProject } from '../../apps/editor/lib/ha3d/v2/compiler-project'
import { buildManifest, completeExportNormals, completeExportTextureCoordinates, stripEditorProxies, validatePreparedGeometry } from '../../apps/editor/lib/ha3d/v2/compiler-scene'

for (const definition of builtinPlugin.nodes ?? []) {
  if (!nodeRegistry.has(definition.kind)) registerNode(definition as AnyNodeDefinition)
}
const text = await (await fetch('/input/project.json')).text()
const project = importProject(JSON.parse(text))
const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (byte) => byte.toString(16).padStart(2, '0')).join('')
useScene.getState().setScene(project.graph.nodes as Record<string, AnyNode>, project.graph.rootNodeIds as any, {
  materials: project.graph.materials, collections: project.graph.collections, installedPlugins: project.graph.installedPlugins,
  hasExplicitPluginInstallState: project.graph.installedPlugins !== undefined,
})
useViewer.setState({ wallMode: 'up', levelMode: 'stacked', showGrid: false, showGuides: false, textures: true, shading: 'rendered', cameraMode: 'perspective', selection: { selectedIds: [], hoveredId: null, levelId: null } } as any)
let scene: ReturnType<typeof useThree>['scene'] | undefined
function Capture() {
  scene = useThree((state) => state.scene)
  useEffect(() => { (window as any).pocCompilerMounted = true }, [])
  return null
}
let running = false
async function compile() {
  if (running) throw new Error('Compiler already running')
  running = true
  const utilities = createExportTextureUtils()
  let prepared: Awaited<ReturnType<typeof preparePortableSceneFromViewer>> | undefined
  try {
    useViewer.getState().setExporting(true)
    await nextFrames()
    const root = scene?.getObjectByName('scene-renderer')
    if (!root) throw new Error('Scene not ready')
    prepared = await preparePortableSceneFromViewer(root, useScene.getState().nodes, {
      textures: 'embed', purpose: 'portable', onlyVisible: false, animations: 'keep', textureUtils: utilities,
    })
    const editorProxiesRemoved = stripEditorProxies(prepared.scene)
    const generatedNormals = completeExportNormals(prepared.scene)
    const textureCoordinateFallbacks = completeExportTextureCoordinates(prepared.scene)
    const manifest = buildManifest(prepared.scene, project, hash)
    const geometry = validatePreparedGeometry(prepared.scene)
    const expected = Object.values(project.graph.nodes as Record<string, any>).filter((node) => !['guide', 'scan', 'measurement', 'construction-dimension'].includes(node.type))
    const exported = new Set(manifest.objects.map((object) => object.id))
    const missing = expected.filter((node) => !exported.has(node.id))
    if (missing.length) throw new Error(`Missing exported nodes: ${missing.map((node) => node.id).join(', ')}`)
    const glb = await serializePreparedSceneToGlb(prepared, { textures: 'embed', onlyVisible: false, textureUtils: utilities })
    const glbHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', glb)), (byte) => byte.toString(16).padStart(2, '0')).join('')
    Object.assign(manifest, { geometry, editorProxiesRemoved, generatedNormals, textureCoordinateFallbacks, glb: { file: 'scene.glb', sha256: glbHash, bytes: glb.byteLength }, exportWarnings: prepared.warnings })
    for (const [path, body] of [['scene.glb', glb], ['manifest.json', JSON.stringify(manifest, null, 2)]] as const) {
      const response = await fetch(`/output/${path}`, { method: 'PUT', body })
      if (!response.ok) throw new Error(`Cannot save ${path}`)
    }
    ;(window as any).pocCompileResult = manifest
    document.querySelector('#status')!.textContent = `Compiled ${geometry.meshes} meshes / ${geometry.triangles} triangles / ${manifest.emitters.length} real emitters`
    return manifest
  } finally {
    prepared?.dispose()
    await utilities.dispose()
    useViewer.getState().setExporting(false)
    running = false
  }
}
;(window as any).pocCompile = compile
createRoot(document.querySelector('#root')!).render(createElement(Viewer, {
  disablePostFx: true, defaultRender: { shading: 'rendered', textures: true }, selectionManager: 'custom', sceneReadyKey: hash,
  sceneReadyMaxWaitMs: 120_000,
  onSceneReadyChange: (ready: boolean) => { if (ready) document.querySelector('#status')!.textContent = 'Geometry ready â€” Compile' },
  onRenderError: (error: unknown) => { console.error(error); document.querySelector('#status')!.textContent = String(error) },
}, createElement(Capture)))
document.querySelector('#compile')!.addEventListener('click', () => { void compile().catch((error) => { console.error(error); document.querySelector('#status')!.textContent = String(error) }) })
