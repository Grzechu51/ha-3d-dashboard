import * as pc from 'playcanvas'
import type { PreviewManifest, Vec3Tuple } from './artifact'

export class PreviewLevels {
  private owners = new Map<string, string | null>()
  private levelIds: Set<string>
  private entries: { component: pc.RenderComponent; objectId: string; enabled: boolean }[] = []
  private current: string | null = null
  private visible: Set<string>

  constructor(
    root: pc.Entity,
    private manifest: PreviewManifest,
  ) {
    const objects = new Map(manifest.objects.map((object) => [object.id, object]))
    this.levelIds = new Set(manifest.objects.filter((o) => o.type === 'level').map((o) => o.id))
    for (const object of manifest.objects) {
      let node: typeof object | undefined = object
      const visited = new Set<string>()
      while (node && !visited.has(node.id) && node.type !== 'level') {
        visited.add(node.id)
        node = node.parentId ? objects.get(node.parentId) : undefined
      }
      this.owners.set(object.id, node?.type === 'level' ? node.id : null)
    }
    this.visible = new Set(objects.keys())
    for (const component of root.findComponents('render') as pc.RenderComponent[]) {
      let owner: pc.GraphNode | null = component.entity
      while (owner && !objects.has(owner.name)) owner = owner.parent
      if (owner) this.entries.push({ component, objectId: owner.name, enabled: component.enabled })
    }
  }

  select(id: string | null) {
    this.current = id && this.levelIds.has(id) ? id : null
    this.visible = new Set(
      [...this.owners]
        .filter(([, owner]) => !this.current || !owner || owner === this.current)
        .map(([id]) => id),
    )
    for (const entry of this.entries)
      entry.component.enabled = entry.enabled && this.visible.has(entry.objectId)
    return this.current
  }

  includes(id: string) {
    return this.visible.has(id)
  }

  visibleObjects() {
    return this.visible
  }

  bounds(): PreviewManifest['bounds'] | null {
    if (!this.current) return null
    let bounds: pc.BoundingBox | undefined
    for (const { component, objectId } of this.entries) {
      if (
        !component.enabled ||
        !component.entity.enabled ||
        this.owners.get(objectId) !== this.current
      )
        continue
      for (const mesh of component.meshInstances) {
        if (!mesh.visible) continue
        if (bounds) bounds.add(mesh.aabb)
        else bounds = mesh.aabb.clone()
      }
    }
    const points = this.manifest.rooms
      .filter((room) => room.levelId === this.current)
      .flatMap((room) =>
        room.polygon.map(
          (p) =>
            new pc.Mat4()
              .set(room.matrix)
              .transformPoint(new pc.Vec3(p[0], 0, p[1]))
              .toArray() as Vec3Tuple,
        ),
      )
    if (points.length) {
      const min = ([0, 1, 2] as const).map((axis) =>
        Math.min(...points.map((p) => p[axis])),
      ) as Vec3Tuple
      const max = ([0, 1, 2] as const).map((axis) =>
        Math.max(...points.map((p) => p[axis])),
      ) as Vec3Tuple
      max[1] = Math.max(max[1] + 2.5, bounds?.getMax().y ?? max[1])
      return { min, max }
    }
    return bounds
      ? { min: bounds.getMin().toArray() as Vec3Tuple, max: bounds.getMax().toArray() as Vec3Tuple }
      : null
  }

  snapshot() {
    return { id: this.current, visibleObjects: this.visible.size, totalObjects: this.owners.size }
  }
}
