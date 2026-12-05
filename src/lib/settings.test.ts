import { expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, escapeHtml, normalizePreferences } from './settings'
it('preserves future settings while independently defaulting malformed preferences', () => {
  expect(
    normalizePreferences({
      schemaVersion: 7,
      theme: 'unknown',
      locale: 'en',
      reduceMotion: 'yes',
      future: { retained: true },
      lastUpdateCheckAt: 1e20,
    }),
  ).toEqual({ ...DEFAULT_PREFERENCES, schemaVersion: 7, locale: 'en', future: { retained: true } })
  expect(normalizePreferences([])).toEqual(DEFAULT_PREFERENCES)
})
it('never treats update checks as permission to install automatically', () => {
  expect(DEFAULT_PREFERENCES.checkUpdatesOnLaunch).toBe(false)
  expect(normalizePreferences({ checkUpdatesOnLaunch: true }).checkUpdatesOnLaunch).toBe(true)
})
it('defaults fold behavior independently and rejects unsupported delays', () => {
  expect(normalizePreferences({ autoCollapse: false, autoCollapseSeconds: 15 })).toEqual({
    ...DEFAULT_PREFERENCES,
    autoCollapse: false,
  })
  expect(normalizePreferences({ autoCollapseSeconds: 60 }).autoCollapseSeconds).toBe(60)
  expect(normalizePreferences({ autoCollapseSeconds: 'soon' }).autoCollapseSeconds).toBe(10)
  expect(DEFAULT_PREFERENCES.startCollapsed).toBe(true)
  expect(DEFAULT_PREFERENCES.globalShortcut).toBe(false)
  expect(normalizePreferences({ startCollapsed: false, globalShortcut: true })).toMatchObject({
    startCollapsed: false,
    globalShortcut: true,
  })
  expect(normalizePreferences({ startCollapsed: 'no', globalShortcut: 1 })).toMatchObject({
    startCollapsed: true,
    globalShortcut: false,
  })
})
it('escapes external names and release notes instead of executing markup', () => {
  expect(escapeHtml('<img src="x" onerror="run()">')).toBe(
    '&lt;img src=&quot;x&quot; onerror=&quot;run()&quot;&gt;',
  )
})
