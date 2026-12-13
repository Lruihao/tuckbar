import './styles.css'
import config from '../app.config.json'
import { api, native, type AppInfo, type MenubarState } from './lib/api'
import {
  DEFAULT_PREFERENCES,
  escapeHtml,
  normalizePreferences,
  type Preferences,
} from './lib/settings'
import { icon, type Icon } from './lib/icons'
import { translate, type Key } from './i18n'
import { routeFromHash, type Page } from './lib/navigation'
import { applyTypography } from './lib/appearance'
import { exportDocument, importDocument } from './lib/config-transfer'
import { renderSettings, THEME_LABELS } from './views/settings'
import { row } from './views/controls'
import { LOCALES } from './shared/locale'
import { presentDialog } from './shared/dialog'
import { enhanceSelects } from './shared/select-control'

type UpdateState = 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'error'
const root = document.querySelector<HTMLDivElement>('#app')!
const lifecycle = new AbortController()
let unlistenClose: (() => void) | undefined
let unlistenMenubar: (() => void) | undefined
let dismissDialog: (() => void) | undefined
let disposeSelects: (() => void) | undefined
let preferences = { ...DEFAULT_PREFERENCES }
let menubar: MenubarState = { collapsed: false, autoCollapse: true, autoCollapseSeconds: 10 }
let launchAtLogin = false
let info: AppInfo = {
  name: config.name,
  version: config.version,
  platform: 'web',
  architecture: '',
  debug: true,
  updatesReady: false,
}
let page: Page = routeFromHash(location.hash).page
let settingsPage = routeFromHash(location.hash).section
let saveState: 'ready' | 'saving' | 'saved' | 'error' = 'ready'
let pendingSave: Promise<void> = Promise.resolve()
let loadFailed = false
let closing = false
let saveRequest = 0
let updateState: UpdateState = 'idle'
let updateVersion = '',
  updateNotes = '',
  updateProgress = ''
let update: import('@tauri-apps/plugin-updater').Update | null = null
let configurationUrl = ''
let transferBusy = false
let transferMessage: Key | null = null
let importedPreferences: Preferences | null = null
let resetRequested = false
let dialogOrigin = '[data-import-file]'
let browserFullscreenDenied = false
let menuLocale: Preferences['locale'] | undefined
let pendingMenu: Promise<void> = Promise.resolve()
let menuFailed = false
const PAGE_LABELS: Record<Page, Key> = { menu: '菜单栏', settings: '设置' }
const WINDOW_LABELS = {
  minimize: '最小化',
  maximize: '最大化',
  fullscreen: '全屏',
  close: '关闭',
} as const
const colorScheme = matchMedia('(prefers-color-scheme: dark)')
const t = (key: Key, params?: Record<string, string>) => translate(preferences.locale, key, params)
const h = escapeHtml

function applyAppearance() {
  syncNativeMenu()
  applyTypography(preferences)
  document.documentElement.dataset.theme =
    preferences.theme === 'system' ? (colorScheme.matches ? 'dark' : 'light') : preferences.theme
  document.documentElement.dataset.reduceMotion = String(preferences.reduceMotion)
  document.documentElement.lang = preferences.locale
  if (native)
    void import('@tauri-apps/api/window').then(({ getCurrentWindow }) =>
      getCurrentWindow().setTheme(preferences.theme === 'system' ? null : preferences.theme),
    )
  try {
    localStorage.setItem(`${config.identifier}.theme`, preferences.theme)
  } catch {
    /* Native preferences remain authoritative. */
  }
}

