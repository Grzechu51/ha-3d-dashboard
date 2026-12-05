import { X } from 'lucide-react'
import type { ReactNode } from 'react'

export function Ha3dDashboardMenuFrame({
  collapsed,
  onCollapsedChange,
  connected,
  children,
}: {
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  connected: boolean
  children: ReactNode
}) {
  if (collapsed) return null
  return (
    <aside
      aria-label="Home Assistant devices"
      className="pointer-events-auto absolute top-14 bottom-0 left-0 z-40 flex w-[min(21rem,100%)] flex-col overflow-hidden border-[var(--ha3d-dashboard-border)] border-r bg-[var(--ha3d-dashboard-chrome)] text-[var(--ha3d-dashboard-text)] @max-[700px]/ha3d:inset-x-0 @max-[700px]/ha3d:top-auto @max-[700px]/ha3d:h-[min(46%,24rem)] @max-[700px]/ha3d:w-full @max-[700px]/ha3d:rounded-t-xl @max-[700px]/ha3d:border-t @max-[700px]/ha3d:border-r-0"
    >
      <div className="border-[var(--ha3d-dashboard-border)] border-b p-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-label={connected ? 'Home Assistant connected' : 'Home Assistant disconnected'}
            role="img"
            className={
              connected
                ? 'size-2 rounded-full bg-[var(--ha3d-dashboard-success)]'
                : 'size-2 rounded-full bg-[var(--ha3d-dashboard-disabled)]'
            }
          />
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-sm">Devices</div>
          </div>
          <button
            aria-label="Close devices"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ha3d-dashboard-muted)] hover:bg-[var(--ha3d-dashboard-hover)] hover:text-[var(--ha3d-dashboard-text)]"
            onClick={() => onCollapsedChange(true)}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5">{children}</div>
    </aside>
  )
}
