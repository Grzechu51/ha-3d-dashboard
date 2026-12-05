import * as pc from 'playcanvas'
import type { PreviewManifest, Vec3Tuple } from './artifact'
import { type PreviewGesture, PreviewPress } from './interaction'

export class PreviewCamera {
  readonly entity = new pc.Entity('V2 camera')
  private target = new pc.Vec3()
  private homeTarget = new pc.Vec3()
  private yaw = 39
  private pitch = 40
  private distance = 18
  private framingDistance = 18
  private radius = 8
  private allBounds: PreviewManifest['bounds']
  private pointers = new Map<number, { x: number; y: number; button: number }>()
  private listeners = new AbortController()

  constructor(
    private canvas: HTMLCanvasElement,
    manifest: PreviewManifest,
    app: pc.Application,
    onActivate?: (x: number, y: number, gesture: PreviewGesture) => void,
    private press = new PreviewPress(),
  ) {
    this.entity.addComponent('camera', {
      fov: 45,
      nearClip: 0.05,
      farClip: 500,
      toneMapping: pc.TONEMAP_ACES,
      gammaCorrection: pc.GAMMA_SRGB,
    })
    this.entity.camera!.renderSceneColorMap = false
    app.root.addChild(this.entity)
    let b = manifest.bounds
    if (manifest.rooms.length) {
      const points = manifest.rooms.flatMap((room) =>
        room.polygon.map(
          (point) =>
            new pc.Mat4()
              .set(room.matrix)
              .transformPoint(new pc.Vec3(point[0], 0, point[1]))
              .toArray() as Vec3Tuple,
        ),
      )
      b = {
        min: ([0, 1, 2] as const).map((i) => Math.min(...points.map((p) => p[i]))) as Vec3Tuple,
        max: ([0, 1, 2] as const).map((i) => Math.max(...points.map((p) => p[i]))) as Vec3Tuple,
      }
      b.max[1] = Math.max(b.max[1] + 2.5, manifest.bounds.max[1])
    }
    this.allBounds = b
    const options = { signal: this.listeners.signal }
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), options)
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        event.preventDefault()
        event.stopPropagation()
        canvas.setPointerCapture(event.pointerId)
        this.press.down(event, performance.now())
        this.pointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
          button: event.button,
        })
      },
      options,
    )
    canvas.addEventListener(
      'pointermove',
      (event) => {
        const previous = this.pointers.get(event.pointerId)
        if (!previous) return
        this.press.move(event)
        event.preventDefault()
        event.stopPropagation()
        const before = [...this.pointers.values()]
        this.pointers.set(event.pointerId, { ...previous, x: event.clientX, y: event.clientY })
        const after = [...this.pointers.values()]
        const [beforeFirst, beforeSecond] = before
        const [afterFirst, afterSecond] = after
        if (before.length === 2 && beforeFirst && beforeSecond && afterFirst && afterSecond) {
          const oldSpan = Math.hypot(beforeFirst.x - beforeSecond.x, beforeFirst.y - beforeSecond.y)
          const newSpan = Math.hypot(afterFirst.x - afterSecond.x, afterFirst.y - afterSecond.y)
          this.zoom(oldSpan / Math.max(1, newSpan))
          this.pan(
            (afterFirst.x + afterSecond.x - beforeFirst.x - beforeSecond.x) / 2,
            (afterFirst.y + afterSecond.y - beforeFirst.y - beforeSecond.y) / 2,
          )
        } else if (before.length === 1) {
          const dx = event.clientX - previous.x,
            dy = event.clientY - previous.y
          if (previous.button !== 0 || event.shiftKey) this.pan(dx, dy)
          else {
            this.yaw -= dx * 0.3
            this.pitch = Math.max(5, Math.min(89.99, this.pitch + dy * 0.3))
          }
        }
        this.update()
      },
      options,
    )
    canvas.addEventListener(
      'pointerup',
      (event) => {
        const gesture = this.press.up(event, performance.now())
        this.pointers.delete(event.pointerId)
        event.stopPropagation()
        if (gesture) onActivate?.(event.clientX, event.clientY, gesture)
      },
      options,
    )
    const release = (event: PointerEvent) => {
      this.press.release(event.pointerId)
      this.pointers.delete(event.pointerId)
      event.stopPropagation()
    }
    for (const name of ['pointercancel', 'lostpointercapture'] as const)
      canvas.addEventListener(name, release, options)
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        event.stopPropagation()
        this.press.cancel()
        this.zoom(Math.exp(event.deltaY * 0.001))
        this.update()
      },
      { ...options, passive: false },
    )
    this.frame(null)
  }
  frame(bounds: PreviewManifest['bounds'] | null) {
    const b = bounds ?? this.allBounds
    this.target
      .set(...b.min)
      .add(new pc.Vec3(...b.max))
      .mulScalar(0.5)
    this.target.y = b.min[1] + 0.8
    this.homeTarget.copy(this.target)
    this.radius = Math.max(0.5, new pc.Vec3(...b.max).sub(new pc.Vec3(...b.min)).length() / 2)
    this.fit()
  }
  private pan(dx: number, dy: number) {
    const camera = this.entity.camera!
    const extent =
      camera.projection === pc.PROJECTION_ORTHOGRAPHIC
        ? camera.orthoHeight
        : this.distance * Math.tan((camera.fov * Math.PI) / 360)
    const scale = (extent * 2) / Math.max(1, this.canvas.clientHeight)
    this.target
      .add(this.entity.right.clone().mulScalar(-dx * scale))
      .add(this.entity.up.clone().mulScalar(dy * scale))
  }
  private zoom(factor: number) {
    this.distance = Math.max(this.radius * 0.15, Math.min(this.radius * 15, this.distance * factor))
  }
  fit() {
    this.target.copy(this.homeTarget)
    this.framingDistance = this.fitDistance()
    this.distance = this.framingDistance
    this.update()
  }
  private fitDistance() {
    const camera = this.entity.camera!
    const aspect = Math.max(0.2, this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight))
    const halfFov = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, aspect))
    return (this.radius / Math.sin(halfFov)) * 1.1
  }
  resize() {
    const next = this.fitDistance()
    // Keep the current zoom relative to the fitted scene when a dock changes the viewport.
    this.distance *= next / this.framingDistance
    this.framingDistance = next
    this.update()
  }
  preset(view: 'top' | 'iso' | 'fit' | 'front' | 'right') {
    if (view === 'fit') this.fit()
    else {
      this.yaw = view === 'right' ? 90 : view === 'iso' ? 39 : 0
      this.pitch = view === 'top' ? 89.99 : view === 'iso' ? 40 : 7
      this.update()
    }
  }
  projection(orthographic: boolean) {
    this.entity.camera!.projection = orthographic
      ? pc.PROJECTION_ORTHOGRAPHIC
      : pc.PROJECTION_PERSPECTIVE
    this.update()
  }
  update() {
    const yaw = (this.yaw * Math.PI) / 180,
      pitch = (this.pitch * Math.PI) / 180
    this.entity.setPosition(
      this.target.x + Math.sin(yaw) * Math.cos(pitch) * this.distance,
      this.target.y + Math.sin(pitch) * this.distance,
      this.target.z + Math.cos(yaw) * Math.cos(pitch) * this.distance,
    )
    this.entity.lookAt(this.target)
    const camera = this.entity.camera!
    camera.orthoHeight = this.distance * Math.tan((camera.fov * Math.PI) / 360)
    camera.farClip = Math.max(100, this.distance + this.radius * 4)
  }
  snapshot() {
    return {
      position: this.entity.getPosition().toArray(),
      target: this.target.toArray(),
      projection:
        this.entity.camera!.projection === pc.PROJECTION_ORTHOGRAPHIC
          ? 'orthographic'
          : 'perspective',
    }
  }
  dispose() {
    this.listeners.abort()
    this.pointers.clear()
    this.entity.destroy()
  }
}
