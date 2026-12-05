'use client'

import { useViewer } from '@pascal-app/viewer'
import useEditor from '../../../store/use-editor'

const measurementInstructions = {
  distance: 'Click two surface points, then Enter to finish the distance measurement.',
  angle: 'Click three points; the second is the angle vertex. Enter finishes the measurement.',
  area: 'Click polygon corners, then the first point or Enter to finish.',
  perimeter: 'Click polygon corners, then the first point or Enter to finish.',
  volume: 'Draw the base, finish it, then set the extrusion height.',
  smart: 'Hover over a surface to inspect it; click to pin the result.',
} as const

export function AnalysisToolHint() {
  const mode = useEditor((state) => state.mode)
  const tool = useEditor((state) => state.tool)
  const kind = useEditor((state) => state.toolDefaults.measurement?.kind ?? 'distance')
  const levelId = useViewer((state) => state.selection.levelId)
  if (mode !== 'build' || (tool !== 'zone' && tool !== 'measurement')) return null
  const instruction = !levelId
    ? 'Select or add a level before drawing.'
    : tool === 'zone'
      ? 'Click polygon corners, then the first point or double-click to close. Esc cancels.'
      : `${measurementInstructions[kind as keyof typeof measurementInstructions] ?? measurementInstructions.distance} Esc finishes a valid draft or clears an incomplete draft.`
  return (
    <div
      className="pointer-events-auto absolute right-0 bottom-full left-0 mb-2 flex items-center gap-2 rounded-xl border border-border/50 bg-background/95 px-3 py-2 text-xs shadow-lg"
      role="status"
    >
      <p className="min-w-0 flex-1 text-muted-foreground">
        <strong className="text-foreground">{tool === 'zone' ? 'Zone' : 'Measure'}: </strong>
        {instruction}
      </p>
      <button
        className="h-8 shrink-0 rounded-lg px-2 text-foreground hover:bg-accent"
        onClick={() => {
          const editor = useEditor.getState()
          editor.armToolMode({ mode: 'select' })
          if (editor.structureLayer === 'zones') editor.setStructureLayer('elements')
        }}
        type="button"
      >
        Cancel
      </button>
    </div>
  )
}
