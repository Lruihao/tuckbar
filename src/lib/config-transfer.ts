import config from '../../app.config.json'
import { normalizePreferences, type Preferences } from './settings'
import { readLimitedJson } from '../shared/http'

const FORMAT = 'tuckbar.preferences'
export const MAX_SETTINGS_BYTES = config.preferences.maxBytes
export function exportDocument(preferences: Preferences): Record<string, unknown> {
  return {
    format: FORMAT,
    product: config.identifier,
    exportedAt: new Date().toISOString(),
    preferences,
  }
}
export function importDocument(value: unknown): Preferences {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Settings must be a JSON object')
  if (new TextEncoder().encode(JSON.stringify(value)).length > MAX_SETTINGS_BYTES)
    throw new Error('Settings file is too large')
  const document = value as Record<string, unknown>
  if ('format' in document && document.format !== FORMAT)
    throw new Error('Unsupported settings format')
  const preferences = 'format' in document ? document.preferences : document
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences))
    throw new Error('Invalid settings payload')
  return normalizePreferences(preferences)
}
export async function readJson(response: Response): Promise<unknown> {
  return readLimitedJson(response, MAX_SETTINGS_BYTES)
}
export function settingsUrl(value: string): string {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Use a credential-free HTTPS URL')
  return url.href
}
