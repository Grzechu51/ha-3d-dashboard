import { validateBuildJson } from '@pascal-app/core'
import { parseHa3dProjectConfig } from '../project-config'

export function importProject(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Expected project JSON')
  const document = structuredClone(raw) as Record<string, any>
  const stored = 'schema_version' in document
  if (stored && document.schema_version !== 1) throw new Error('Unsupported project version')
  const graph = stored ? document.scene : document
  const validation = validateBuildJson(graph)
  if (!validation.ok || !validation.parsed) {
    throw new Error(validation.errors.map((issue) => issue.message).join('\n'))
  }
  if (validation.schemaIssueCount) {
    throw new Error(`Invalid node schemas: ${JSON.stringify(validation.schemaIssues)}`)
  }
  if (Object.keys(validation.parsed.nodes).length !== Object.keys(graph.nodes).length) {
    throw new Error('Import would remove geometry; repair the export before comparing engines')
  }
  const config = stored
    ? parseHa3dProjectConfig(document.ha_config)
    : parseHa3dProjectConfig({ version: 1, bindings: [] })
  const missingBindings = config.bindings.filter((binding) => !graph.nodes[binding.nodeId])
  return {
    graph: validation.parsed,
    config,
    identity: {
      id: document.id ?? null,
      name: document.name ?? 'Pascal export',
      revision: document.revision ?? null,
    },
    warnings: [
      ...validation.warnings.map((issue) => issue.message),
      ...missingBindings.map(
        (binding) => `Missing binding target ${binding.nodeId}: ${binding.entityId}`,
      ),
      ...(!stored
        ? [
            'Pascal JSON does not contain HA bindings; a full stored-project export is required for HA replay',
          ]
        : []),
    ],
    missingBindings,
  }
}
