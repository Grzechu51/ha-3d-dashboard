'use client'

import { PanelLeftOpen, X } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useRef } from 'react'
import { useIsMobile } from '../../hooks/use-mobile'
import useEditor from '../../store/use-editor'

import { useSidebarStore } from '../ui/primitives/sidebar'
import { LabeledSidebarTabs } from '../ui/sidebar/labeled-sidebar-tabs'
import { IconRail, type SidebarTab } from '../ui/sidebar/tab-bar'
import { EditorLayoutMobile } from './editor-layout-mobile'

const SIDEBAR_MIN_WIDTH = 300
const SIDEBAR_MAX_WIDTH = 800
const SIDEBAR_COLLAPSE_THRESHOLD = 220
// Matches the `w-14` rail in <IconRail>; the resize math is relative to it.
const RAIL_WIDTH = 56

// ── Left column: resizable panel with tab bar ────────────────────────────────

function LeftColumn({
  tabs,
  primarySidebarTabs,
  renderTabContent,
  sidebarOverlay,
  floating = false,
}: {
  tabs: SidebarTab[]
  primarySidebarTabs?: readonly string[]
  renderTabContent: (tabId: string) => ReactNode
  sidebarOverlay?: ReactNode
  floating?: boolean
}) {
  const width = useSidebarStore((s) => s.width)
  const isCollapsed = useSidebarStore((s) => s.isCollapsed)
  const setIsCollapsed = useSidebarStore((s) => s.setIsCollapsed)
  const setWidth = useSidebarStore((s) => s.setWidth)
  const isDragging = useSidebarStore((s) => s.isDragging)
  const setIsDragging = useSidebarStore((s) => s.setIsDragging)
  const activePanel = useEditor((s) => s.activeSidebarPanel)
  const setActivePanel = useEditor((s) => s.setActiveSidebarPanel)

  const isResizing = useRef(false)
  const column = useRef<HTMLDivElement>(null)

  // Ensure active panel is a valid tab
  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activePanel)) {
      setActivePanel(tabs[0]!.id)
    }
  }, [tabs, activePanel, setActivePanel])

  // Leaving the items tab while furnishing should drop back to select mode
  useEffect(() => {
    if (activePanel === 'items') return
    const { phase, mode, setMode } = useEditor.getState()
    if (phase === 'furnish' && mode === 'build') {
      setMode('select')
    }
  }, [activePanel])

  // Closing (collapsing) the sidebar disarms any build tool back to select
  useEffect(() => {
    if (!isCollapsed) return
    const { mode, setMode } = useEditor.getState()
    if (mode === 'build') {
      setMode('select')
    }
  }, [isCollapsed])

  const handleResizerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault()
      isResizing.current = true
      setIsDragging(true)
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    },
    [setIsDragging],
  )

  // Rail click: reopen a collapsed panel, collapse when re-clicking the open
  // tab, otherwise switch tabs. Reopening clamps below-min persisted widths
  // up to the minimum so the panel always returns to a usable size.
  const handleRailClick = useCallback(
    (id: string) => {
      // noPanel tabs drive the stage, not the panel — leave collapse state alone.
      if (tabs.find((t) => t.id === id)?.noPanel) {
        setActivePanel(id)
        return
      }
      if (isCollapsed) {
        setIsCollapsed(false)
        if (width < SIDEBAR_MIN_WIDTH) setWidth(SIDEBAR_MIN_WIDTH)
        setActivePanel(id)
        return
      }
      if (id === activePanel) {
        setIsCollapsed(true)
        return
      }
      setActivePanel(id)
    },
    [tabs, isCollapsed, width, activePanel, setIsCollapsed, setWidth, setActivePanel],
  )

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!isResizing.current) return
      const left = column.current?.getBoundingClientRect().left ?? 0
      const newWidth = e.clientX - left - (primarySidebarTabs ? 0 : RAIL_WIDTH)
      if (newWidth < SIDEBAR_COLLAPSE_THRESHOLD) {
        setIsCollapsed(true)
      } else {
        setIsCollapsed(false)
        setWidth(Math.max(SIDEBAR_MIN_WIDTH, Math.min(newWidth, SIDEBAR_MAX_WIDTH)))
      }
    }
    const handlePointerUp = () => {
      isResizing.current = false
      setIsDragging(false)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }
  }, [primarySidebarTabs, setWidth, setIsCollapsed, setIsDragging])

  const activeTab = tabs.find((tab) => tab.id === activePanel)
  const showPanel = !isCollapsed && !activeTab?.noPanel
  const panelContent = showPanel ? (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {renderTabContent(activePanel)}
      {sidebarOverlay && <div className="absolute inset-0 z-50">{sidebarOverlay}</div>}
    </div>
  ) : null
  const resizeHandle = (
    <div
      className="absolute inset-y-0 -right-3 z-[100] flex w-6 cursor-col-resize items-center justify-center"
      onPointerDown={handleResizerDown}
    >
      <div className="h-7 w-0.5 rounded-full bg-border" />
    </div>
  )

  if (floating && primarySidebarTabs) {
    return (
      <div
        className="pointer-events-none absolute inset-y-0 left-[19px] z-40 flex flex-col justify-end"
        ref={column}
      >
        {showPanel ? (
          <section
            aria-label={activeTab?.label ?? 'Editor panel'}
            data-floating-editor-panel
            className="pointer-events-auto absolute bottom-[78px] left-0 top-[88px] flex max-w-[min(46vw,calc(100vw-2rem))] flex-col rounded-xl border border-border bg-sidebar text-sidebar-foreground shadow-lg"
            style={{ width: Math.max(width, SIDEBAR_MIN_WIDTH) }}
          >
            <header className="flex min-h-11 shrink-0 items-center justify-between border-border border-b px-3">
              <h2 className="font-semibold text-sm">{activeTab?.label}</h2>
              <button
                aria-label="Close editor panel"
                className="grid size-9 place-items-center rounded-md hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setIsCollapsed(true)}
                type="button"
              >
                <X aria-hidden className="size-4" />
              </button>
            </header>
            {panelContent}
            {resizeHandle}
          </section>
        ) : null}
        <div className="pointer-events-auto mb-[19px]" data-editor-tool-dock>
          <LabeledSidebarTabs
            activeId={showPanel ? activePanel : ''}
            floating
            onChange={handleRailClick}
            primaryIds={primarySidebarTabs}
            tabs={tabs}
          />
        </div>
      </div>
    )
  }

  return (
    <div
      className="relative z-10 flex h-full shrink-0 bg-sidebar text-sidebar-foreground"
      ref={column}
    >
      {primarySidebarTabs ? (
        isCollapsed ? (
          <button
            aria-label="Show editor tools"
            className="m-1 flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => handleRailClick(activePanel)}
            title="Show editor tools"
            type="button"
          >
            <PanelLeftOpen aria-hidden className="size-4" />
          </button>
        ) : null
      ) : (
        <IconRail
          activeTab={activePanel}
          collapsed={isCollapsed}
          onIconClick={handleRailClick}
          tabs={tabs}
        />
      )}
      {showPanel && (
        <div
          className={`relative flex h-full flex-col ${primarySidebarTabs ? 'border-border border-r' : ''} ${isDragging ? '' : 'transition-[width] duration-150 motion-reduce:transition-none'}`}
          style={{ width }}
        >
          {primarySidebarTabs ? (
            <LabeledSidebarTabs
              activeId={activePanel}
              onChange={handleRailClick}
              onCollapse={() => setIsCollapsed(true)}
              primaryIds={primarySidebarTabs}
              tabs={tabs}
            />
          ) : null}
          {panelContent}
          {resizeHandle}
        </div>
      )}
    </div>
  )
}