function syncNativeMenu(force = false) {
  if (!native || info.platform !== 'macos' || (!force && menuLocale === preferences.locale)) return
  const locale = preferences.locale
  menuLocale = locale
  pendingMenu = pendingMenu.then(async () => {
    if (lifecycle.signal.aborted || locale !== menuLocale) return
    try {
      await api.syncNativeMenu({
        about: t('关于'),
        quit: t('退出'),
        input: t('输入'),
        window: t('窗口'),
        hide: t('隐藏'),
        hide_others: t('隐藏其他'),
        undo: t('撤销'),
        redo: t('重做'),
        cut: t('剪切'),
        copy: t('复制'),
        paste: t('粘贴'),
        select_all: t('全选'),
        minimize: t('最小化'),
        fullscreen: t('全屏'),
        close: t('关闭'),
      })
      await api.syncTrayMenu({
        expand: t('展开图标'),
        collapse: t('收起图标'),
        reclaim: t('临时腾出空间'),
        pause: t('暂停自动收起'),
        settings: t('打开设置'),
        quit: t('退出应用', { name: info.name }),
      })
      menuFailed = false
    } catch {
      menuFailed = true
    }
    renderStatus()
  })
}

function navigate(next: Page) {
  page = next
  location.hash = `/${next}${next === 'settings' ? '/' + settingsPage : ''}`
  render()
  document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
}

async function patch(value: Partial<Preferences>, replace = false): Promise<boolean> {
  if (loadFailed && !replace) return false
  if (replace) loadFailed = false
  preferences = normalizePreferences(replace ? value : { ...preferences, ...value })
  const snapshot = { ...preferences }
  const request = ++saveRequest
  applyAppearance()
  saveState = 'saving'
  render()
  const transaction = pendingSave.catch(() => {}).then(() => api.savePreferences(snapshot))
  pendingSave = transaction
  let saved = false
  try {
    await transaction
    saved = true
    if (request === saveRequest) saveState = 'saved'
  } catch {
    if (request === saveRequest) saveState = 'error'
  }
  if (request === saveRequest) renderStatus()
  return saved
}

function menuPage() {
  const folded = menubar.collapsed
  return `<section class="menu-page">
    <h1 tabindex="-1">${h(t('菜单栏收纳'))}</h1>
    <p class="menu-intro">${h(t('菜单栏收纳说明'))}</p>
    <div class="fold-card ${folded ? 'folded' : ''}" role="status" aria-label="${h(t('菜单栏状态'))}">
      <div class="fold-state"><span class="fold-dot" aria-hidden="true"></span><div><strong>${h(t(folded ? '已收起' : '已展开'))}</strong><p>${h(t('自动收起说明'))}</p></div></div>
      <button class="button primary" data-toggle-menubar ${native ? '' : 'disabled'} title="${h(native ? t(folded ? '展开图标' : '收起图标') : t('浏览器不支持菜单栏'))}">${icon(folded ? 'unfold' : 'fold', 16)}${h(t(folded ? '展开图标' : '收起图标'))}</button>
    </div>
    <section class="guide">
      <h2>${h(t('调整收纳范围'))}</h2>
      <p>${h(native ? t('收纳范围说明') : t('浏览器不支持菜单栏'))}</p>
      ${native ? `<p class="guide-hint">${h(t('收纳范围提示'))}</p>` : ''}
      ${native && info.platform === 'macos' ? `<p class="guide-hint">${h(t('临时腾出空间说明'))}</p>` : ''}
    </section>
  </section>`
}

function updatesView() {
  const label: Key =
    updateState === 'checking'
      ? '正在检查更新'
      : updateState === 'downloading'
        ? '正在下载'
        : updateState === 'available'
          ? '下载并重启'
          : '检查更新'
  const busy = updateState === 'checking' || updateState === 'downloading'
  const hint = !info.updatesReady
    ? t('更新未配置')
    : updateState === 'current'
      ? t('已是最新版本')
      : updateState === 'error'
        ? t('更新失败')
        : updateState === 'available'
          ? t('发现新版本', { version: updateVersion })
          : ''
  return `${row(h(t('更新')), `<button class="button secondary" data-update ${!info.updatesReady || busy ? 'disabled' : ''}>${icon('refresh', 15)}${h(t(label, { progress: updateProgress }))}</button>`, h(hint))}${updateState === 'available' && updateNotes ? `<div class="release-notes"><h3>${h(t('本次更新'))}</h3><p>${h(updateNotes)}</p></div>` : ''}`
}

