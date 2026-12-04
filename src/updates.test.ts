import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import config from '../app.config.json'
import { DEFAULT_PREFERENCES } from './lib/settings'
import { translate } from './i18n'

let dispose: (() => void) | undefined
const check = vi.fn()
const save = vi.fn()
const restart = vi.fn()
type Progress =
  | { event: 'Started'; data: { contentLength: number } }
  | { event: 'Progress'; data: { chunkLength: number } }

beforeEach(() => {
  vi.resetModules()
  check.mockReset()
  save.mockReset().mockResolvedValue(undefined)
  restart.mockReset().mockResolvedValue(undefined)
  localStorage.clear()
  location.hash = ''
  document.body.innerHTML = '<div id="app"></div>'
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn() }))
  vi.stubGlobal('CSS', { escape: (text: string) => text })
  vi.doMock('@tauri-apps/plugin-updater', () => ({ check }))
  vi.doMock('./lib/api', () => ({
    native: false,
    api: {
      info: async () => ({
        name: config.name,
        version: config.version,
        platform: 'macos',
        architecture: 'aarch64',
        debug: false,
        updatesReady: true,
      }),
      loadPreferences: async () => ({ ...DEFAULT_PREFERENCES, locale: 'zh-CN' }),
      savePreferences: save,
      restart,
      menubarState: async () => ({
        collapsed: false,
        autoCollapse: true,
        autoCollapseSeconds: 10,
      }),
      launchAtLogin: async () => false,
      setLaunchAtLogin: async () => undefined,
    },
  }))
})
afterEach(() => {
  dispose?.()
  dispose = undefined
  vi.doUnmock('./lib/api')
  vi.doUnmock('@tauri-apps/plugin-updater')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function boot() {
  dispose = (await import('./main')).disposeApplication
  await vi.waitFor(() => expect(document.querySelector('.menu-page')).not.toBeNull())
  document.querySelector<HTMLButtonElement>('[data-page="settings"]')!.click()
  document.querySelector<HTMLButtonElement>('[data-section="appearance"]')!.click()
}
function about() {
  document.querySelector<HTMLButtonElement>('[data-section="about"]')!.click()
}
function clickUpdate() {
  document.querySelector<HTMLButtonElement>('[data-update]')!.click()
}
async function available() {
  await vi.waitFor(() =>
    expect(document.querySelector('[data-update]')?.textContent).toContain('下载并重启'),
  )
}
function nextUpdate(body = 'Latest release notes') {
  const [major, minor] = config.version.split('.')
  return {
    version: `${major}.${Number(minor) + 1}.0`,
    body,
    close: vi.fn().mockResolvedValue(undefined),
    downloadAndInstall: vi.fn(async (progress: (event: Progress) => void) => {
      progress({ event: 'Started', data: { contentLength: 1024 } })
      progress({ event: 'Progress', data: { chunkLength: 1024 } })
    }),
  }
}

it('only checks on request and shows the available release notes as text without installing', async () => {
  const update = nextUpdate('<img src="x" onerror="run()">')
  check.mockResolvedValue(update)
  await boot()
  about()
  expect(check).not.toHaveBeenCalled()
  clickUpdate()
  await available()
  expect(check).toHaveBeenCalledWith({ timeout: 15_000 })
  expect(document.querySelector('.release-notes')?.textContent).toContain(update.body)
  expect(document.querySelector('.release-notes img')).toBeNull()
  expect(update.downloadAndInstall).not.toHaveBeenCalled()
  expect(restart).not.toHaveBeenCalled()
})

it('does not restart after updater failure and releases the old update before retrying a current feed', async () => {
  const update = nextUpdate()
  update.downloadAndInstall.mockRejectedValueOnce(new Error('verification failed'))
  check.mockResolvedValueOnce(update).mockResolvedValueOnce(null)
  await boot()
  about()
  clickUpdate()
  await available()
  clickUpdate()
  await vi.waitFor(() =>
    expect(document.querySelector('main')?.textContent).toContain(translate('zh-CN', '更新失败')),
  )
  expect(restart).not.toHaveBeenCalled()
  clickUpdate()
  await vi.waitFor(() =>
    expect(document.querySelector('main')?.textContent).toContain('已是最新版本'),
  )
  expect(update.close).toHaveBeenCalledOnce()
  expect(document.querySelector('.release-notes')).toBeNull()
})

it('waits for pending settings before the requested installation and restart', async () => {
  const update = nextUpdate()
  check.mockResolvedValue(update)
  let finishSave!: () => void
  save.mockReturnValueOnce(new Promise<void>((resolve) => (finishSave = resolve)))
  await boot()
  document.querySelector<HTMLButtonElement>('[data-theme-choice="dark"]')!.click()
  about()
  clickUpdate()
  await available()
  clickUpdate()
  await vi.waitFor(() =>
    expect(document.querySelector('[data-update]')?.textContent).toContain('下载'),
  )
  expect(update.downloadAndInstall).not.toHaveBeenCalled()
  expect(restart).not.toHaveBeenCalled()
  finishSave()
  await vi.waitFor(() => expect(restart).toHaveBeenCalledOnce())
  expect(update.downloadAndInstall).toHaveBeenCalledOnce()
  expect(document.querySelector('[data-update]')?.textContent).toContain('100%')
})

it('blocks installation and restart when pending settings could not be saved', async () => {
  const update = nextUpdate()
  check.mockResolvedValue(update)
  save.mockRejectedValueOnce(new Error('disk full'))
  await boot()
  document.querySelector<HTMLButtonElement>('[data-theme-choice="dark"]')!.click()
  await vi.waitFor(() =>
    expect(document.querySelector('#save-status')?.textContent).toContain(
      translate('zh-CN', '保存失败'),
    ),
  )
  about()
  clickUpdate()
  await available()
  clickUpdate()
  await vi.waitFor(() =>
    expect(document.querySelector('main')?.textContent).toContain(translate('zh-CN', '更新失败')),
  )
  expect(update.downloadAndInstall).not.toHaveBeenCalled()
  expect(restart).not.toHaveBeenCalled()
})