// ── Right column: viewer area with toolbar ───────────────────────────────────

function RightColumn({
  toolbarLeft,
  toolbarRight,
  children,
  overlays,
  rightDock,
  stageOverlay,
  flush,
  floating = false,
}: {
  toolbarLeft?: ReactNode
  toolbarRight?: ReactNode
  children: ReactNode
  overlays?: ReactNode
  rightDock?: ReactNode
  stageOverlay?: ReactNode
  flush?: boolean
  floating?: boolean
}) {
  return (
    <div
      className="relative flex min-w-0 flex-1 flex-col overflow-hidden"
      style={
        flush
          ? undefined
          : {
              borderTopLeftRadius: 16,
              clipPath: 'inset(0 0 0 0 round 16px 0 0 0)',
              boxShadow: '-4px -2px 16px rgba(0, 0, 0, 0.08), -1px 0 4px rgba(0, 0, 0, 0.04)',
            }
      }
    >
      {/* Viewer toolbar */}
      {(toolbarLeft || toolbarRight) && (
        <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2">{toolbarLeft}</div>
          <div className="pointer-events-auto flex items-center gap-2">{toolbarRight}</div>
        </div>
      )}
      {/* Canvas area. `isolate` matters: drei's `<Html>` computes a z-index
          from camera distance and defaults to a range topping out at
          16,777,271, and without a stacking context here those values compete
          directly with the viewer toolbar (z-20), the stage overlay (z-10) and
          the overlay band (z-30) — so an in-scene tool badge painted over all
          three. Isolating pins every in-scene HTML layer inside the canvas,
          where it belongs, and leaves their order relative to each other
          untouched. */}
      <div className="relative isolate flex-1 overflow-hidden">{children}</div>
      {/* Stage overlay — replaces the canvas visually (e.g. studio gallery)
          while keeping it mounted. Sits below the viewer toolbar (z-20) so
          the stage switch stays reachable. */}
      {stageOverlay && <div className="absolute inset-0 z-10">{stageOverlay}</div>}
      {/* A host dock owns its own right-side surface. It begins below the toolbar
          instead of competing with toolbar pills and suppresses the generic
          floating inspector/help surfaces at the Editor level. */}
      {rightDock ? (
        <div
          className="pointer-events-none absolute right-3 bottom-3 z-40"
          style={{
            top: floating ? 88 : toolbarLeft || toolbarRight ? 64 : 12,
            bottom: floating ? 78 : undefined,
            width: 'min(21rem, calc(100% - 1.5rem))',
          }}
        >
          {rightDock}
        </div>
      ) : null}
      {/* Overlays scoped to the viewer column. `data-viewer-bounds` marks the
          draggable region the floating inspector clamps itself to. */}
      {overlays && (
        <div
          className="pointer-events-none absolute inset-0 z-30"
          data-viewer-bounds
          style={{ transform: 'translateZ(0)', top: floating ? 88 : undefined }}
        >
          {overlays}
        </div>
      )}
    </div>
  )
}