function renderStatus() {
  if (lifecycle.signal.aborted) return
  const status = document.querySelector('#save-status')
  if (!status) return
  status.innerHTML =
    loadFailed || saveState === 'error'
      ? `<span class="danger">${h(t(loadFailed ? '读取失败' : '保存失败'))}</span><button class="text-button" data-retry-save>${h(t('重试'))}</button>`
      : menuFailed
        ? `<span class="danger">${h(t('菜单更新失败'))}</span><button class="text-button" data-retry-menu>${h(t('重试'))}</button>`
        : `<span>${h(t(saveState === 'ready' ? '就绪' : saveState === 'saving' ? '正在保存' : '已保存'))}</span>`
  status.querySelector('[data-retry-menu]')?.addEventListener('click', () => syncNativeMenu(true))
  status.querySelector('[data-retry-save]')?.addEventListener('click', () => {
    if (loadFailed) void start()
    else void patch({})
  })
}

function browserFullscreenSupported(): boolean {
  return Boolean(
    document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function',
  )
}
function windowButtons(): string {
  return (['minimize', 'maximize', 'fullscreen', 'close'] as const)
    .map((action) => {
      const disabled =
        !native &&
        (action !== 'fullscreen' || browserFullscreenDenied || !browserFullscreenSupported())
      const hint = disabled
        ? action === 'fullscreen'
          ? '浏览器全屏不可用'
          : '仅桌面可用'
        : WINDOW_LABELS[action]
      return `<button class="window-button ${action === 'close' ? 'close-window' : ''}" data-window="${action}" aria-label="${h(t(WINDOW_LABELS[action]))}" title="${h(t(hint))}" ${disabled ? 'disabled' : ''}>${icon(action, 14)}</button>`
    })
    .join('')
}

