import * as pc from 'playcanvas'
import type { PreviewManifest } from './artifact'

export class PreviewPicking {
  private picker: pc.Picker
  private meshes = new Map<pc.MeshInstance, string>()
  private throughWalls: Set<string>

  constructor(
    private app: pc.Application,
    private camera: pc.CameraComponent,
    private canvas: HTMLCanvasElement,
    root: pc.Entity,
    manifest: PreviewManifest,
    private selectable: ReadonlySet<string>,
    throughWalls: ReadonlySet<string>,
  ) {
    this.throughWalls = new Set(throughWalls)
    const ids = new Set(manifest.objects.map((o) => o.id))
    for (const component of root.findComponents('render') as pc.RenderComponent[]) {
      let owner: pc.GraphNode | null = component.entity
      while (owner && !ids.has(owner.name)) owner = owner.parent
      if (owner) for (const mesh of component.meshInstances) this.meshes.set(mesh, owner.name)
    }
    this.picker = new pc.Picker(app, 1, 1)
  }

  pick(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect()
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      clientX < rect.left ||
      clientY < rect.top ||
      clientX >= rect.right ||
      clientY >= rect.bottom
    )
      return null
    this.picker.resize(this.canvas.width, this.canvas.height)
    const restored: [pc.MeshInstance, boolean][] = []
    try {
      // Keep imported geometry as occluders; generated floor responses and indicators are overlays.
      for (const component of this.app.root.findComponents('render') as pc.RenderComponent[])
        for (const mesh of component.meshInstances) {
          restored.push([mesh, mesh.pick])
          mesh.pick = this.meshes.has(mesh)
        }
      const scaleX = this.canvas.width / rect.width
      const scaleY = this.canvas.height / rect.height
      const x = Math.floor((clientX - rect.left) * scaleX)
      const y = Math.floor((clientY - rect.top) * scaleY)
      const radiusX = Math.ceil(5 * scaleX)
      const radiusY = Math.ceil(5 * scaleY)
      const left = Math.max(0, x - radiusX)
      const top = Math.max(0, y - radiusY)
      const width = Math.min(this.canvas.width, x + radiusX + 1) - left
      const height = Math.min(this.canvas.height, y + radiusY + 1) - top
      const find = (hits: ReturnType<pc.Picker['getSelection']>) =>
        hits
          .flatMap((hit) => (hit instanceof pc.MeshInstance ? [this.meshes.get(hit)] : []))
          .find((id): id is string => !!id && this.selectable.has(id))
      this.picker.prepare(this.camera, this.app.scene)
      const direct = find(this.picker.getSelection(x, y))
      if (direct) return direct
      const nearby = find(this.picker.getSelection(left, top, width, height))
      if (nearby || !this.throughWalls.size) return nearby ?? null
      for (const [mesh, id] of this.meshes) mesh.pick = this.throughWalls.has(id)
      this.picker.prepare(this.camera, this.app.scene)
      return (
        find(this.picker.getSelection(x, y)) ??
        find(this.picker.getSelection(left, top, width, height)) ??
        null
      )
    } finally {
      for (const [mesh, pick] of restored) mesh.pick = pick
    }
  }
  dispose() {
    this.picker.destroy()
    this.meshes.clear()
  }
}
