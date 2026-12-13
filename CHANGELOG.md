# Changelog

## 0.3.1

- 修复更新或重启后菜单栏箭头位置丢失：使用稳定的 autosave 名称，并在退出/重启前备份、启动时恢复位置。
- 托盘菜单移除“展开图标”和“收起图标”；点击箭头即可展开或收起。

- chore(release): prepare 0.3.1 (506b7a3)
- fix(menubar): preserve the arrow position across restarts (58ca9c1)
- docs(release): archive v0.3.0 (269b569)

## 0.3.0

- 新增“展开并临时腾出空间”：前台应用菜单较宽、折叠图标被挡住时，按住 ⌥ 点击箭头或使用托盘菜单，
  临时切换到 Regular 激活策略，用 TuckBar 的短菜单接管前台菜单栏；期间会短暂显示 Dock 图标，
  收起时在 TuckBar 仍为前台的情况下恢复原应用和 Accessory 策略。

- chore(release): prepare 0.3.0 (322d101)
- feat(menubar): reclaim menu bar space on option-click (5e76059)
- docs(verification): record 0.2.0 (49adf8e)
- docs(release): archive 0.2.0 (def18da)
- fix(release): build updater artifacts and resolve the draft publish id (4b0bafb)

## 0.2.0

- 新增全局快捷键开关（⌥⌘T），可在任意应用中收起或展开菜单栏图标。
- 托盘右键菜单新增“展开图标”“收起图标”和“暂停自动收起 30 分钟”快捷操作。
- 通用设置新增“启动时收起”开关；暂停自动收起期间不会触发自动收纳。
- 新增 `pnpm release` 一键发版：同步版本、运行验证、提交并打标签，推送前由用户确认。

- chore(release): prepare 0.2.0 (ae68201)
- feat(release): add a one-command local release script (6505fc2)
- feat(menubar): add global shortcut and tray quick actions (7acec1b)
- docs(release): archive 0.1.0 (b778a0f)
- fix(release): resolve the draft release and skip empty Apple signing (6a117b7)

## 0.1.0

- 新增原生命令栏折叠引擎：菜单栏只显示切换箭头，另有展开时隐藏的占位状态项；无可见分隔线，无需辅助功能或屏幕录制权限。
- 新增自动收起与 5/10/20/30/60 秒延迟，偏好与桌面壳共用同一份原子写入的配置文件。
- 两个状态项的位置随系统持久化；每次收起前占位项自动对齐到箭头左侧再撑开，展开后隐藏，不留下空白。
- 启动时恢复状态项可见性，并在启用自动收起时直接收纳。
- 设置窗口按需创建，关闭后应用继续驻留菜单栏并保持折叠可用；启动时不显示 Dock 图标，右键菜单提供设置与退出。
- 关闭设置窗口后恢复菜单栏附件模式，Dock 不再残留已打开的 TuckBar 图标。
- 设置 → 通用新增开机自启动开关（官方 autostart 插件）。
- 应用图标与展开按钮改为左右箭头，展开按钮不再使用上下箭头。
- 菜单栏导航图标改为独立的菜单栏图标，主界面标题不再重复使用软件 logo。
- 设置标签页调整为通用、配置、外观、关于，打开设置时默认显示通用。
- 启用 GitHub Actions 发布流程：`v*` 标签触发 macOS Universal DMG、签名更新包和 GitHub Release。
- 配置应用内更新服务：GitHub Releases 的 `latest.json` 端点与 Tauri 签名公钥，安装更新前验证签名。
- 新增托盘菜单的多语言同步、原生状态事件和「菜单栏收纳」主页，支持一键收起/展开。
- 保留模板的八种语言、外观、配置导入导出、单实例和退出前等待保存等基础能力。

- docs(readme): refresh the main window preview (af3e3db)
- docs(repo): track the project development rules (1914f86)
- feat(release): add signed GitHub release pipeline (09b57a7)
- feat(ui): replace the menu tab icon and remove the hero mark (6d1fa62)
- docs(readme): add English version and preview screenshots (14e4396)
- fix(macos): remove the Dock icon after closing settings (e1646c8)
- feat(settings): move appearance to the third tab (123ab4d)
- feat(menubar): remove the visible separator line (feb1631)
- fix: draw the fold spacer as a small accent divider (bb38d28)
- style: use horizontal arrows in the app icon and expand control (d71076b)
- feat: add launch at login and keep the utility running after window close (11f1447)
- feat: add TuckBar menu bar icon organizer (c5d0ddb)
