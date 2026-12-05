import config from '../../app.config.json'
import { icon } from '../lib/icons'
import type { AppInfo } from '../lib/api'
import { AUTO_COLLAPSE_DELAYS, type Preferences } from '../lib/settings'
import type { Section } from '../lib/navigation'
import type { Key } from '../i18n'
import { LOCALES } from '../shared/locale'
import { h, row, translator } from './controls'

export const THEME_LABELS: Record<Preferences['theme'], Key> = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色',
}
const SECTIONS: Record<Section, Key> = {
  general: '通用',
  configuration: '配置',
  appearance: '外观',
  about: '关于',
}
const WEIGHTS: Record<number, Key> = { 400: '常规', 500: '适中', 600: '半粗', 700: '加粗' }
type Context = {
  preferences: Preferences
  info: AppInfo
  section: Section
  loadFailed: boolean
  updates: string
  transferBusy: boolean
  transferMessage: Key | null
  configurationUrl: string
  launchAtLogin: boolean
}

export function renderSettings(context: Context): string {
  const { preferences: p, info, section, loadFailed } = context,
    t = translator(p.locale)
  const toggle = (
    key:
      | 'reduceMotion'
      | 'checkUpdatesOnLaunch'
      | 'fontItalic'
      | 'autoCollapse'
      | 'startCollapsed'
      | 'globalShortcut',
    label: Key,
    disabled = loadFailed,
  ) =>
    `<button class="switch" role="switch" aria-label="${h(t(label))}" aria-checked="${p[key]}" data-switch="${key}" ${disabled ? `disabled title="${h(t(loadFailed ? '读取失败' : '更新未配置'))}"` : ''}><span></span></button>`
  const select = (
    key: string,
    label: Key,
    value: string | number,
    choices: { value: string | number; label: string }[],
    disabled = false,
  ) =>
    `<select data-preference="${key}" aria-label="${h(t(label))}"${disabled ? ` disabled title="${h(t('自动收起说明'))}"` : ''}>${choices.map((choice) => `<option value="${h(String(choice.value))}" ${choice.value === value ? 'selected' : ''}>${h(choice.label)}</option>`).join('')}</select>`
  let content = ''
  if (section === 'appearance') {
    content =
      `<h2>${h(t('主题'))}</h2><div class="theme-picker" role="group" aria-label="${h(t('主题'))}">${Object.entries(
        THEME_LABELS,
      )
        .map(
          ([theme, label]) =>
            `<button class="theme-option" data-theme-choice="${theme}" aria-pressed="${p.theme === theme}"><span class="theme-preview ${theme}"><i></i><i></i><i></i></span><span>${icon(theme === 'system' ? 'monitor' : theme === 'light' ? 'sun' : 'moon', 15)}${h(t(label))}</span>${p.theme === theme ? `<span class="theme-selected">${icon('check', 12)}</span>` : ''}</button>`,
        )
        .join('')}</div><div class="settings-group">` +
      row(
        h(t('字体')),
        select(
          'fontFamily',
          '字体',
          p.fontFamily,
          config.appearance.fontFamilies.map((font) => ({
            value: font.id,
            label: t(font.label as Key),
          })),
        ),
      ) +
      (p.fontFamily === 'custom'
        ? row(
            h(t('本地字体名')),
            `<input class="text-input" data-custom-font maxlength="100" aria-label="${h(t('本地字体名'))}" value="${h(p.customFont)}">`,
            h(t('本地字体说明')),
          )
        : '') +
      row(
        h(t('字体大小')),
        select(
          'fontSize',
          '字体大小',
          p.fontSize,
          config.appearance.fontSizes.map((value) => ({ value, label: `${value}px` })),
        ),
      ) +
      row(
        h(t('字体粗细')),
        select(
          'fontWeight',
          '字体粗细',
          p.fontWeight,
          config.appearance.fontWeights.map((value) => ({
            value,
            label: `${t(WEIGHTS[value] ?? '常规')} (${value})`,
          })),
        ),
      ) +
      row(h(t('斜体')), toggle('fontItalic', '斜体')) +
      row(
        h(t('界面密度')),
        select('density', '界面密度', p.density, [
          { value: 'comfortable', label: t('舒适') },
          { value: 'compact', label: t('紧凑') },
        ]),
      ) +
      row(h(t('减少动态效果')), toggle('reduceMotion', '减少动态效果')) +
      `</div><div class="font-sample" aria-label="${h(t('字体预览'))}">${h(t('字体预览内容'))}</div>`
  } else if (section === 'general') {
    content = `<div class="settings-group">${row(h(t('语言')), `<select data-language aria-label="${h(t('语言'))}">${LOCALES.map((locale) => `<option value="${locale.id}" ${p.locale === locale.id ? 'selected' : ''}>${locale.label}</option>`).join('')}</select>`)}${row(h(t('自动收起')), toggle('autoCollapse', '自动收起'), h(t('自动收起说明')))}${row(
      h(t('收起延迟')),
      select(
        'autoCollapseSeconds',
        '收起延迟',
        p.autoCollapseSeconds,
        AUTO_COLLAPSE_DELAYS.map((value) => ({
          value,
          label: t('秒', { seconds: String(value) }),
        })),
        !p.autoCollapse,
      ),
    )}${row(h(t('启动时收起')), toggle('startCollapsed', '启动时收起'), h(t('启动时收起说明')))}${row(h(t('开机自启动')), `<button class="switch" role="switch" aria-label="${h(t('开机自启动'))}" aria-checked="${context.launchAtLogin}" data-launch-at-login ${info.platform === 'web' || loadFailed ? `disabled title="${h(t(loadFailed ? '读取失败' : '浏览器不支持菜单栏'))}"` : ''}><span></span></button>`, h(t('开机自启动说明')))}${row(h(t('全局快捷键')), toggle('globalShortcut', '全局快捷键'), h(t('全局快捷键说明')))}${row(h(t('启动时检查更新')), toggle('checkUpdatesOnLaunch', '启动时检查更新', !info.updatesReady || loadFailed), h(t('更新检查说明')))}</div>`
  } else if (section === 'configuration') {
    const exportDisabled = context.transferBusy || loadFailed ? 'disabled' : ''
    const disabled = context.transferBusy ? 'disabled' : ''
    content = `<p class="configuration-intro">${h(t('配置文件说明'))}</p><div class="settings-group">${row(h(t('导出配置')), `<button class="button secondary" data-export ${exportDisabled}>${h(t('导出配置'))}</button>`)}${row(h(t('导入配置')), `<button class="button secondary" data-import-file ${disabled}>${h(t('从文件导入'))}</button>`)}<form class="url-import" data-import-url><label for="settings-url">${h(t('从链接导入'))}</label><div><input id="settings-url" class="text-input" type="url" required maxlength="2048" value="${h(context.configurationUrl)}" placeholder="https://" aria-label="${h(t('配置链接'))}"><button class="button secondary" ${disabled}>${h(t(context.transferBusy ? '正在读取' : '读取配置'))}</button></div></form></div><p class="transfer-status" role="status">${context.transferMessage ? h(t(context.transferMessage)) : ''}</p><button class="text-button danger" data-reset>${h(t('恢复默认'))}</button>`
  } else {
    content = `<div class="about-brand"><span class="brand-icon">${icon('fold', 26)}</span><div><h2>${h(info.name)}</h2><span class="muted">v${h(info.version)}</span></div></div><div class="settings-group">${row(h(t('版本')), `<span class="version">${h(info.version)}</span>`)}${context.updates}${config.repository ? row(h(t('项目仓库')), `<a class="icon-button" href="https://github.com/${h(config.repository)}" target="_blank" rel="noopener noreferrer" aria-label="${h(t('项目仓库'))}">${icon('external', 18)}</a>`) : ''}</div>`
  }
  return `<section class="settings-page"><h1 tabindex="-1">${h(t('设置'))}</h1><nav class="section-tabs" aria-label="${h(t('设置'))}">${Object.entries(
    SECTIONS,
  )
    .map(
      ([value, label]) =>
        `<button data-section="${value}" aria-current="${section === value ? 'page' : 'false'}">${h(t(label))}</button>`,
    )
    .join(
      '',
    )}</nav><fieldset class="settings-content" aria-label="${h(t(SECTIONS[section]))}" ${loadFailed && section !== 'configuration' ? 'disabled' : ''}>${content}</fieldset></section>`
}
