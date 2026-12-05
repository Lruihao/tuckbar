import config from '../../app.config.json'
import { normalizeLocale, type Locale } from '../shared/locale'
export type { Locale }
export type Theme = 'system' | 'light' | 'dark'
export type Preferences = {
  schemaVersion: number
  theme: Theme
  locale: Locale
  reduceMotion: boolean
  checkUpdatesOnLaunch: boolean
  lastUpdateCheckAt: number
  fontFamily: string
  customFont: string
  fontSize: number
  fontWeight: number
  fontItalic: boolean
  density: 'comfortable' | 'compact'
  autoCollapse: boolean
  autoCollapseSeconds: number
  startCollapsed: boolean
  globalShortcut: boolean
  [key: string]: unknown
}
export const AUTO_COLLAPSE_DELAYS = [5, 10, 20, 30, 60] as const
export const DEFAULT_PREFERENCES: Preferences = {
  schemaVersion: 1,
  theme: 'system',
  locale: normalizeLocale(undefined),
  reduceMotion: false,
  checkUpdatesOnLaunch: false,
  lastUpdateCheckAt: 0,
  fontFamily: 'system',
  customFont: '',
  fontSize: config.appearance.defaultFontSize,
  fontWeight: config.appearance.fontWeights[0],
  fontItalic: false,
  density: 'comfortable',
  autoCollapse: true,
  autoCollapseSeconds: 10,
  startCollapsed: true,
  globalShortcut: false,
}
export function normalizePreferences(value: unknown): Preferences {
  const raw =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  return {
    ...raw,
    schemaVersion:
      typeof raw.schemaVersion === 'number' &&
      Number.isSafeInteger(raw.schemaVersion) &&
      raw.schemaVersion > DEFAULT_PREFERENCES.schemaVersion
        ? raw.schemaVersion
        : DEFAULT_PREFERENCES.schemaVersion,
    theme:
      typeof raw.theme === 'string' && ['system', 'light', 'dark'].includes(raw.theme)
        ? (raw.theme as Theme)
        : DEFAULT_PREFERENCES.theme,
    locale: normalizeLocale(raw.locale),
    reduceMotion:
      typeof raw.reduceMotion === 'boolean' ? raw.reduceMotion : DEFAULT_PREFERENCES.reduceMotion,
    checkUpdatesOnLaunch:
      typeof raw.checkUpdatesOnLaunch === 'boolean'
        ? raw.checkUpdatesOnLaunch
        : DEFAULT_PREFERENCES.checkUpdatesOnLaunch,
    lastUpdateCheckAt:
      typeof raw.lastUpdateCheckAt === 'number' &&
      Number.isSafeInteger(raw.lastUpdateCheckAt) &&
      raw.lastUpdateCheckAt >= 0 &&
      Number.isFinite(new Date(raw.lastUpdateCheckAt).getTime())
        ? raw.lastUpdateCheckAt
        : DEFAULT_PREFERENCES.lastUpdateCheckAt,
    fontFamily: config.appearance.fontFamilies.some((font) => font.id === raw.fontFamily)
      ? String(raw.fontFamily)
      : DEFAULT_PREFERENCES.fontFamily,
    customFont:
      typeof raw.customFont === 'string' &&
      raw.customFont.length <= 100 &&
      !/[\x00-\x1f<>"'{};]/.test(raw.customFont)
        ? raw.customFont.trim()
        : DEFAULT_PREFERENCES.customFont,
    fontSize:
      typeof raw.fontSize === 'number' && config.appearance.fontSizes.includes(raw.fontSize)
        ? raw.fontSize
        : DEFAULT_PREFERENCES.fontSize,
    fontWeight:
      typeof raw.fontWeight === 'number' && config.appearance.fontWeights.includes(raw.fontWeight)
        ? raw.fontWeight
        : DEFAULT_PREFERENCES.fontWeight,
    fontItalic:
      typeof raw.fontItalic === 'boolean' ? raw.fontItalic : DEFAULT_PREFERENCES.fontItalic,
    density:
      raw.density === 'compact' || raw.density === 'comfortable'
        ? raw.density
        : DEFAULT_PREFERENCES.density,
    autoCollapse:
      typeof raw.autoCollapse === 'boolean' ? raw.autoCollapse : DEFAULT_PREFERENCES.autoCollapse,
    autoCollapseSeconds:
      typeof raw.autoCollapseSeconds === 'number' &&
      AUTO_COLLAPSE_DELAYS.some((value) => value === raw.autoCollapseSeconds)
        ? raw.autoCollapseSeconds
        : DEFAULT_PREFERENCES.autoCollapseSeconds,
    startCollapsed:
      typeof raw.startCollapsed === 'boolean'
        ? raw.startCollapsed
        : DEFAULT_PREFERENCES.startCollapsed,
    globalShortcut:
      typeof raw.globalShortcut === 'boolean'
        ? raw.globalShortcut
        : DEFAULT_PREFERENCES.globalShortcut,
  }
}
export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  )
}
