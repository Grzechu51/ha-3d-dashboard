import './bootstrap'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { HomeAssistantPanelHostController } from '../lib/ha3d/panel-host-controller'
import { Ha3dNativeApp, type NativeHomeAssistant } from './ha3d-native-app'
import { inspectIconDelivery } from './icon-diagnostics'
import type { HomeAssistantPanelInfo } from './panel-types'

const DEFAULT_STYLESHEET_PATH = '/ha3d_static/ha3d-panel.css'
const FRONTEND_BUILD = Object.freeze({
  version: '__HA3D_FRONTEND_VERSION__',
  buildId: '__HA3D_FRONTEND_BUILD_ID__',
})

export class Ha3dDashboardPanel extends HTMLElement {
  private readonly controller = new HomeAssistantPanelHostController()
  private hassValue: NativeHomeAssistant | null = null
  private narrowValue = false
  private panelValue: HomeAssistantPanelInfo | null = null
  private readonly root: ShadowRoot
  private readonly reactHost: HTMLDivElement
  private readonly stylesheet: HTMLLinkElement
  private readonly hostStyles: HTMLStyleElement
  private buildDiagnostic: HTMLPreElement | null = null
  private reactRoot: Root | null = null
  private resizeObserver: ResizeObserver | null = null
  private resizeFrame: number | null = null
  private teardown: (() => Promise<void>) | null = null
  private pendingTeardown: Promise<void> | null = null

  private readonly handleTeardownChange = (teardown: (() => Promise<void>) | null) => {
    this.teardown = teardown
  }

  private readonly handleViewportResize = () => {
    this.scheduleBoundsSync()
  }

  private readonly showMoreInfo = (entityId: string) => {
    this.dispatchEvent(
      new CustomEvent('hass-more-info', {
        detail: { entityId },
        bubbles: true,
        composed: true,
      }),
    )
  }

  constructor() {
    super()
    this.root = this.attachShadow({ mode: 'open' })

    this.hostStyles = document.createElement('style')
    this.hostStyles.textContent = `
      :host {
        display: block;
        width: 100%;
        max-width: 100%;
        height: 100%;
        max-height: 100%;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
        box-sizing: border-box;
        contain: inline-size layout paint;
      }

      #ha3d-root {
        width: 100%;
        height: 100%;
        max-width: 100%;
        max-height: 100%;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
      }
    `

    this.stylesheet = document.createElement('link')
    this.stylesheet.rel = 'stylesheet'
    this.stylesheet.href = DEFAULT_STYLESHEET_PATH

    this.reactHost = document.createElement('div')
    this.reactHost.id = 'ha3d-root'

    this.root.append(this.hostStyles, this.stylesheet, this.reactHost)
    if (new URLSearchParams(window.location.search).get('ha3dRenderingDebug') === '1') {
      const details = document.createElement('details')
      details.style.cssText =
        'position:absolute;bottom:4px;right:4px;z-index:10000;max-width:calc(100% - 8px);background:#111e;color:#fff;padding:6px;font:12px monospace'
      const summary = document.createElement('summary')
      summary.textContent = 'Frontend build'
      this.buildDiagnostic = document.createElement('pre')
      this.buildDiagnostic.style.cssText =
        'white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0'
      details.append(summary, this.buildDiagnostic)
      const checkIcons = document.createElement('button')
      checkIcons.textContent = 'Check icon delivery'
      const iconDiagnostic = document.createElement('pre')
      iconDiagnostic.style.cssText =
        'max-height:200px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere'
      checkIcons.onclick = async () => {
        checkIcons.disabled = true
        try {
          iconDiagnostic.textContent = JSON.stringify(await inspectIconDelivery(this.root), null, 2)
        } finally {
          checkIcons.disabled = false
        }
      }
      details.append(checkIcons, iconDiagnostic)
      this.root.append(details)
    }
  }

  set hass(value: NativeHomeAssistant) {
    this.hassValue = value
    this.controller.setHass(value)
    this.renderReact()
  }

  get hass(): NativeHomeAssistant | null {
    return this.hassValue
  }

  set narrow(value: boolean) {
    this.narrowValue = Boolean(value)
    this.renderReact()
  }

