import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { catalogs, type Key } from './i18n'
import { LOCALES } from '../../src/shared/locale'
let dispose: (() => void) | undefined
beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  document.body.innerHTML = '<div id="site"></div>'
  vi.stubGlobal('CSS', { escape: (text: string) => text })
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Macintosh; Intel Mac OS X 14_0')
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn() }))
})
afterEach(() => {
  dispose?.()
  dispose = undefined
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
it('uses real platform downloads and retains the selected OS when the wall is inspected', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          version: '0.1.0',
          local: true,
          assets: [
            { name: 'Appbox-arm64.app.zip', url: 'downloads/Appbox-arm64.app.zip', size: 1000 },
          ],
        }),
      ),
    ),
  )
  dispose = (await import('./main')).disposeWebsite
  await vi.waitFor(() =>
    expect(document.querySelector('[data-primary-download]')?.getAttribute('href')).toContain(
      'downloads/',
    ),
  )
  const select = document.querySelector<HTMLSelectElement>('[data-platform]')!
  select.value = 'windows'
  select.dispatchEvent(new Event('change', { bubbles: true }))
  expect(document.querySelector('[data-primary-download]')?.getAttribute('href')).toBe('#download')
})
it('keeps website Chinese keys and language placeholders aligned', () => {
  const keys = Object.keys(catalogs['zh-CN']) as Key[]
  for (const key of keys) expect(key).toMatch(/[\u3400-\u9fff]/)
  for (const locale of LOCALES) {
    expect(Object.keys(catalogs[locale.id]).sort()).toEqual([...keys].sort())
    for (const key of keys)
      expect(catalogs[locale.id][key].match(/\{\w+\}/g) ?? []).toEqual(
        catalogs['zh-CN'][key].match(/\{\w+\}/g) ?? [],
      )
  }
})

it('separates release notes from downloads, escapes remote notes and exposes the FAQ', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          version: '0.1.0',
          local: true,
          assets: [],
          notes: '# Changes\n- <script>alert(1)</script>\n- Improved settings',
        }),
      ),
    ),
  )
  dispose = (await import('./main')).disposeWebsite
  await vi.waitFor(() =>
    expect(document.querySelector('#changelog .release-content')?.textContent).toContain(
      'Improved settings',
    ),
  )
  expect(document.querySelector('#download .release-content')).toBeNull()
  expect(document.querySelector('#changelog script')).toBeNull()
  expect(document.querySelector('#changelog')?.textContent).toContain('<script>alert(1)</script>')
  expect(
    Array.from(document.querySelectorAll('.site-header nav a'), (node) => node.textContent),
  ).toEqual(['主页', '下载', '更新日志', '常见问题'])
  expect(document.querySelectorAll('#qa details')).toHaveLength(4)
})
it('opens wall images in the shared detail view, pauses the flow and restores a visible return target', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ version: null, assets: [] }))),
  )
  dispose = (await import('./main')).disposeWebsite
  await vi.waitFor(() =>
    expect(document.querySelector('.release-state')?.textContent).not.toContain('正在读取'),
  )
  const original = document.querySelector<HTMLButtonElement>('[data-wall-original]')!
  original.click()
  expect(document.querySelector('.lightbox')?.hasAttribute('open')).toBe(true)
  expect(document.querySelector('.lightbox img')?.getAttribute('src')).toBe(
    original.querySelector('img')?.getAttribute('src'),
  )
  document.querySelector<HTMLButtonElement>('[data-close-zoom]')!.click()
  expect(document.activeElement).toBe(document.querySelector('[data-wall-row="0"]'))
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  original.focus()
  original.click()
  document.querySelector<HTMLButtonElement>('[data-close-zoom]')!.click()
  expect(document.activeElement).toBe(original)
  const pause = document.querySelector<HTMLButtonElement>('[data-wall-autoplay]')!
  pause.click()
  expect(pause.getAttribute('aria-pressed')).toBe('false')
  expect(pause.getAttribute('aria-label')).toBe('继续截图滚动')
})
it('defaults to system language, theme and platform without saving an implicit preference', async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ja-JP'])
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('color-scheme'),
    addEventListener: vi.fn(),
  }))
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ version: null, assets: [] }))),
  )
  dispose = (await import('./main')).disposeWebsite
  expect(document.documentElement.lang).toBe('ja')
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(document.querySelector<HTMLSelectElement>('select[data-platform]')!.value).toBe('windows')
  expect(localStorage.length).toBe(0)
})
it('keeps a single caption-free image wall and preserves language focus through metadata reloads', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ version: null, assets: [] }))),
  )
  dispose = (await import('./main')).disposeWebsite
  await vi.waitFor(() =>
    expect(document.querySelector('.release-state')?.textContent).not.toContain('正在读取'),
  )
  expect(document.querySelectorAll('.screenshot-wall')).toHaveLength(1)
  expect(document.querySelectorAll('.wall-row')).toHaveLength(2)
  expect(document.querySelectorAll('.wall-card > span')).toHaveLength(0)
  expect(document.querySelector('.image-stage')).toBeNull()
  expect(document.querySelectorAll('a[href="./guide.html"]')).toHaveLength(0)
  const trigger = document.querySelector<HTMLButtonElement>('button[data-site-locale]')!
  trigger.focus()
  const select = document.querySelector<HTMLSelectElement>('select[data-site-locale]')!
  select.value = 'en'
  select.dispatchEvent(new Event('change', { bubbles: true }))
  expect(document.activeElement).toBe(document.querySelector('button[data-site-locale]'))
  expect(document.querySelectorAll('.screenshot-wall')).toHaveLength(1)
  expect(document.querySelector('[data-wall-original]')?.getAttribute('aria-label')).toBe('Welcome')
})
