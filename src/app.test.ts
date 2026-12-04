import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import config from '../app.config.json'
import { translate } from './i18n'
let dispose: (() => void) | undefined
let requestFullscreen = vi.fn()
const fullscreenDescriptor = Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled')
const requestFullscreenDescriptor = Object.getOwnPropertyDescriptor(
  document.documentElement,
  'requestFullscreen',
)

beforeEach(() => {
  vi.doUnmock('./lib/api')
  vi.resetModules()
  localStorage.clear()
  location.hash = ''
  document.body.innerHTML = '<div id="app"></div>'
  requestFullscreen = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
  Object.defineProperty(document.documentElement, 'requestFullscreen', {
    configurable: true,
    value: requestFullscreen,
  })
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  vi.stubGlobal('CSS', { escape: (text: string) => text })
})
afterEach(() => {
  dispose?.()
  dispose = undefined
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  if (fullscreenDescriptor)
    Object.defineProperty(document, 'fullscreenEnabled', fullscreenDescriptor)
  else Reflect.deleteProperty(document, 'fullscreenEnabled')
  if (requestFullscreenDescriptor)
    Object.defineProperty(
      document.documentElement,
      'requestFullscreen',
      requestFullscreenDescriptor,
    )
  else Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
})
async function boot() {
  const application = await import('./main')
  dispose = application.disposeApplication
  await vi.waitFor(() => expect(document.querySelector('.menu-page')).not.toBeNull())
}
it('defaults language and appearance to the user system when no preferences exist', async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB'])
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn() }))
  await boot()
  expect(document.documentElement.lang).toBe('en')
  expect(document.documentElement.dataset.theme).toBe('dark')
})
it('opens settings, persists theme and language, and keeps keyboard focus', async () => {
  await boot()
  expect(document.querySelector<HTMLButtonElement>('[data-toggle-menubar]')?.disabled).toBe(true)
  document.querySelector<HTMLButtonElement>('[data-page="settings"]')!.click()
  document.querySelector<HTMLButtonElement>('[data-section="appearance"]')!.click()
  const dark = document.querySelector<HTMLButtonElement>('[data-theme-choice="dark"]')!
  dark.focus()
  dark.click()
  await vi.waitFor(() =>
    expect(JSON.parse(localStorage.getItem(`${config.identifier}.preferences`)!).theme).toBe(
      'dark',
    ),
  )
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect((document.activeElement as HTMLElement).dataset.themeChoice).toBe('dark')
  document.querySelector<HTMLButtonElement>('[data-section="general"]')!.click()
  const language = document.querySelector<HTMLSelectElement>('[data-language]')!
  language.value = 'en'
  language.dispatchEvent(new Event('change'))
  expect(document.querySelector('h1')?.textContent).toBe('Settings')
})
it('applies typography immediately and previews compatible imports before replacing saved preferences', async () => {
  await boot()
  document.querySelector<HTMLButtonElement>('[data-page="settings"]')!.click()
  document.querySelector<HTMLButtonElement>('[data-section="appearance"]')!.click()
  const weight = document.querySelector<HTMLSelectElement>('[data-preference="fontWeight"]')!
  weight.value = '700'
  weight.dispatchEvent(new Event('change'))
  document.querySelector<HTMLButtonElement>('[data-switch="fontItalic"]')!.click()
  expect(document.documentElement.style.getPropertyValue('--font-weight')).toBe('700')
  expect(document.documentElement.style.getPropertyValue('--font-style')).toBe('italic')
  await vi.waitFor(() =>
    expect(JSON.parse(localStorage.getItem(`${config.identifier}.preferences`)!).fontItalic).toBe(
      true,
    ),
  )
  document.querySelector<HTMLButtonElement>('[data-section="configuration"]')!.click()
  const future = { retained: true }
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          format: 'tuckbar.preferences',
          preferences: { schemaVersion: 7, locale: 'ja', theme: 'dark', fontSize: 18, future },
        }),
      ),
    ),
  )
  document.querySelector<HTMLInputElement>('#settings-url')!.value =
    'https://example.org/settings.json'
  document
    .querySelector<HTMLFormElement>('[data-import-url]')!
    .dispatchEvent(new Event('submit', { cancelable: true }))
  await vi.waitFor(() => expect(document.querySelector('#configuration-dialog')).not.toBeNull())
  expect(JSON.parse(localStorage.getItem(`${config.identifier}.preferences`)!).locale).toBe('zh-CN')
  document.querySelector<HTMLButtonElement>('[data-dialog-apply]')!.click()
  await vi.waitFor(() =>
    expect(JSON.parse(localStorage.getItem(`${config.identifier}.preferences`)!).future).toEqual(
      future,
    ),
  )
  expect(document.documentElement.lang).toBe('ja')
  expect(document.activeElement).toBe(document.querySelector('[data-import-url] button'))
  expect(document.documentElement.style.getPropertyValue('--font-size')).toBe('18px')
  expect(document.documentElement.dataset.theme).toBe('dark')
})
it('shows safe unavailable update controls and retains basic desktop chrome in the browser', async () => {
  await boot()
  document.querySelector<HTMLButtonElement>('[data-page="settings"]')!.click()
  document.querySelector<HTMLButtonElement>('[data-section="about"]')!.click()
  expect(document.querySelector<HTMLButtonElement>('[data-update]')?.disabled).toBe(true)
  expect(document.querySelector<HTMLButtonElement>('[data-window="close"]')?.disabled).toBe(true)
  expect(document.querySelector<HTMLButtonElement>('[data-window="fullscreen"]')?.disabled).toBe(
    false,
  )
})
it('disables browser fullscreen when its permissions policy does not support it', async () => {
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false })
  await boot()
  const fullscreen = document.querySelector<HTMLButtonElement>('[data-window="fullscreen"]')!
  expect(fullscreen.disabled).toBe(true)
  expect(fullscreen.title).toBe(translate('zh-CN', '浏览器全屏不可用'))
  fullscreen.click()
  expect(requestFullscreen).not.toHaveBeenCalled()
})
it('recovers from a rejected fullscreen request and keeps application navigation available', async () => {
  requestFullscreen.mockRejectedValue(new TypeError('not granted'))
  await boot()
  document.querySelector<HTMLButtonElement>('[data-window="fullscreen"]')!.click()
  await vi.waitFor(() =>
    expect(document.querySelector<HTMLButtonElement>('[data-window="fullscreen"]')?.disabled).toBe(
      true,
    ),
  )
  expect(document.querySelector<HTMLButtonElement>('[data-window="fullscreen"]')?.title).toBe(
    translate('zh-CN', '浏览器全屏不可用'),
  )
  document.querySelector<HTMLButtonElement>('[data-page="menu"]')!.click()
  expect(document.querySelector('.menu-page')).not.toBeNull()
})
it('skips to the current content without replacing the hash-routed page', async () => {
  await boot()
  document.querySelector<HTMLButtonElement>('[data-page="settings"]')!.click()
  const hash = location.hash
  document.querySelector<HTMLAnchorElement>('.skip-link')!.click()
  expect(location.hash).toBe(hash)
  expect(document.querySelector('h1')?.textContent).toBe('设置')
  expect(document.activeElement?.id).toBe('main-content')
})

