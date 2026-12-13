import { invoke, isTauri } from '@tauri-apps/api/core'
import config from '../../app.config.json'
import { normalizePreferences, type Preferences } from './settings'
import { MAX_SETTINGS_BYTES, readJson, settingsUrl } from './config-transfer'
import { withTimeout } from '../shared/http'

export const native = isTauri()
export const PREFERENCES_KEY = `${config.identifier}.preferences`
export type AppInfo = {
  name: string
  version: string
  platform: string
  architecture: string
  debug: boolean
  updatesReady: boolean
}
export type NativeMenuLabels = Record<
  | 'about'
  | 'quit'
  | 'input'
  | 'window'
  | 'hide'
  | 'hide_others'
  | 'undo'
  | 'redo'
  | 'cut'
  | 'copy'
  | 'paste'
  | 'select_all'
  | 'minimize'
  | 'fullscreen'
  | 'close',
  string
>
export type TrayMenuLabels = {
  expand: string
  collapse: string
  reclaim: string
  pause: string
  settings: string
  quit: string
}
export type MenubarState = {
  collapsed: boolean
  autoCollapse: boolean
  autoCollapseSeconds: number
}
const BROWSER_MENUBAR_STATE: MenubarState = {
  collapsed: false,
  autoCollapse: true,
  autoCollapseSeconds: 10,
}
export const api = {
  info: (): Promise<AppInfo> =>
    native
      ? invoke('app_info')
      : Promise.resolve({
          name: config.name,
          version: config.version,
          platform: 'web',
          architecture: '',
          debug: import.meta.env.DEV,
          updatesReady: false,
        }),
  loadPreferences: async (): Promise<Preferences> => {
    if (native) return normalizePreferences(await invoke('load_preferences'))
    try {
      return normalizePreferences(JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{}'))
    } catch {
      return normalizePreferences({})
    }
  },
  savePreferences: (preferences: Preferences): Promise<void> =>
    native
      ? invoke('save_preferences', { preferences })
      : Promise.resolve().then(() =>
          localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)),
        ),
  restart: (): Promise<void> => invoke('restart_app'),
  openRepository: (): Promise<void> => invoke('open_repository'),
  syncNativeMenu: (labels: NativeMenuLabels): Promise<void> =>
    native ? invoke('sync_native_menu', { labels }) : Promise.resolve(),
  menubarState: (): Promise<MenubarState> =>
    native ? invoke('menubar_state') : Promise.resolve({ ...BROWSER_MENUBAR_STATE }),
  toggleMenubar: (): Promise<MenubarState> =>
    native ? invoke('toggle_menubar') : Promise.resolve({ ...BROWSER_MENUBAR_STATE }),
  syncTrayMenu: (labels: TrayMenuLabels): Promise<void> =>
    native ? invoke('sync_tray_menu', { labels }) : Promise.resolve(),
  launchAtLogin: (): Promise<boolean> =>
    native ? invoke<boolean>('plugin:autostart|is_enabled') : Promise.resolve(false),
  setLaunchAtLogin: (enabled: boolean): Promise<void> =>
    native
      ? invoke<void>(enabled ? 'plugin:autostart|enable' : 'plugin:autostart|disable')
      : Promise.reject(new Error('Desktop only')),
  importSettingsFile: (title: string): Promise<unknown | null> =>
    native ? invoke('import_settings_file', { title }) : pickBrowserFile(),
  exportSettings: async (document: Record<string, unknown>, title: string): Promise<boolean> => {
    const json = JSON.stringify(document, null, 2)
    if (new TextEncoder().encode(json).length > MAX_SETTINGS_BYTES)
      throw new Error('Settings file is too large')
    if (native) return invoke('export_settings_file', { document, title })
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const anchor = window.document.createElement('a')
    anchor.href = url
    anchor.download = `${config.identifier}-settings.json`
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
    return true
  },
  readSettingsUrl: async (value: string): Promise<unknown> => {
    const url = settingsUrl(value)
    if (native) return invoke('import_settings_url', { url })
    return withTimeout(async (signal) =>
      readJson(await fetch(url, { signal, credentials: 'omit' })),
    )
  },
}

function pickBrowserFile(): Promise<unknown | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.hidden = true
    input.addEventListener(
      'cancel',
      () => {
        input.remove()
        resolve(null)
      },
      { once: true },
    )
    input.addEventListener(
      'change',
      async () => {
        const file = input.files?.[0]
        input.remove()
        if (!file) {
          resolve(null)
          return
        }
        try {
          if (file.size > MAX_SETTINGS_BYTES) throw new Error('Settings file is too large')
          resolve(JSON.parse(await file.text()))
        } catch (error) {
          reject(error)
        }
      },
      { once: true },
    )
    document.body.append(input)
    input.click()
  })
}
