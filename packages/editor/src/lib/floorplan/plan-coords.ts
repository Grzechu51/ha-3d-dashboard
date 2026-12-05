import type { FloorplanAffordancePoint } from '@pascal-app/core'

let cachedScene: SVGGElement | null = null

function findScene(root: Document | ShadowRoot): SVGGElement | null {
  const direct = root.querySelector<SVGGElement>('g[data-floorplan-scene]')
  if (direct) return direct
  for (const element of root.querySelectorAll('*')) {
    if (!element.shadowRoot) continue
    const nested = findScene(element.shadowRoot)
    if (nested) return nested
  }
  return null
}

/**
 * Convert client (screen) coordinates into floor-plan plan coordinates via
 * the mounted floor-plan scene `<g>`'s screen CTM. The scene `<g>` maps plan
 * X/Z directly to SVG x/y (Z stored as the Y axis on screen — same convention
 * as `toSvgPlanPoint`), so the returned point is in the same level-frame
 * meters node placements use. Null when no floor plan is mounted.
 */
export function clientToPlan(clientX: number, clientY: number): FloorplanAffordancePoint | null {
  const target = cachedScene?.isConnected ? cachedScene : findScene(document)
  cachedScene = target
  const svg = target?.ownerSVGElement
  if (!(svg && target)) return null
  const ctm = target.getScreenCTM()
  if (!ctm) return null
  const point = svg.createSVGPoint()
  point.x = clientX
  point.y = clientY
  const transformed = point.matrixTransform(ctm.inverse())
  return [transformed.x, transformed.y]
}
