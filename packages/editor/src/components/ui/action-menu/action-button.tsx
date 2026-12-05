import * as React from 'react'
import { Button } from './../../../components/ui/primitives/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from './../../../components/ui/primitives/tooltip'
import { triggerSFX } from './../../../lib/sfx-bus'
import { cn } from './../../../lib/utils'

interface ActionButtonProps extends React.ComponentProps<typeof Button> {
  label: string
  shortcut?: string
  isActive?: boolean
  tooltipContent?: React.ReactNode
  tooltipSide?: 'top' | 'right' | 'bottom' | 'left'
}

export const ActionButton = React.forwardRef<HTMLButtonElement, ActionButtonProps>(
  (
    {
      className,
      children,
      label,
      shortcut,
      isActive,
      tooltipContent,
      tooltipSide,
      onClick,
      onMouseEnter,
      ...props
    },
    ref,
  ) => {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            className={cn(
              'relative h-10 w-10 shrink-0 rounded-lg p-0 transition-colors',
              className,
            )}
            onClick={(event) => {
              triggerSFX('sfx:menu-click')
              onClick?.(event)
            }}
            onMouseEnter={(event) => {
              triggerSFX('sfx:menu-hover')
              onMouseEnter?.(event)
            }}
            aria-label={label}
            aria-pressed={isActive}
            ref={ref}
            {...props}
          >
            <div className="flex h-full w-full items-center justify-center">{children}</div>
          </Button>
        </TooltipTrigger>
        <TooltipContent side={tooltipSide}>
          {tooltipContent || (
            <p>
              {label} {shortcut && `(${shortcut})`}
            </p>
          )}
        </TooltipContent>
      </Tooltip>
    )
  },
)
ActionButton.displayName = 'ActionButton'
