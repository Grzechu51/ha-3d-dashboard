import { type LucideIcon, SlidersHorizontal, X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'

export const HA3D_NAV_BUTTON =
  'inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-md px-2.5 font-medium text-sm text-[var(--ha3d-dashboard-text)] transition-colors hover:bg-[var(--ha3d-dashboard-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ha3d-dashboard-primary)] disabled:opacity-45 motion-reduce:transition-none @max-[700px]/ha3d:min-h-[44px] @max-[700px]/ha3d-editor:min-h-[44px]'

export const HA3D_NAV_ACTIVE = 'bg-[var(--ha3d-dashboard-hover)]'
export const HA3D_PRIMARY_BUTTON =
  'bg-[var(--ha3d-dashboard-primary)] [--ha3d-dashboard-text:var(--ha3d-dashboard-on-primary)] [--ha3d-dashboard-hover:var(--ha3d-dashboard-primary-hover)]'

export const HA3D_VIEW_SELECT =
  'min-h-9 min-w-0 rounded-md border border-[var(--ha3d-dashboard-border)] bg-[var(--ha3d-dashboard-chrome)] px-3 text-sm text-[var(--ha3d-dashboard-text)] focus-visible:ring-2 focus-visible:ring-[var(--ha3d-dashboard-primary)] @max-[700px]/ha3d:min-h-[44px] @max-[700px]/ha3d-editor:min-h-[44px]'

export function Ha3dViewMenu({
  children,
  icon: Icon = SlidersHorizontal,
  label = 'View',
  title = 'Scene view',
}: {
  children: ReactNode
  icon?: LucideIcon
  label?: string
  title?: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  function dismiss() {
    setOpen(false)
    trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (root.current && !event.composedPath().includes(root.current)) setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={root}>
      <button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        aria-label={label}
        className={`ha3d-view-menu-trigger ${HA3D_NAV_BUTTON} ${open ? HA3D_NAV_ACTIVE : ''}`}
        onClick={() => setOpen(!open)}
        ref={trigger}
        title={label}
        type="button"
      >
        <Icon aria-hidden="true" className="size-4" />
        <span>{label}</span>
      </button>
      {open ? (
        <section
          aria-label={title}
          className="absolute inset-x-0 top-[calc(100%+8px)] z-50 ml-auto flex max-h-[min(70dvh,36rem)] w-full max-w-[380px] flex-col overflow-hidden rounded-xl border border-[var(--ha3d-dashboard-border)] bg-[var(--ha3d-dashboard-chrome)] text-[var(--ha3d-dashboard-text)] shadow-xl"
          id={menuId}
        >
          <div className="ha3d-panel-heading">
            <span aria-hidden className="ha3d-panel-heading-icon">
              <Icon className="size-5" />
            </span>
            <h2 className="font-semibold text-base">{title}</h2>
            <button
              aria-label={`Close ${title.toLowerCase()}`}
              className={`${HA3D_NAV_BUTTON} min-w-9 px-1`}
              onClick={dismiss}
              type="button"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <div className="ha3d-panel-scroll">{children}</div>
        </section>
      ) : null}
    </div>
  )
}
