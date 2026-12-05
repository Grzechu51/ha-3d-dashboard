import { expect, test } from 'bun:test'
import { BuildingNode, LevelNode, SlabNode, sceneRegistry, useScene } from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'
import { type RootState, useThree } from '@react-three/fiber'
import { act, create } from '@react-three/test-renderer'
import { BoxGeometry, Mesh, MeshBasicMaterial } from 'three'
import { Ha3dCameraFraming } from './ha3d-dashboard-camera'

test('viewport/menu and level changes do not replay an applied preset; a new request does', async () => {
  const previousScene = useScene.getState()
  const previousViewer = useViewer.getState()
  const building = BuildingNode.parse({ id: 'building_camera' })
  const level = LevelNode.parse({ id: 'level_camera', parentId: building.id })
  const slab = SlabNode.parse({
    id: 'slab_camera',
    parentId: level.id,
    polygon: [
      [0, 0],
      [8, 0],
      [8, 4],
      [0, 4],
    ],
  })
  const geometry = new BoxGeometry(8, 1, 4)
  const material = new MeshBasicMaterial()
  sceneRegistry.nodes.set(slab.id, new Mesh(geometry, material))
  useScene.setState({ nodes: { [building.id]: building, [level.id]: level, [slab.id]: slab } })
  useViewer.setState({
    levelMode: 'stacked',
    selection: { ...previousViewer.selection, levelId: null },
  })
  let root: RootState | undefined
  let calls = 0
  const controls = {
    maxDistance: 250,
    setLookAt: () => {
      calls++
      return Promise.resolve()
    },
  }
  function Probe() {
    root = useThree()
    return null
  }
  const request = { id: 1, preset: 'fit' } as const
  const renderer = await create(<Probe />)
  try {
    await act(async () => root!.set({ controls: controls as never }))
    await renderer.update(
      <>
        <Probe />
        <Ha3dCameraFraming request={request} />
      </>,
    )
    expect(calls).toBe(1)
    await act(async () => {
      root!.setSize(640, 768)
      useViewer.getState().setLevelMode('solo')
      useViewer.getState().setSelection({ levelId: level.id })
    })
    expect(calls).toBe(1)
    await act(async () => root!.setSize(1024, 768))
    expect(calls).toBe(1)
    await renderer.update(
      <>
        <Probe />
        <Ha3dCameraFraming request={{ id: 2, preset: 'top' }} />
      </>,
    )
    expect(calls).toBe(2)
  } finally {
    await renderer.unmount()
    sceneRegistry.nodes.delete(slab.id)
    useScene.setState(previousScene, true)
    useViewer.setState(previousViewer, true)
    geometry.dispose()
    material.dispose()
  }
})