function render() {
  if (lifecycle.signal.aborted) return
  disposeSelects?.()
  dismissDialog?.()
  dismissDialog = undefined
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const focusAttribute = [
    'data-theme-choice',
    'data-switch',
    'data-language',
    'data-section',
    'data-preference',
    'data-custom-font',
    'data-launch-at-login',
  ].find((attribute) => active?.hasAttribute(attribute))
  const focusValue = focusAttribute ? active?.getAttribute(focusAttribute) : null
  const name = h(info.name)
  root.innerHTML = `<a class="skip-link" href="#main-content">${h(t('跳到内容'))}</a>
    <header class="titlebar ${info.platform === 'macos' ? 'mac' : ''}" data-tauri-drag-region><span class="window-title" data-tauri-drag-region>${name}</span><span class="titlebar-page" data-tauri-drag-region>${h(t(PAGE_LABELS[page]))}</span>${info.platform !== 'macos' ? `<div class="window-controls">${windowButtons()}</div>` : ''}</header>
    <div class="workspace"><aside class="sidebar"><div class="sidebar-brand"><span class="brand-icon">${icon('fold', 21)}</span><span>${name}</span></div><nav aria-label="${name}">${(['menu'] as const).map((item) => `<button class="nav-item" data-page="${item}" aria-label="${h(t(PAGE_LABELS[item]))}" aria-current="${page === item ? 'page' : 'false'}" title="${h(t(PAGE_LABELS[item]))}">${icon(item === 'menu' ? 'panelTop' : 'settings')}<span>${h(t(PAGE_LABELS[item]))}</span><kbd>1</kbd></button>`).join('')}</nav><div class="sidebar-bottom"><button class="nav-item" data-page="settings" aria-label="${h(t('设置'))}" aria-current="${page === 'settings' ? 'page' : 'false'}" title="${h(t('设置'))}">${icon('settings')}<span>${h(t('设置'))}</span><kbd>,</kbd></button><span class="sidebar-version">v${h(info.version)}</span></div></aside><main id="main-content" tabindex="-1">${page === 'menu' ? menuPage() : renderSettings({ preferences, info, section: settingsPage, loadFailed, updates: updatesView(), transferBusy, transferMessage, configurationUrl, launchAtLogin })}</main></div>
    <footer class="statusbar"><div id="save-status" role="status" aria-live="polite"></div><span>${info.platform === 'macos' ? 'macOS' : info.platform === 'windows' ? 'Windows' : info.platform === 'linux' ? 'Linux' : 'Web'}</span></footer>${configurationDialog()}`
  renderStatus()
  root.querySelector('.skip-link')?.addEventListener('click', (event) => {
    event.preventDefault()
    root.querySelector<HTMLElement>('#main-content')?.focus()
  })
  root
    .querySelectorAll<HTMLElement>('[data-page]')
    .forEach((button) =>
      button.addEventListener('click', () => navigate(button.dataset.page as Page)),
    )
  root.querySelectorAll<HTMLElement>('[data-section]').forEach((button) =>
    button.addEventListener('click', () => {
      settingsPage = routeFromHash('#/settings/' + button.dataset.section).section
      location.hash = '/settings/' + settingsPage
      render()
    }),
  )
  root.querySelectorAll<HTMLElement>('[data-theme-choice]').forEach((button) =>
    button.addEventListener('click', () => {
      void patch({ theme: button.dataset.themeChoice as Preferences['theme'] })
    }),
  )
  root.querySelectorAll<HTMLElement>('[data-switch]').forEach((button) =>
    button.addEventListener('click', () => {
      if (!button.hasAttribute('disabled'))
        void patch({ [button.dataset.switch!]: !preferences[button.dataset.switch!] })
    }),
  )
  root.querySelector<HTMLElement>('[data-launch-at-login]')?.addEventListener('click', (event) => {
    const button = event.currentTarget as HTMLButtonElement
    if (button.hasAttribute('disabled')) return
    button.disabled = true
    const next = !launchAtLogin
    void api
      .setLaunchAtLogin(next)
      .then(() => {
        launchAtLogin = next
        render()
      })
      .catch(() => {
        button.disabled = false
      })
  })
  root.querySelector<HTMLSelectElement>('[data-language]')?.addEventListener('change', (event) => {
    void patch({ locale: (event.target as HTMLSelectElement).value as Preferences['locale'] })
  })
  root.querySelectorAll<HTMLSelectElement>('[data-preference]').forEach((select) =>
    select.addEventListener('change', () => {
      const key = select.dataset.preference!
      void patch({
        [key]:
          key === 'fontSize' || key === 'fontWeight' || key === 'autoCollapseSeconds'
            ? Number(select.value)
            : select.value,
      })
    }),
  )
  root
    .querySelector<HTMLInputElement>('[data-custom-font]')
    ?.addEventListener('change', (event) => {
      void patch({ customFont: (event.target as HTMLInputElement).value })
    })
  root.querySelector<HTMLElement>('[data-toggle-menubar]')?.addEventListener('click', (event) => {
    if (!native) return
    const button = event.currentTarget as HTMLButtonElement
    button.disabled = true
    void api
      .toggleMenubar()
      .then((state) => {
        menubar = state
        render()
      })
      .catch(() => {
        button.disabled = false
      })
  })
  root.querySelector('[data-export]')?.addEventListener('click', () => {
    void exportSettings()
  })
  root.querySelector('[data-import-file]')?.addEventListener('click', () => {
    dialogOrigin = '[data-import-file]'
    void stageImport(() => api.importSettingsFile(t('配置文件')))
  })
  root.querySelector<HTMLFormElement>('[data-import-url]')?.addEventListener('submit', (event) => {
    event.preventDefault()
    const value = root.querySelector<HTMLInputElement>('#settings-url')!.value
    configurationUrl = value
    dialogOrigin = '[data-import-url] button'
    void stageImport(() => api.readSettingsUrl(value))
  })
  root.querySelector('[data-reset]')?.addEventListener('click', () => {
    dialogOrigin = '[data-reset]'
    resetRequested = true
    render()
  })
  root.querySelector('[data-dialog-cancel]')?.addEventListener('click', closeConfigurationDialog)
  root.querySelector('[data-dialog-apply]')?.addEventListener('click', async () => {
    const wasReset = resetRequested
    const next = resetRequested ? DEFAULT_PREFERENCES : importedPreferences
    importedPreferences = null
    resetRequested = false
    if (next) {
      transferMessage = null
      const saved = await patch(next, true)
      transferMessage = saved ? (wasReset ? null : '配置已导入') : '保存失败'
      render()
      root.querySelector<HTMLElement>(dialogOrigin)?.focus({ preventScroll: true })
    }
  })
  disposeSelects = enhanceSelects(root)
  if (focusAttribute)
    root
      .querySelector<HTMLElement>(
        `[${focusAttribute}${focusValue ? `="${CSS.escape(focusValue)}"` : ''}]:not(select)`,
      )
      ?.focus({ preventScroll: true })
  const dialog = root.querySelector<HTMLDialogElement>('#configuration-dialog')
  if (dialog) {
    dialog.addEventListener('cancel', closeConfigurationDialog)
    dismissDialog = presentDialog(dialog)
  }
  root.querySelector('[data-update]')?.addEventListener('click', () => {
    void (updateState === 'available' ? installUpdate() : checkUpdate())
  })
  if (native)
    root
      .querySelector<HTMLAnchorElement>('.icon-button[href]')
      ?.addEventListener('click', (event) => {
        event.preventDefault()
        void api.openRepository()
      })
  root.querySelectorAll<HTMLElement>('[data-window]').forEach((button) =>
    button.addEventListener('click', () => {
      void windowAction(button.dataset.window as Icon)
    }),
  )
}

