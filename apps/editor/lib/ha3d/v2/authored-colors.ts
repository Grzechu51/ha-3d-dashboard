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
