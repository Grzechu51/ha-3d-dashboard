import { expect, test } from 'bun:test'
import { sceneRegistry } from '@pascal-app/core'
import { useItemLightPool } from '@pascal-app/viewer'
import { useThree } from '@react-three/fiber'
import { create } from '@react-three/test-renderer'
import { BoxGeometry, DirectionalLight, Mesh, Texture } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { Ha3dRenderingDiagnostics } from './ha3d-rendering-diagnostics'

test('rendering diagnostics require opt-in, export selected geometry and clean up on unmount', async () => {
  const originalWindow = globalThis.window
  const target = {
    location: { search: '' },
    ha3dRenderingDebug: undefined,
  } as unknown as Window & {
    ha3dRenderingDebug?: (wallId?: string) => any
    ha3dRenderingControl?: (
      command:
        | 'sun-shadows'
        | 'sky-shadows'
        | 'flat-materials'
        | 'natural-shadow-offsets'
        | 'natural-shadow-filter',
      enabled: boolean,
    ) => void
  }
  globalThis.window = target
  const id = 'wall_diagnostics' as const
  const mesh = new Mesh(new BoxGeometry(12, 2.7, 0.2), new MeshStandardNodeMaterial())
  mesh.castShadow = true
  const sun = new DirectionalLight()
  const sky = new DirectionalLight()
  sun.castShadow = sky.castShadow = true
  sun.shadow.bias = -0.0001
  sun.shadow.normalBias = 0.015
  sun.shadow.radius = 2
  mesh.geometry.userData = { token: 'private-test-token' }
  const texture = new Texture()
  texture.name = 'https://private-test-host/?token=private-test-token'
  mesh.material.map = texture
  sceneRegistry.nodes.set(id, mesh)
  sceneRegistry.byType.wall.add(id)
  useItemLightPool.getState().register({
    key: 'diagnostic-source',
    nodeId: id,
    color: '#ffffff',
    distance: 10,
    getIntensity: () => 1,
    isEligible: () => true,
    getWorldPosition: (out) => {
      out.set(0, 3, 0)
      return true
    },
  })
  let renderer: Awaited<ReturnType<typeof create>> | undefined
  function Fixture() {
    const gl = useThree((state) => state.gl)
    gl.domElement.getRootNode = () =>
      ({
        host: {
          dataset: {
            ha3dVersion: 'configured',
            ha3dFrontendVersion: 'executed',
            ha3dBuildId: 'content-id',
          },
        },
        querySelectorAll: () => [
          {
            src: 'https://private-test-host/icons/wall.webp?token=private-test-token',
            currentSrc: '',
            complete: true,
            naturalWidth: 500,
            naturalHeight: 500,
          },
        ],
      }) as unknown as Node
    return (
      <>
        <primitive object={sun} />
        <primitive object={sky} />
        <primitive object={mesh} />
        <Ha3dRenderingDiagnostics />
      </>
    )
  }
  try {
    renderer = await create(<Fixture />)
    expect(target.ha3dRenderingDebug).toBeUndefined()
    await renderer.unmount()
    target.location.search = '?ha3dRenderingDebug=1'
    renderer = await create(<Fixture />)
    expect(typeof target.ha3dRenderingDebug).toBe('function')
    expect(target.ha3dRenderingDebug!().walls[0].meshes[0].geometry).toBeUndefined()
    const snapshot = target.ha3dRenderingDebug!(id)
    expect(snapshot.frontend).toEqual({
      configuredVersion: 'configured',
      executedVersion: 'executed',
      buildId: 'content-id',
    })
    expect(snapshot.icons).toEqual([
      { path: '/icons/wall.webp', complete: true, width: 500, height: 500 },
    ])
    expect(snapshot.walls[0].meshes[0].geometry.type).toBe('BufferGeometry')
    expect(snapshot.walls[0].meshes[0].geometry.data.attributes.position.array).toHaveLength(72)
    expect(snapshot.walls[0].meshes[0].materials[0].map).toBe(true)
    expect(
      snapshot.sources.find((source: { key: string }) => source.key === 'diagnostic-source').below
        .nodeId,
    ).toBe(id)
    target.ha3dRenderingControl!('sun-shadows', false)
    expect(sun.castShadow).toBe(false)
    expect(sky.castShadow).toBe(true)
    target.ha3dRenderingControl!('natural-shadow-offsets', false)
    expect(sun.shadow.bias).toBe(0)
    expect(sun.shadow.normalBias).toBe(0)
    target.ha3dRenderingControl!('natural-shadow-offsets', true)
    expect(sun.shadow.normalBias).toBe(0.015)
    target.ha3dRenderingControl!('natural-shadow-filter', false)
    expect(sun.shadow.radius).toBe(0)
    target.ha3dRenderingControl!('flat-materials', true)
    expect(mesh.material.map).toBeNull()
    target.ha3dRenderingControl!('flat-materials', false)
    expect(mesh.material.map).toBe(texture)
    expect(() => JSON.stringify(snapshot)).not.toThrow()
    expect(JSON.stringify(snapshot)).not.toContain('private-test')
    await renderer.unmount()
    renderer = undefined
    expect(target.ha3dRenderingDebug).toBeUndefined()
    expect(target.ha3dRenderingControl).toBeUndefined()
    expect(sun.castShadow).toBe(true)
    expect(sun.shadow.radius).toBe(2)
    expect(sun.shadow.bias).toBe(-0.0001)
  } finally {
    await renderer?.unmount()
    sceneRegistry.nodes.delete(id)
    sceneRegistry.byType.wall.delete(id)
    useItemLightPool.getState().unregister('diagnostic-source')
    mesh.geometry.dispose()
    mesh.material.dispose()
    texture.dispose()
    if (originalWindow === undefined) Reflect.deleteProperty(globalThis, 'window')
    else globalThis.window = originalWindow
  }
})
