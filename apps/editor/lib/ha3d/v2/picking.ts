import * as pc from 'playcanvas'
import type { PreviewManifest } from './artifact'

export class PreviewPicking {
  private picker: pc.Picker
  private meshes = new Map<pc.MeshInstance, string>()

  constructor(
    private app: pc.Application,
    private camera: pc.CameraComponent,
    private canvas: HTMLCanvasElement,
    root: pc.Entity,
    manifest: PreviewManifest,
  ) {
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
      this.picker.prepare(this.camera, this.app.scene)
      const hit = this.picker.getSelection(
        ((clientX - rect.left) / rect.width) * this.canvas.width,
        ((clientY - rect.top) / rect.height) * this.canvas.height,
      )[0]
      return hit instanceof pc.MeshInstance ? (this.meshes.get(hit) ?? null) : null
    } finally {
      for (const [mesh, pick] of restored) mesh.pick = pick
    }
  }
  dispose() {
    this.picker.destroy()
    this.meshes.clear()
  }
}
