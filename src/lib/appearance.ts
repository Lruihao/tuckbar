import config from '../../app.config.json'
import type { Preferences } from './settings'

export function fontFamily(preferences: Preferences): string {
  const system = config.appearance.fontFamilies[0].family
  if (preferences.fontFamily === 'custom')
    return preferences.customFont ? `"${preferences.customFont}", ${system}` : system
  return (
    config.appearance.fontFamilies.find((font) => font.id === preferences.fontFamily)?.family ||
    system
  )
}
export function applyTypography(preferences: Preferences): void {
  const root = document.documentElement
  root.style.setProperty('--font-family', fontFamily(preferences))
  root.style.setProperty('--font-size', `${preferences.fontSize}px`)
  root.style.setProperty('--font-weight', String(preferences.fontWeight))
  root.style.setProperty('--font-style', preferences.fontItalic ? 'italic' : 'normal')
  root.dataset.density = preferences.density
}