it('allows explicit recovery from unread settings without silently saving defaults', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  vi.doMock('./lib/api', () => ({
    native: false,
    api: {
      info: async () => ({
        name: config.name,
        version: config.version,
        platform: 'web',
        architecture: '',
        debug: true,
        updatesReady: false,
      }),
      loadPreferences: async () => {
        throw new Error('damaged settings')
      },
      savePreferences: save,
      menubarState: async () => ({
        collapsed: false,
        autoCollapse: true,
        autoCollapseSeconds: 10,
      }),
      launchAtLogin: async () => false,
      setLaunchAtLogin: async () => undefined,
    },
  }))
  await boot()
  document.querySelector<HTMLButtonElement>('[data-page="settings"]')!.click()
  document.querySelector<HTMLButtonElement>('[data-section="configuration"]')!.click()
  expect(document.querySelector<HTMLButtonElement>('[data-export]')!.disabled).toBe(true)
  expect(document.querySelector<HTMLButtonElement>('[data-import-file]')!.disabled).toBe(false)
  document.querySelector<HTMLButtonElement>('[data-reset]')!.click()
  document.querySelector<HTMLButtonElement>('[data-dialog-cancel]')!.click()
  expect(save).not.toHaveBeenCalled()
  document.querySelector<HTMLButtonElement>('[data-reset]')!.click()
  document.querySelector<HTMLButtonElement>('[data-dialog-apply]')!.click()
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce())
  await vi.waitFor(() =>
    expect(document.querySelector<HTMLButtonElement>('[data-export]')!.disabled).toBe(false),
  )
})