// ── Main v2 layout ───────────────────────────────────────────────────────────

export interface EditorLayoutV2Props {
  navbarSlot?: ReactNode
  sidebarTabs?: SidebarTab[]
  primarySidebarTabs?: readonly string[]
  floatingSidebar?: boolean
  renderTabContent: (tabId: string) => ReactNode
  sidebarOverlay?: ReactNode
  viewerToolbarLeft?: ReactNode
  viewerToolbarRight?: ReactNode
  viewerContent: ReactNode
  viewerRightDock?: ReactNode
  overlays?: ReactNode
  stageOverlay?: ReactNode
}

export function EditorLayoutV2({
  navbarSlot,
  sidebarTabs = [],
  primarySidebarTabs,
  floatingSidebar = false,
  renderTabContent,
  sidebarOverlay,
  viewerToolbarLeft,
  viewerToolbarRight,
  viewerContent,
  viewerRightDock,
  overlays,
  stageOverlay,
}: EditorLayoutV2Props) {
  const isCaptureMode = useEditor((s) => s.isCaptureMode)
  const isMobile = useIsMobile()

  if (isMobile) {
    return (
      <EditorLayoutMobile
        floatingSidebar={floatingSidebar}
        navbarSlot={navbarSlot}
        overlays={overlays}
        primarySidebarTabs={primarySidebarTabs}
        renderTabContent={renderTabContent}
        sidebarOverlay={sidebarOverlay}
        sidebarTabs={sidebarTabs.filter((t) => !t.noPanel)}
        viewerContent={viewerContent}
        viewerToolbarLeft={viewerToolbarLeft}
        viewerToolbarRight={viewerToolbarRight}
      />
    )
  }

  return (
    <div
      className={`dark flex h-full w-full flex-col bg-sidebar text-foreground ${floatingSidebar ? 'relative overflow-hidden rounded-xl' : ''}`}
      data-floating-workspace={floatingSidebar || undefined}
    >
      {/* Top navbar */}
      {navbarSlot}

      {/* Main content: left column + right column */}
      <div className="relative flex min-h-0 flex-1">
        {!isCaptureMode && sidebarTabs.length > 0 && (
          <LeftColumn
            floating={floatingSidebar}
            primarySidebarTabs={primarySidebarTabs}
            renderTabContent={renderTabContent}
            sidebarOverlay={sidebarOverlay}
            tabs={sidebarTabs}
          />
        )}
        <RightColumn
          floating={floatingSidebar}
          flush={!!primarySidebarTabs}
          overlays={overlays}
          rightDock={viewerRightDock}
          stageOverlay={stageOverlay}
          toolbarLeft={isCaptureMode ? undefined : viewerToolbarLeft}
          toolbarRight={isCaptureMode ? undefined : viewerToolbarRight}
        >
          {viewerContent}
        </RightColumn>
      </div>
    </div>
  )
}
