import { escapeHtml } from '../lib/settings'
import { translate, type Key } from '../i18n'
import type { Locale } from '../shared/locale'
export const h = escapeHtml
export function row(label: string, control: string, hint = ''): string {
  return `<div class="setting-row"><div class="setting-label"><span>${label}</span>${hint ? `<p>${hint}</p>` : ''}</div>${control}</div>`
}
export function translator(locale: Locale) {
  return (key: Key, params?: Record<string, string>) => translate(locale, key, params)
}
