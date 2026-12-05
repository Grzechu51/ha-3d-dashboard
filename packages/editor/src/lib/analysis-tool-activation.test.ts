import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { BuildingNode, clearSceneHistory, LevelNode, SiteNode, useScene } from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'
import useEditor from '../store/use-editor'
import { commitMeasurementDraft, useMeasurementDraft } from '../store/use-measurement-draft'
import { activateMeasurementTool, activateZoneTool } from './analysis-tool-activation'

const level = LevelNode.parse({
  id: 'level_analysis',
  level: 0,
  parentId: 'building_analysis',
  children: [],
})
const building = BuildingNode.parse({
  id: 'building_analysis',
  parentId: 'site_analysis',
  children: [level.id],
})
const site = SiteNode.parse({ id: 'site_analysis', children: [building.id] })
let originalScene: ReturnType<typeof useScene.getState>
let originalViewer: ReturnType<typeof useViewer.getState>
let originalEditor: ReturnType<typeof useEditor.getState>
let originalDraft: ReturnType<typeof useMeasurementDraft.getState>

beforeEach(() => {
  originalScene = useScene.getState()
  originalViewer = useViewer.getState()
  originalEditor = useEditor.getState()
  originalDraft = useMeasurementDraft.getState()
  useScene.setState({
    nodes: { [site.id]: site, [building.id]: building, [level.id]: level },
    rootNodeIds: [site.id],
    readOnly: false,
    dirtyNodes: new Set(),
  } as never)
  useViewer.getState().resetSelection()
  useViewer.getState().setShowMeasurements(false)
  useEditor.getState().armToolMode({ mode: 'select' })
  useMeasurementDraft.getState().reset()
})

afterEach(() => {
  useScene.setState(originalScene, true)
  useViewer.setState(originalViewer, true)
  useEditor.setState(originalEditor, true)
  useMeasurementDraft.setState(originalDraft, true)
  clearSceneHistory()
})

describe('analysis tools from an HA editor with no selected level', () => {
  test('Zone selects a valid context even when the phase is already structure', () => {
    useEditor.getState().setPhase('structure')
    useViewer.getState().resetSelection()
    activateZoneTool()
    expect(useViewer.getState().selection.levelId).toBe(level.id)
    expect(useViewer.getState().selection.buildingId).toBe(building.id)
    expect(useEditor.getState().toolMode).toEqual({ mode: 'build', tool: 'zone' })
    expect(useEditor.getState().structureLayer).toBe('zones')
  })
  test('Distance replaces Zone and reveals a real 3-4-5 measurement', () => {
    activateZoneTool()
    activateMeasurementTool('distance')
    expect(useEditor.getState().toolMode).toEqual({ mode: 'build', tool: 'measurement' })
    expect(useEditor.getState().structureLayer).toBe('elements')
    expect(useViewer.getState().showMeasurements).toBe(true)
    const draft = useMeasurementDraft.getState()
    draft.setKind('distance')
    draft.addPoint('3d', [0, 0, 0])
    draft.addPoint('3d', [3, 0, 4])
    const id = commitMeasurementDraft('3d')
    expect(id).not.toBeNull()
    const node = id ? useScene.getState().nodes[id] : null
    expect(node?.type).toBe('measurement')
    if (node?.type === 'measurement')
      expect(node.measurement).toEqual({
        kind: 'distance',
        points: [
          [0, 0, 0],
          [3, 0, 4],
        ],
      })
    useEditor.getState().armToolMode({ mode: 'select' })
    expect(useEditor.getState().tool).toBeNull()
  })
  test('Smart keeps the last explicit measurement kind', () => {
    activateMeasurementTool('angle')
    activateMeasurementTool('smart')
    expect(useEditor.getState().lastMeasurementKind).toBe('angle')
    expect(useEditor.getState().toolDefaults.measurement?.kind).toBe('smart')
  })
  test('keeps the selected upper floor when switching tools', () => {
    const upper = LevelNode.parse({ level: 1, parentId: building.id, children: [] })
    useScene.setState({
      nodes: {
        ...useScene.getState().nodes,
        [upper.id]: upper,
        [building.id]: { ...building, children: [level.id, upper.id] },
      },
    })
    useViewer.getState().setSelection({ buildingId: building.id, levelId: upper.id })
    activateZoneTool()
    activateMeasurementTool('distance')
    expect(useViewer.getState().selection.levelId).toBe(upper.id)
  })
})
