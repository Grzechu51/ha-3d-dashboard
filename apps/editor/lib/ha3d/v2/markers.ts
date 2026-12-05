import * as pc from 'playcanvas'
import type { EntityBinding } from '../entity-binding'
import {
  entityFriendlyName,
  formatHomeAssistantEntityValue,
  switchRockerStatuses,
} from '../entity-display'
import type { HomeAssistantHassState } from '../hass-adapter'
import {
  isPoweredDeviceBinding,
  POWERED_DEVICES,
  type PoweredDeviceKind,
  poweredDeviceStatus,
} from '../powered-device'
import type { PreviewManifest, Vec3Tuple } from './artifact'
import type { PreviewGesture, PreviewPress } from './interaction'

const MAX_GROUP_ROWS = 2
const COMPACT_MARKER_WIDTH = 560
const MARKER_LABEL_STYLE =
  'max-width:min(210px,70%);min-height:32px;padding:5px 8px;border-radius:6px;background:#242629;border:1px solid #4b4e54;box-shadow:0 1px 4px #20212426'
const MARKER_DOT_STYLE =
  'width:44px;height:44px;border-radius:50%;border:1px solid transparent;padding:0;background:transparent'
const MARKER_BASE_STYLE =
  'position:absolute;left:0;top:0;pointer-events:auto;touch-action:none;font:500 12px system-ui;color:#f1f2f4;overflow:hidden;white-space:nowrap;cursor:pointer'
const nameStyle = 'min-width:0;overflow:hidden;text-overflow:ellipsis'
const valueStyle =
  'flex:none;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#d5d7da'

export class PreviewMarkers {
  private entries: {
    id: string
    button: HTMLButtonElement
    content: HTMLSpanElement
    dot: HTMLSpanElement
    compact: boolean
    labelName: HTMLSpanElement
    labelValue: HTMLSpanElement
    meshes: pc.MeshInstance[]
    position: pc.Vec3
    poweredDevice?: PoweredDeviceKind
    hasRockers: boolean
    groupRows: { name: HTMLSpanElement; value: HTMLSpanElement }[]
    groupName?: string
  }[] = []
  private listeners = new AbortController()
  private enabled = true
  private selected: string | null = null
  private previousStates: Readonly<Record<string, HomeAssistantHassState>> | undefined

