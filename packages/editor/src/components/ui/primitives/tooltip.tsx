'use client'

import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import * as React from 'react'

import { cn } from '../../../lib/utils'

function TooltipProvider({
  delayDuration = 0,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  )
}

const TooltipPortalContext = React.createContext<{
  container: ShadowRoot | null
  rememberRoot: (node: Node) => void
} | null>(null)

function Tooltip({ ...props }: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  const [container, setContainer] = React.useState<ShadowRoot | null>(null)
  const rememberRoot = React.useCallback((node: Node) => {
    const root = node.getRootNode()
    setContainer(root instanceof ShadowRoot ? root : null)
  }, [])
  return (
    <TooltipPortalContext.Provider value={{ container, rememberRoot }}>
      <TooltipProvider>
        <TooltipPrimitive.Root data-slot="tooltip" {...props} />
      </TooltipProvider>
    </TooltipPortalContext.Provider>
  )
}

function TooltipTrigger({
  onFocusCapture,
  onMouseEnter,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  const portal = React.useContext(TooltipPortalContext)
  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      onFocusCapture={(event) => {
        portal?.rememberRoot(event.currentTarget)
        onFocusCapture?.(event)
      }}
      onMouseEnter={(event) => {
        portal?.rememberRoot(event.currentTarget)
        onMouseEnter?.(event)
      }}
      {...props}
    />
  )
}

function TooltipContent({
  className,
  sideOffset = 0,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  const portal = React.useContext(TooltipPortalContext)
  return (
    <TooltipPrimitive.Portal container={portal?.container as unknown as HTMLElement | undefined}>
      <TooltipPrimitive.Content
        className={cn(
          'fade-in-0 zoom-in-95 data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 z-50 w-fit origin-(--radix-tooltip-content-transform-origin) animate-in text-balance rounded-md bg-foreground px-3 py-1.5 font-barlow text-background text-xs data-[state=closed]:animate-out',
          className,
        )}
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow className="z-50 size-2.5 translate-y-[calc(-50%_-_2px)] rotate-45 rounded-[2px] bg-foreground fill-foreground" />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
