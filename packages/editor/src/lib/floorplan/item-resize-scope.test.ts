import { expect, test } from 'bun:test'
import { floorplanAffordanceReshapeScope } from '../../components/editor-2d/renderers/floorplan-registry-layer'
import { RESIZE_HANDLE_DRAG_LABEL } from '../contextual-help'

test('item plan resize owns the same interaction scope as a 3D resize', () => {
  expect(floorplanAffordanceReshapeScope('item-resize', 'item_test', {})).toEqual({
    kind: 'handle-drag',
    nodeId: 'item_test',
    handle: RESIZE_HANDLE_DRAG_LABEL,
  })
  expect(floorplanAffordanceReshapeScope('column-resize', 'column_test', {})).toBeNull()
})