function configurationDialog(): string {
  if (!importedPreferences && !resetRequested) return ''
  const candidate = importedPreferences
  return `<dialog id="configuration-dialog" aria-labelledby="configuration-dialog-title"><h2 id="configuration-dialog-title">${h(t(resetRequested ? '恢复确认' : '导入预览'))}</h2><p>${h(t(resetRequested ? '恢复说明' : '导入确认说明'))}</p>${candidate ? `<dl class="import-summary"><dt>${h(t('主题'))}</dt><dd>${h(t(THEME_LABELS[candidate.theme]))}</dd><dt>${h(t('语言'))}</dt><dd>${h(LOCALES.find((locale) => locale.id === candidate.locale)!.label)}</dd><dt>${h(t('字体大小'))}</dt><dd>${candidate.fontSize}px</dd></dl>` : ''}<div class="dialog-actions"><button class="button secondary" data-dialog-cancel>${h(t('取消'))}</button><button class="button primary" data-dialog-apply>${h(t(resetRequested ? '确认恢复' : '应用配置'))}</button></div></dialog>`
}
function closeConfigurationDialog() {
  importedPreferences = null
  resetRequested = false
  render()
  root.querySelector<HTMLElement>(dialogOrigin)?.focus({ preventScroll: true })
}
async function stageImport(read: () => Promise<unknown | null>) {
  if (transferBusy) return
  transferBusy = true
  transferMessage = null
  render()
  try {
    const value = await read()
    if (value !== null) importedPreferences = importDocument(value)
  } catch {
    transferMessage = '配置导入失败'
  } finally {
    transferBusy = false
    render()
  }
}
async function exportSettings() {
  if (transferBusy) return
  transferBusy = true
  transferMessage = null
  render()
  try {
    await pendingSave.catch(() => {})
    if (await api.exportSettings(exportDocument(preferences), t('导出配置')))
      transferMessage = '配置已导出'
  } catch {
    transferMessage = '配置导出失败'
  } finally {
    transferBusy = false
    render()
  }
}

async function windowAction(action: Icon) {
  if (!native) {
    if (action === 'fullscreen' && browserFullscreenSupported() && !browserFullscreenDenied) {
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      } catch {
        browserFullscreenDenied = true
        render()
        root.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
      }
    }
    return
  }
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  const window = getCurrentWindow()
  if (action === 'minimize') await window.minimize()
  if (action === 'maximize') await window.toggleMaximize()
  if (action === 'close') {
    await pendingSave.catch(() => {})
    await window.close()
  }
  if (action === 'fullscreen') await window.setFullscreen(!(await window.isFullscreen()))
}

async function checkUpdate() {
  if (!info.updatesReady || updateState === 'checking' || updateState === 'downloading') return
  updateState = 'checking'
  render()
  try {
    if (update) {
      await update.close()
      update = null
    }
    const { check } = await import('@tauri-apps/plugin-updater')
    update = await check({ timeout: 15_000 })
    updateState = update ? 'available' : 'current'
    updateVersion = update?.version ?? ''
    updateNotes = update?.body ?? ''
  } catch {
    updateState = 'error'
  }
  render()
}