  get narrow(): boolean {
    return this.narrowValue
  }

  set panel(value: HomeAssistantPanelInfo) {
    this.panelValue = value
    this.refreshStylesheet()
    this.renderReact()
  }

  get panel(): HomeAssistantPanelInfo | null {
    return this.panelValue
  }

  connectedCallback(): void {
    this.dataset.ha3dFrontendVersion = FRONTEND_BUILD.version
    this.dataset.ha3dBuildId = FRONTEND_BUILD.buildId
    this.controller.connect()
    this.refreshStylesheet()
    this.renderReact()

    this.resizeObserver = new ResizeObserver(() => this.scheduleBoundsSync())
    if (this.parentElement) this.resizeObserver.observe(this.parentElement)
    window.addEventListener('resize', this.handleViewportResize)
    this.scheduleBoundsSync()
  }

  disconnectedCallback(): void {
    if (this.teardown && !this.pendingTeardown) {
      this.pendingTeardown = this.teardown()
        .catch((error) => {
          console.error('[ha3d] native detach did not finish saving', error)
        })
        .finally(() => {
          this.pendingTeardown = null
          if (this.isConnected) this.renderReact()
        })
    }
    this.controller.disconnect()
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
    window.removeEventListener('resize', this.handleViewportResize)
    if (this.resizeFrame !== null) {
      cancelAnimationFrame(this.resizeFrame)
      this.resizeFrame = null
    }
    this.reactRoot?.unmount()
    this.reactRoot = null
  }

  private scheduleBoundsSync(): void {
    if (this.resizeFrame !== null) return
    this.resizeFrame = requestAnimationFrame(() => {
      this.resizeFrame = null
      this.syncBoundsToViewport()
    })
  }

  private syncBoundsToViewport(): void {
    if (!this.isConnected) return

    const rect = this.getBoundingClientRect()
    const documentLeft = rect.left + window.scrollX
    const documentTop = rect.top + window.scrollY
    const availableWidth = Math.max(1, window.innerWidth - Math.max(0, documentLeft))
    const availableHeight = Math.max(1, window.innerHeight - Math.max(0, documentTop))

    this.style.width = `${Math.floor(availableWidth)}px`
    this.style.maxWidth = `${Math.floor(availableWidth)}px`
    this.style.height = `${Math.floor(availableHeight)}px`
    this.style.maxHeight = `${Math.floor(availableHeight)}px`
  }

  private refreshStylesheet(): void {
    const assetUrl = this.panelValue?.config?.asset_url
    const version = this.panelValue?.config?.version

    this.stylesheet.href =
      typeof assetUrl === 'string' && assetUrl.startsWith('/')
        ? `${assetUrl}/ha3d-panel.css`
        : typeof version === 'string' && version.length > 0
          ? `${DEFAULT_STYLESHEET_PATH}?v=${encodeURIComponent(version)}`
          : DEFAULT_STYLESHEET_PATH

    if (typeof version === 'string' && version.length > 0) {
      this.dataset.ha3dVersion = version
    } else {
      delete this.dataset.ha3dVersion
    }
    if (this.buildDiagnostic)
      this.buildDiagnostic.textContent = JSON.stringify(
        { executed: FRONTEND_BUILD, configuredVersion: version ?? null },
        null,
        2,
      )
  }

  private renderReact(): void {
    if (!this.isConnected || this.pendingTeardown) return
    this.reactRoot ??= createRoot(this.reactHost)
    this.reactRoot.render(
      createElement(Ha3dNativeApp, {
        buildVersion:
          typeof this.panelValue?.config?.version === 'string'
            ? this.panelValue.config.version
            : null,
        hass: this.hassValue,
        narrow: this.narrowValue,
        onShowMoreInfo: this.showMoreInfo,
        onTeardownChange: this.handleTeardownChange,
      }),
    )
  }
}

if (!customElements.get('ha3d-dashboard-panel')) {
  customElements.define('ha3d-dashboard-panel', Ha3dDashboardPanel)
  Object.defineProperty(window, 'ha3dFrontendBuild', { value: FRONTEND_BUILD, configurable: true })
}
