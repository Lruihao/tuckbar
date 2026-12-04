import { expect, it } from 'vitest'
import { catalogs, translate, type Key } from './i18n'
import { LOCALES } from './shared/locale'
it('keeps Chinese semantic keys and placeholders aligned in every supported language', () => {
  const keys = Object.keys(catalogs['zh-CN']) as Key[]
  for (const key of keys) expect(key).toMatch(/[\u3400-\u9fff]/)
  for (const locale of LOCALES) {
    expect(Object.keys(catalogs[locale.id]).sort()).toEqual([...keys].sort())
    for (const key of keys)
      expect(catalogs[locale.id][key].match(/\{\w+\}/g) ?? []).toEqual(
        catalogs['zh-CN'][key].match(/\{\w+\}/g) ?? [],
      )
  }
  expect(translate('en', '欢迎使用', { name: 'Appbox' })).toBe('Welcome to Appbox')
})
