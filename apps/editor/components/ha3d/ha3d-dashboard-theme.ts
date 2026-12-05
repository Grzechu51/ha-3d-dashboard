import type { CSSProperties } from 'react'

export const HA3D_DASHBOARD_THEME_STYLE = {
  '--ha3d-dashboard-chrome': 'var(--primary-background-color, light-dark(#faf9f7, #1b1c1e))',
  '--ha3d-dashboard-surface':
    'color-mix(in srgb, var(--ha3d-dashboard-chrome) 96%, var(--ha3d-dashboard-text))',
  '--ha3d-dashboard-border':
    'var(--divider-color, color-mix(in srgb, var(--ha3d-dashboard-text) 14%, transparent))',
  '--ha3d-dashboard-text': 'var(--primary-text-color, light-dark(#1f2124, #eceef0))',
  '--ha3d-dashboard-muted': 'var(--secondary-text-color, light-dark(#575b63, #adb0b7))',
  '--ha3d-dashboard-disabled': 'var(--disabled-text-color, #64748b)',
  '--ha3d-dashboard-primary': 'var(--primary-color, #7d9ee6)',
  '--ha3d-dashboard-on-primary': '#141516',
  '--ha3d-dashboard-primary-hover': 'color-mix(in srgb, var(--ha3d-dashboard-primary) 88%, white)',
  '--ha3d-dashboard-primary-soft':
    'color-mix(in srgb, var(--primary-color, #7d9ee6) 18%, transparent)',
  '--ha3d-dashboard-primary-ring':
    'color-mix(in srgb, var(--primary-color, #7d9ee6) 34%, transparent)',
  '--ha3d-dashboard-hover':
    'color-mix(in srgb, var(--primary-text-color, light-dark(#1f2124, #eceef0)) 8%, transparent)',
  '--ha3d-dashboard-warning': 'var(--warning-color, #fbbf24)',
  '--ha3d-dashboard-warning-soft':
    'color-mix(in srgb, var(--warning-color, #fbbf24) 18%, transparent)',
  '--ha3d-dashboard-warning-ring':
    'color-mix(in srgb, var(--warning-color, #fbbf24) 30%, transparent)',
  '--ha3d-dashboard-success': 'var(--success-color, #34d399)',
  '--ha3d-dashboard-error': 'var(--error-color, #f87171)',
  '--ha3d-dashboard-error-soft': 'color-mix(in srgb, var(--error-color, #f87171) 12%, transparent)',
  '--ha3d-dashboard-error-ring': 'color-mix(in srgb, var(--error-color, #f87171) 30%, transparent)',
  '--ha3d-dashboard-light-active':
    'var(--state-light-active-color, var(--accent-color, var(--primary-color, #7d9ee6)))',
  '--ha3d-dashboard-light-active-soft':
    'color-mix(in srgb, var(--state-light-active-color, var(--accent-color, var(--primary-color, #7d9ee6))) 18%, transparent)',
  '--ha3d-dashboard-light-active-ring':
    'color-mix(in srgb, var(--state-light-active-color, var(--accent-color, var(--primary-color, #7d9ee6))) 32%, transparent)',
} as CSSProperties

