import { useViewer } from '@pascal-app/viewer'
import useEditor, { selectDefaultBuildingAndLevel } from '../store/use-editor'
import type { CreatableMeasurementKind } from './measurement-kind'

export function activateZoneTool() {
  const editor = useEditor.getState()
  selectDefaultBuildingAndLevel()
  editor.armToolMode({ mode: 'build', tool: 'zone' })
}

export function activateMeasurementTool(kind: CreatableMeasurementKind | 'smart') {
  const editor = useEditor.getState()
  selectDefaultBuildingAndLevel()
  editor.setPhase('structure')
  editor.setStructureLayer('elements')
  if (kind !== 'smart') editor.setLastMeasurementKind(kind)
  editor.setToolDefaults('measurement', { kind })
  useViewer.getState().setShowMeasurements(true)
  editor.armToolMode({ mode: 'build', tool: 'measurement' })
}
