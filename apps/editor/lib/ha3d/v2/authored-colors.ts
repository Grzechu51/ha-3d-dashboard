export function authoredColorObjects(nodes: unknown): Set<string> {
  if (!nodes || typeof nodes !== 'object' || Array.isArray(nodes)) return new Set()
  return new Set(
    Object.entries(nodes)
      .filter(([, raw]) => {
        if (!raw || typeof raw !== 'object') return false
        const node = raw as {
          slots?: Record<string, unknown>
          material?: unknown
          materialPreset?: unknown
        }
        return (
          !!node.material || !!node.materialPreset || Object.values(node.slots ?? {}).some(Boolean)
        )
      })
      .map(([id]) => id),
  )
}

export function usesAuthoredSurfaceTexture(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false
  const node = raw as { type?: string; fillToTerrain?: boolean; slots?: Record<string, unknown> }
  const material = node.slots?.surface
  return (
    node.type === 'slab' &&
    typeof material === 'string' &&
    (material.startsWith('library:ha3d-') ||
      (node.fillToTerrain === true &&
        (material.startsWith('library:') || material.startsWith('scene:'))))
  )
}

export function authoredTextureObjects(nodes: unknown): Set<string> {
  if (!nodes || typeof nodes !== 'object' || Array.isArray(nodes)) return new Set()
  return new Set(
    Object.entries(nodes).flatMap(([id, node]) => (usesAuthoredSurfaceTexture(node) ? [id] : [])),
  )
}
