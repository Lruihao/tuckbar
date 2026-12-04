import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import config from '../app.config.json'
import { DEFAULT_PREFERENCES } from './lib/settings'

type CloseEvent = { preventDefault(): void }
let requestClose: ((event: CloseEvent) => Promise<void>) | undefined
let dispose: (() => void) | undefined
const save = vi.fn()
const destroy = vi.fn()

beforeEach(() => {
  vi.resetModules()
  requestClose = undefined
  save.mockReset().mockResolvedValue(undefined)
  destroy.mockReset().mockResolvedValue(undefined)
  location.hash = ''
  document.body.innerHTML = '<div id="app"></div>'
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn() }))
  vi.stubGlobal('CSS', { escape: (text: string) => text })
  vi.doMock('@tauri-apps/api/window', () => ({
    getCurrentWindow: () => ({
      setTheme: vi.fn().mockResolvedValue(undefined),
      destroy,
      onCloseRequested: async (handler: typeof requestClose) => {
        requestClose = handler
        return vi.fn()
      },
    }),
  }))
  vi.doMock('./lib/api', () => ({
    native: true,
    api: {
      info: async () => ({
        name: config.name,
        version: config.version,
        platform: 'macos',
        architecture: 'aarch64',
        debug: false,
        updatesReady: false,
      }),
      loadPreferences: async () => ({ ...DEFAULT_PREFERENCES, locale: 'zh-CN' }),
      savePreferences: save,
      syncNativeMenu: vi.fn().mockResolvedValue(undefined),
      syncTrayMenu: vi.fn().mockResolvedValue(undefined),
      menubarState: async () => ({
        collapsed: false,
        autoCollapse: true,
        autoCollapseSeconds: 10,
      }),
      toggleMenubar: async () => ({
        collapsed: true,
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
  vi.doUnmock('@tauri-apps/api/window')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function boot() {
  dispose = (await import('./main')).disposeApplication
  await vi.waitFor(() => expect(requestClose).toBeTypeOf('function'))
  document.querySelector<HTMLButtonElement>('[data-page="settings"]')!.click()
  document.querySelector<HTMLButtonElement>('[data-section="appearance"]')!.click()
}

it('waits for pending saves and coalesces repeated native close requests', async () => {
  let finishSave!: () => void
  save.mockReturnValueOnce(new Promise<void>((resolve) => (finishSave = resolve)))
  await boot()
  document.querySelector<HTMLButtonElement>('[data-theme-choice="dark"]')!.click()
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce())
  const event = { preventDefault: vi.fn() }
  const closing = requestClose!(event)
  await requestClose!(event)
  expect(event.preventDefault).toHaveBeenCalledTimes(2)
  expect(destroy).not.toHaveBeenCalled()
  finishSave()
  await closing
  expect(destroy).toHaveBeenCalledOnce()
})

it('keeps the window after a failed save and closes after an explicit successful retry', async () => {
  save.mockRejectedValueOnce(new Error('disk full'))
  await boot()
  document.querySelector<HTMLButtonElement>('[data-theme-choice="dark"]')!.click()
  await vi.waitFor(() => expect(document.querySelector('[data-retry-save]')).not.toBeNull())
  const event = { preventDefault: vi.fn() }
  await requestClose!(event)
  expect(destroy).not.toHaveBeenCalled()
  document.querySelector<HTMLButtonElement>('[data-retry-save]')!.click()
  await vi.waitFor(() =>
    expect(document.querySelector('#save-status')?.textContent).toContain('已保存'),
  )
  await requestClose!(event)
  expect(destroy).toHaveBeenCalledOnce()
})