async function installUpdate() {
  if (!update || updateState !== 'available') return
  updateState = 'downloading'
  updateProgress = ''
  render()
  let downloaded = 0,
    total = 0
  try {
    await pendingSave
    await update.downloadAndInstall((event) => {
      if (event.event === 'Started') total = event.data.contentLength ?? 0
      if (event.event === 'Progress') downloaded += event.data.chunkLength
      updateProgress = total
        ? `${Math.min(100, Math.round((downloaded / total) * 100))}%`
        : `${Math.round(downloaded / 1024)} KB`
      if (page === 'settings' && settingsPage === 'about') {
        const button = root.querySelector('[data-update]')
        if (button) button.textContent = t('正在下载', { progress: updateProgress })
      }
    })
    await api.restart()
  } catch {
    updateState = 'error'
    render()
  }
}

// Tauri owns drag and platform-specific double-click behavior for these regions.
// Re-registering those gestures would drag/toggle the same native window twice.
document.addEventListener(
  'keydown',
  (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.isComposing)
      return
    if (['1', ','].includes(event.key)) {
      event.preventDefault()
      navigate(event.key === '1' ? 'menu' : 'settings')
    }
  },
  { signal: lifecycle.signal },
)
colorScheme.addEventListener(
  'change',
  () => {
    if (preferences.theme === 'system') applyAppearance()
  },
  { signal: lifecycle.signal },
)
window.addEventListener(
  'hashchange',
  () => {
    const route = routeFromHash(location.hash)
    if (route.page !== page || route.section !== settingsPage) {
      page = route.page
      settingsPage = route.section
      render()
    }
  },
  { signal: lifecycle.signal },
)
window.addEventListener(
  'pagehide',
  () => {
    if (update) void update.close()
  },
  { signal: lifecycle.signal },
)

function listenMenubarState() {
  if (!native) return
  void import('@tauri-apps/api/event')
    .then(({ listen }) =>
      listen<MenubarState>('tuckbar:state', (event) => {
        menubar = { ...menubar, ...event.payload }
        render()
      }),
    )
    .then((unlisten) => {
      if (lifecycle.signal.aborted) unlisten()
      else unlistenMenubar = unlisten
    })
    .catch(() => {})
}

async function start() {
  const results = await Promise.allSettled([
    api.info(),
    api.loadPreferences(),
    api.menubarState(),
    api.launchAtLogin(),
  ])
  if (results[0].status === 'fulfilled') info = results[0].value
  loadFailed = results[1].status === 'rejected'
  if (results[1].status === 'fulfilled') {
    preferences = results[1].value
    saveState = 'ready'
  }
  if (results[2].status === 'fulfilled') menubar = results[2].value
  if (results[3].status === 'fulfilled') launchAtLogin = results[3].value
  document.title = info.name
  listenMenubarState()
  applyAppearance()
  render()
  if (
    info.updatesReady &&
    preferences.checkUpdatesOnLaunch &&
    Date.now() - preferences.lastUpdateCheckAt > 24 * 60 * 60 * 1000
  ) {
    await patch({ lastUpdateCheckAt: Date.now() })
    void checkUpdate()
  }
}
void start()
if (native)
  void import('@tauri-apps/api/window')
    .then(({ getCurrentWindow }) => {
      const window = getCurrentWindow()
      return window.onCloseRequested(async (event) => {
        event.preventDefault()
        if (closing) return
        closing = true
        try {
          await pendingSave
          await window.destroy()
        } catch {
          closing = false
          saveState = 'error'
          renderStatus()
        }
      })
    })
    .then((unlisten) => {
      if (lifecycle.signal.aborted) unlisten()
      else unlistenClose = unlisten
    })
export function disposeApplication(): void {
  lifecycle.abort()
  disposeSelects?.()
  dismissDialog?.()
  unlistenClose?.()
  unlistenMenubar?.()
  if (update) void update.close()
}
if (import.meta.hot) import.meta.hot.dispose(disposeApplication)
