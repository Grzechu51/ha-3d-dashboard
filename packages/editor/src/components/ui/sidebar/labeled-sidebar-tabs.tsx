'use client'

import { Ellipsis, PanelLeftClose } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { SidebarTab } from './tab-bar'

export function LabeledSidebarTabs({
  tabs,
  primaryIds,
  activeId,
  onChange,
  mobile = false,
  floating = false,
  onCollapse,
}: {
  tabs: SidebarTab[]
  primaryIds: readonly string[]
  activeId: string
  onChange: (id: string) => void
  mobile?: boolean
  floating?: boolean
  onCollapse?: () => void
}) {
  const primary = tabs.filter(({ id }) => primaryIds.includes(id))
  const secondary = tabs.filter(({ id }) => !primaryIds.includes(id))
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (menu.current && !event.composedPath().includes(menu.current)) setOpen(false)
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        more.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', onEscape)
    }
  }, [open])

  const control =
    'inline-flex min-w-0 items-center justify-center gap-1.5 rounded-md px-2 font-medium text-sm focus-visible:ring-2 focus-visible:ring-ring hover:bg-sidebar-accent'
  const selected = 'bg-sidebar-accent text-sidebar-accent-foreground'
  const idle = 'text-muted-foreground hover:text-foreground'

  return (
    <nav
      aria-label="Editor tools"
      data-editor-tools
      className={floating
        ? 'relative z-20 flex h-[50px] shrink-0 items-center gap-0.5 rounded-[10px] border border-border bg-sidebar p-1'
        : mobile
        ? 'relative z-50 flex shrink-0 gap-1 border-border border-t bg-sidebar px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]'
        : 'relative z-20 flex h-13 shrink-0 items-center gap-0.5 border-border border-b px-2'}
    >
      {primary.map((tab) => (
        <button
          aria-pressed={activeId === tab.id}
          className={`${control} ${mobile ? 'min-h-[44px] flex-1 [&_svg]:size-4' : floating ? 'min-h-[38px] [&_svg]:size-4' : 'min-h-8'} ${activeId === tab.id ? selected : idle}`}
          key={tab.id}
          onClick={() => onChange(tab.id)}
          type="button"
        >
          {mobile || floating ? (tab.mobileIcon ?? tab.icon) : null}
          {tab.label}
        </button>
      ))}
      {secondary.length > 0 ? (
        <div className={mobile ? 'flex flex-1' : ''} ref={menu}>
          <button
            aria-label="More tools"
            aria-expanded={open}
            className={`${control} ${mobile ? 'min-h-[44px] flex-1' : floating ? 'size-[38px] px-0' : 'size-8 px-0'} ${open || secondary.some((tab) => tab.id === activeId) ? selected : idle}`}
            onClick={() => setOpen(!open)}
            ref={more}
            title="More tools"
            type="button"
          >
            <Ellipsis aria-hidden className="size-4" />
            {mobile ? 'More' : null}
          </button>
          {open ? (
            <div
              className={`absolute right-2 grid min-w-48 gap-0.5 rounded-lg border border-border bg-sidebar p-1 shadow-lg ${mobile || floating ? 'bottom-[calc(100%+4px)]' : 'top-full'}`}
            >
              {secondary.map((tab) => (
                <button
                  aria-pressed={activeId === tab.id}
                  className={`${control} min-h-[44px] justify-start px-3 [&_svg]:size-4 ${activeId === tab.id ? selected : idle}`}
                  key={tab.id}
                  onClick={() => {
                    setOpen(false)
                    onChange(tab.id)
                    more.current?.focus()
                  }}
                  type="button"
                >
                  {tab.icon ?? tab.mobileIcon}
                  {tab.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {onCollapse ? (
        <button
          aria-label="Hide editor tools"
          className={`${control} ${idle} ml-auto size-8 px-0`}
          onClick={onCollapse}
          title="Hide editor tools"
          type="button"
        >
          <PanelLeftClose aria-hidden className="size-4" />
        </button>
      ) : null}
    </nav>
  )
}
