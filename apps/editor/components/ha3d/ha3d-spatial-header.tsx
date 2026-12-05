import { Box, ChevronDown, Focus, ScanLine } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { HA3D_NAV_BUTTON } from './ha3d-view-menu'

export function Ha3dSpatialHeader({
  name,
  floor,
  onProjects,
  disabled,
  status,
  actions,
  ref,
}: {
  name: string
  floor?: string
  onProjects: () => void
  disabled?: boolean
  status?: ReactNode
  actions: ReactNode
  ref?: Ref<HTMLElement>
}) {
  return (
    <header className="ha3d-spatial-header" ref={ref}>
      <div className="ha3d-spatial-group ha3d-spatial-project">
        <button
          aria-label="Projects"
          className={HA3D_NAV_BUTTON}
          disabled={disabled}
          onClick={onProjects}
          title="Projects"
          type="button"
        >
          <span className="ha3d-spatial-brand">
            <Box aria-hidden className="size-4" />
          </span>
          <ChevronDown aria-hidden className="size-3" />
        </button>
        <div className="ha3d-spatial-project-name">
          <h1 title={name}>{name}</h1>
          {floor ? <p>{floor}</p> : null}
        </div>
        {status ? (
          <div className="ha3d-spatial-save" role="status">
            {status}
          </div>
        ) : null}
      </div>
      <div className="ha3d-spatial-actions-slot">
        <div className="ha3d-spatial-group ha3d-spatial-actions">{actions}</div>
      </div>
    </header>
  )
}

export function Ha3dSpatialCamera({
  angle,
  onCamera,
  mode,
  onSwitchMode,
  switchDisabled,
  cameraDisabled,
  children,
}: {
  angle?: 'iso' | 'top' | 'front' | 'right'
  onCamera: (preset: 'iso' | 'top' | 'fit') => void
  mode: 'dashboard' | 'edit'
  onSwitchMode?: () => void
  switchDisabled?: boolean
  cameraDisabled?: boolean
  children?: ReactNode
}) {
  return (
    <div className="ha3d-spatial-group ha3d-spatial-camera">
      {onSwitchMode ? (
        <nav aria-label="Project mode" className="ha3d-spatial-mode">
          {(['dashboard', 'edit'] as const).map((option) => (
            <button
              aria-current={option === mode ? 'page' : undefined}
              className={HA3D_NAV_BUTTON}
              disabled={switchDisabled && option !== mode}
              key={option}
              onClick={option !== mode ? () => onSwitchMode() : undefined}
              type="button"
            >
              {option === 'dashboard' ? 'Dashboard' : 'Edit'}
            </button>
          ))}
        </nav>
      ) : null}
      {!cameraDisabled ? (
        <>
          {onSwitchMode ? <span aria-hidden className="ha3d-spatial-divider" /> : null}
          <div aria-label="Camera" className="ha3d-spatial-camera-controls" role="group">
            {children ?? (
              <>
                <button
                  aria-pressed={angle === 'iso'}
                  className={HA3D_NAV_BUTTON}
                  onClick={() => onCamera('iso')}
                  type="button"
                >
                  <Box aria-hidden className="size-4" />
                  3D
                </button>
                <button
                  aria-pressed={angle === 'top'}
                  className={HA3D_NAV_BUTTON}
                  onClick={() => onCamera('top')}
                  type="button"
                >
                  <ScanLine aria-hidden className="size-4" />
                  Top
                </button>
              </>
            )}
            <button
              aria-label="Fit scene"
              className={HA3D_NAV_BUTTON}
              onClick={() => onCamera('fit')}
              title="Fit scene"
              type="button"
            >
              <Focus aria-hidden className="size-4" />
            </button>
          </div>
        </>
      ) : null}
    </div>
  )
}