export const HA3D_EDITOR_THEME_STYLE = {
  ...HA3D_DASHBOARD_THEME_STYLE,
  '--radius': '0.5rem',
  '--background':
    'var(--primary-background-color, var(--ha-card-background, var(--card-background-color, #171717)))',
  '--foreground': 'var(--primary-text-color, light-dark(#1f2124, #eceef0))',
  '--card': 'var(--ha-card-background, var(--card-background-color, #202020))',
  '--card-foreground': 'var(--primary-text-color, light-dark(#1f2124, #eceef0))',
  '--popover': 'var(--ha-card-background, var(--card-background-color, #202020))',
  '--popover-foreground': 'var(--primary-text-color, light-dark(#1f2124, #eceef0))',
  '--primary': 'var(--primary-color, #03a9f4)',
  '--primary-foreground': 'var(--text-primary-color, #ffffff)',
  '--secondary':
    'color-mix(in srgb, var(--ha-card-background, var(--card-background-color, #202020)) 88%, var(--primary-text-color, light-dark(#1f2124, #eceef0)) 12%)',
  '--secondary-foreground': 'var(--primary-text-color, light-dark(#1f2124, #eceef0))',
  '--muted':
    'color-mix(in srgb, var(--ha-card-background, var(--card-background-color, #202020)) 92%, var(--primary-text-color, light-dark(#1f2124, #eceef0)) 8%)',
  '--muted-foreground': 'var(--secondary-text-color, light-dark(#575b63, #adb0b7))',
  '--accent': 'color-mix(in srgb, var(--ha3d-dashboard-chrome) 92%, var(--ha3d-dashboard-text))',
  '--accent-foreground': 'var(--primary-text-color, light-dark(#1f2124, #eceef0))',
  '--destructive': 'var(--error-color, #f87171)',
  '--border': 'var(--divider-color, rgba(255, 255, 255, 0.12))',
  '--input': 'var(--divider-color, rgba(255, 255, 255, 0.16))',
  '--ring': 'var(--primary-color, #03a9f4)',
  '--sidebar': 'var(--ha3d-dashboard-surface)',
  '--sidebar-foreground': 'var(--primary-text-color, light-dark(#1f2124, #eceef0))',
  '--sidebar-primary': 'var(--primary-color, #03a9f4)',
  '--sidebar-primary-foreground': 'var(--text-primary-color, #ffffff)',
  '--sidebar-accent':
    'color-mix(in srgb, var(--ha3d-dashboard-chrome) 92%, var(--ha3d-dashboard-text))',
  '--sidebar-accent-foreground': 'var(--primary-text-color, light-dark(#1f2124, #eceef0))',
  '--sidebar-border': 'var(--divider-color, rgba(255, 255, 255, 0.12))',
  '--sidebar-ring': 'var(--primary-color, #03a9f4)',
} as CSSProperties

export const HA3D_SPATIAL_THEME_STYLE = {
  ...HA3D_DASHBOARD_THEME_STYLE,
  colorScheme: 'dark',
  '--ha3d-spatial-frame': '#181b1a',
  '--ha3d-dashboard-chrome': '#242826',
  '--ha3d-dashboard-surface': '#1c211f',
  '--ha3d-dashboard-border': '#3d4440',
  '--ha3d-dashboard-text': '#f3f3ec',
  '--ha3d-dashboard-muted': '#b0b9b1',
  '--ha3d-dashboard-primary': '#a9c3ae',
  '--ha3d-dashboard-on-primary': '#202d23',
  '--ha3d-dashboard-hover': '#3d463f',
  '--ha3d-dashboard-primary-soft': 'color-mix(in srgb, #a9c3ae 18%, transparent)',
  '--ha3d-dashboard-primary-ring': 'color-mix(in srgb, #a9c3ae 38%, transparent)',
} as CSSProperties

export const HA3D_SPATIAL_EDITOR_THEME_STYLE = {
  ...HA3D_EDITOR_THEME_STYLE,
  ...HA3D_SPATIAL_THEME_STYLE,
  '--background': 'var(--ha3d-spatial-frame)',
  '--foreground': 'var(--ha3d-dashboard-text)',
  '--card': 'var(--ha3d-dashboard-chrome)',
  '--card-foreground': 'var(--ha3d-dashboard-text)',
  '--popover': 'var(--ha3d-dashboard-chrome)',
  '--popover-foreground': 'var(--ha3d-dashboard-text)',
  '--primary': 'var(--ha3d-dashboard-primary)',
  '--primary-foreground': 'var(--ha3d-dashboard-on-primary)',
  '--secondary': 'var(--ha3d-dashboard-surface)',
  '--secondary-foreground': 'var(--ha3d-dashboard-text)',
  '--muted': 'var(--ha3d-dashboard-surface)',
  '--muted-foreground': 'var(--ha3d-dashboard-muted)',
  '--accent': 'var(--ha3d-dashboard-hover)',
  '--accent-foreground': 'var(--ha3d-dashboard-text)',
  '--border': 'var(--ha3d-dashboard-border)',
  '--input': 'var(--ha3d-dashboard-border)',
  '--ring': 'var(--ha3d-dashboard-primary)',
  '--sidebar': 'var(--ha3d-dashboard-chrome)',
  '--sidebar-foreground': 'var(--ha3d-dashboard-text)',
  '--sidebar-primary': 'var(--ha3d-dashboard-primary)',
  '--sidebar-primary-foreground': 'var(--ha3d-dashboard-on-primary)',
  '--sidebar-accent': 'var(--ha3d-dashboard-hover)',
  '--sidebar-accent-foreground': 'var(--ha3d-dashboard-text)',
  '--sidebar-border': 'var(--ha3d-dashboard-border)',
  '--sidebar-ring': 'var(--ha3d-dashboard-primary)',
} as CSSProperties