  constructor(
    root: pc.Entity,
    manifest: PreviewManifest,
    private bindings: Map<string, EntityBinding[]>,
    private layer: HTMLElement,
    private onActivate: (id: string, gesture: PreviewGesture) => void,
    private blocks: (start: Vec3Tuple, end: Vec3Tuple, cutaway: boolean) => boolean,
    private press: PreviewPress,
    objectLabelFor?: (id: string) => string | undefined,
  ) {
    const objects = new Map(manifest.objects.map((object) => [object.id, object]))
    const meshes = new Map<string, pc.MeshInstance[]>()
    for (const component of root.findComponents('render') as pc.RenderComponent[]) {
      let owner: pc.GraphNode | null = component.entity
      while (owner && !objects.has(owner.name)) owner = owner.parent
      if (owner)
        meshes.set(owner.name, [...(meshes.get(owner.name) ?? []), ...component.meshInstances])
    }
    for (const [id, objectBindings] of bindings) {
      const instances = meshes.get(id)
      if (!instances?.length) continue
      const source = manifest.emitters.find((s) => s.objectId === id)
      const bounds = instances[0]!.aabb.clone()
      for (const mesh of instances.slice(1)) bounds.add(mesh.aabb)
      const position = source
        ? new pc.Vec3(...source.position)
        : bounds.center.clone().add(new pc.Vec3(0, bounds.halfExtents.y + 0.12, 0))
      const document = layer.ownerDocument
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.ha3dObject = id
      button.style.cssText = `display:none;${MARKER_BASE_STYLE};${MARKER_LABEL_STYLE}`
      const content = document.createElement('span')
      const dot = document.createElement('span')
      dot.setAttribute('aria-hidden', 'true')
      dot.style.cssText =
        'display:none;width:20px;height:20px;border:2px solid #f1f2f4;border-radius:50%;background:#242629;box-shadow:0 1px 4px #20212455'
      const hasRockers = objectBindings.some((binding) => binding.channel !== undefined)
      const poweredDevice = objects.get(id)?.poweredDevice
      const grouped = !hasRockers && !poweredDevice && objectBindings.length > 1
      content.style.cssText =
        hasRockers || grouped
          ? 'display:flex;flex-direction:column;text-align:left;gap:2px'
          : 'display:flex;align-items:baseline;gap:4px'
      const labelName = document.createElement('span')
      labelName.style.cssText = nameStyle
      const labelValue = document.createElement('span')
      labelValue.style.cssText = valueStyle
      if (hasRockers) {
        labelValue.style.whiteSpace = 'pre-line'
        labelValue.style.overflowWrap = 'anywhere'
      }
      content.append(labelName)
      const groupRows = grouped
        ? objectBindings.slice(0, MAX_GROUP_ROWS).map(() => {
            const row = document.createElement('span')
            row.style.cssText = 'display:flex;align-items:baseline;gap:4px'
            const name = document.createElement('span')
            name.style.cssText = nameStyle
            const value = document.createElement('span')
            value.style.cssText = valueStyle
            row.append(name, value)
            content.append(row)
            return { name, value }
          })
        : []
      content.append(labelValue)
      button.append(content, dot)
      const press = this.press
      const options = { signal: this.listeners.signal }
      button.addEventListener(
        'pointerdown',
        (e) => {
          e.stopPropagation()
          button.setPointerCapture(e.pointerId)
          press.down(e, performance.now())
        },
        options,
      )
      button.addEventListener('pointermove', (e) => press.move(e), options)
      button.addEventListener(
        'pointerup',
        (e) => {
          e.stopPropagation()
          const gesture = press.up(e, performance.now())
          if (gesture && button.style.display !== 'none') this.onActivate(id, gesture)
        },
        options,
      )
      for (const name of ['pointercancel', 'lostpointercapture'] as const)
        button.addEventListener(name, (e) => press.release(e.pointerId), options)
      button.addEventListener(
        'click',
        (e) => {
          e.stopPropagation()
          if (e.detail === 0) this.onActivate(id, 'tap')
        },
        options,
      )
      button.addEventListener('contextmenu', (e) => e.preventDefault(), options)
      layer.append(button)
      this.entries.push({
        id,
        button,
        content,
        dot,
        compact: false,
        labelName,
        labelValue,
        meshes: instances,
        position,
        poweredDevice,
        hasRockers,
        groupRows,
        groupName: grouped ? objectLabelFor?.(id) || 'Linked devices' : undefined,
      })
    }
  }
  states(states: Readonly<Record<string, HomeAssistantHassState>>) {
    const previous = this.previousStates
    this.previousStates = states
    for (const entry of this.entries) {
      const bindings = this.bindings.get(entry.id)!
      if (previous && bindings.every(({ entityId }) => previous[entityId] === states[entityId]))
        continue
      if (entry.groupName) {
        const readings = bindings.map(({ entityId }) => {
          const state = states[entityId]
          if (!state) return { name: entityId, value: 'Entity missing' }
          const entity = { entityId, ...state }
          return { name: entityFriendlyName(entity), value: formatHomeAssistantEntityValue(entity) }
        })
        const lines = readings.map(({ name, value }) => `${name} · ${value}`)
        const label = [entry.groupName, ...lines].join(' · ')
        if (entry.button.getAttribute('aria-label') === label) continue
        entry.labelName.textContent = entry.groupName
        entry.groupRows.forEach((row, index) => {
          row.name.textContent = readings[index]!.name
          row.value.textContent = `· ${readings[index]!.value}`
        })
        const more = bindings.length - entry.groupRows.length
        entry.labelValue.textContent = more > 0 ? `+${more} more` : ''
        entry.labelValue.hidden = more === 0
        entry.button.title = [
          entry.groupName,
          ...lines.map((line, index) => `${line} (${bindings[index]!.entityId})`),
        ].join('\n')
        entry.button.setAttribute('aria-label', label)
        continue
      }
      const binding = bindings[0]
      if (!binding) continue
      const state = states[binding.entityId]
      const entity = state ? { entityId: binding.entityId, ...state } : undefined
      let name = entity ? entityFriendlyName(entity) : binding.entityId
      let value = ''
      const kind = entry.poweredDevice
      if (entry.hasRockers) {
        name = 'Double Wall Switch'
        value = switchRockerStatuses(bindings, (entityId) => states[entityId]?.state)
          .map(({ label, value }) => `${label} · ${value}`)
          .join('\n')
      } else if (kind) {
        const status = poweredDeviceStatus(
          kind,
          bindings
            .filter((binding) => isPoweredDeviceBinding(kind, binding))
            .map((binding) => states[binding.entityId]),
        )
        name = POWERED_DEVICES[kind].name
        value = status.label
      } else {
        value = entity ? formatHomeAssistantEntityValue(entity) : 'missing'
      }
      const label = value ? `${name} · ${value.replaceAll('\n', ' · ')}` : name
      if (entry.button.getAttribute('aria-label') === label) continue
      entry.labelName.textContent = name
      entry.labelValue.textContent = value && !entry.hasRockers ? `· ${value}` : value
      entry.labelValue.hidden = !value
      entry.button.title = [label, ...bindings.map((b) => b.entityId)].join('\n')
      entry.button.setAttribute('aria-label', label)
    }
  }
  select(id: string | null) {
    this.selected = id
    for (const entry of this.entries) {
      entry.button.setAttribute('aria-pressed', String(entry.id === id))
      entry.button.style.borderColor =
        entry.id === id
          ? 'var(--ha3d-dashboard-primary, #99b5ec)'
          : entry.compact
            ? 'transparent'
            : '#4b4e54'
    }
  }
  labels(enabled: boolean) {
    this.enabled = enabled
  }
  project(camera: pc.CameraComponent, canvas: HTMLCanvasElement, cutaway: boolean) {
    const width = this.layer.clientWidth,
      height = this.layer.clientHeight
    const eye = camera.entity.getPosition(),
      forward = camera.entity.forward
    const compactMarkers =
      this.layer.dataset.ha3dMarkerDensity === 'compact' || width < COMPACT_MARKER_WIDTH
    const placed: { left: number; top: number; width: number; height: number }[] = []
    for (const entry of this.entries) {
      const p = entry.position
      const depth = p.clone().sub(eye).dot(forward)
      const projected = camera.worldToScreen(p)
      const x = (projected.x * width) / canvas.clientWidth,
        y = (projected.y * height) / canvas.clientHeight
      const start =
        camera.projection === pc.PROJECTION_ORTHOGRAPHIC
          ? p.clone().sub(forward.clone().mulScalar(depth))
          : eye
      const visible =
        this.enabled &&
        depth > camera.nearClip &&
        depth < camera.farClip &&
        x >= 0 &&
        x < width &&
        y >= 0 &&
        y < height &&
        entry.meshes.some((mesh) => {
          const entity = mesh.node as pc.Entity
          return (
            mesh.visible &&
            entity.enabled &&
            entity.render?.enabled &&
            entity.render.layers.some((layer) => camera.layers.includes(layer))
          )
        }) &&
        !this.blocks(start.toArray() as Vec3Tuple, p.toArray() as Vec3Tuple, cutaway)
      entry.button.style.display = visible ? 'block' : 'none'
      if (visible) {
        const compact = compactMarkers && this.selected !== entry.id
        if (entry.compact !== compact) {
          entry.compact = compact
          entry.button.style.cssText = `display:block;${MARKER_BASE_STYLE};${compact ? MARKER_DOT_STYLE : MARKER_LABEL_STYLE}`
          if (this.selected === entry.id)
            entry.button.style.borderColor = 'var(--ha3d-dashboard-primary, #99b5ec)'
          entry.content.style.display = compact ? 'none' : 'flex'
          entry.dot.style.display = compact ? 'inline-block' : 'none'
        }
        const size = { width: entry.button.offsetWidth, height: entry.button.offsetHeight }
        const anchorX = compact ? x - size.width / 2 : x + 8
        const anchorY = y - size.height / 2
        const left = Math.max(0, Math.min(width - size.width, anchorX))
        let top = Math.max(0, Math.min(height - size.height, anchorY))
        for (let attempt = 0; attempt <= this.entries.length * 2; attempt++) {
          const offset = Math.ceil(attempt / 2) * (attempt % 2 ? 1 : -1) * (size.height + 4)
          top = Math.max(0, Math.min(height - size.height, anchorY + offset))
          if (
            !placed.some(
              (r) =>
                left < r.left + r.width + 4 &&
                left + size.width + 4 > r.left &&
                top < r.top + r.height + 4 &&
                top + size.height + 4 > r.top,
            )
          )
            break
        }
        placed.push({ left, top, ...size })
        entry.button.style.transform = `translate(${left}px,${top}px)`
      }
    }
  }
  dispose() {
    this.listeners.abort()
    for (const entry of this.entries) entry.button.remove()
    this.entries = []
    this.previousStates = undefined
  }
}
