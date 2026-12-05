import { Check, ChevronDown, type LucideIcon } from 'lucide-react'
import { type ReactNode, useId, useRef } from 'react'

type Option<T extends string> = { id: T; label: string; disabled?: boolean }

export function Ha3dPanelSection({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: LucideIcon
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="ha3d-control-section">
      <h3 id={id}>
        <Icon aria-hidden className="size-4" />
        {title}
      </h3>
      <div className="ha3d-control-section-body">{children}</div>
    </section>
  )
}

export function Ha3dSegments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly Option<T>[]
  onChange: (value: T) => void
}) {
  const name = useId()
  return (
    <div aria-label={label} className="ha3d-segments" role="radiogroup">
      {options.map(({ id, label: text, disabled }) => (
        <label key={id}>
          <input
            checked={id === value}
            className="sr-only"
            disabled={disabled}
            name={name}
            onChange={() => onChange(id)}
            type="radio"
          />
          <span>{text}</span>
        </label>
      ))}
    </div>
  )
}

export function Ha3dOptions<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly Option<T>[]
  onChange: (value: T) => void
}) {
  const details = useRef<HTMLDetailsElement>(null)
  const summary = useRef<HTMLElement>(null)
  const selected = options.find(({ id }) => id === value)
  return (
    <details
      className="ha3d-options"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && details.current?.open) {
          event.preventDefault()
          details.current.open = false
          summary.current?.focus()
        }
      }}
      ref={details}
    >
      <summary ref={summary}>
        <span className="ha3d-options-label">{label}</span>
        <span className="ha3d-options-value">{selected?.label ?? value}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0" />
      </summary>
      <div aria-label={label} className="ha3d-options-grid" role="group">
        {options.map(({ id, label: text, disabled }) => (
          <button
            aria-pressed={id === value}
            disabled={disabled}
            key={id}
            onClick={() => {
              if (details.current) details.current.open = false
              summary.current?.focus()
              onChange(id)
            }}
            type="button"
          >
            {text}
            {id === value ? <Check aria-hidden className="size-3.5 shrink-0" /> : null}
          </button>
        ))}
      </div>
    </details>
  )
}
