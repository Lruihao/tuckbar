# TuckBar verification — 0.2.0

Recorded on 2026-12-05 for the macOS menu bar organizer on macOS 15.8 (Darwin 24.6.0), Apple Silicon.

## Source gates

The complete `pnpm verify` passed: Prettier, both TypeScript scopes, 45 frontend tests in 13 files,
11 script tests, metadata/changelog/runtime guards, rustfmt and `cargo check`, 3 native tests and both
production frontend builds. **59 tests passed.**

| Item                | Measured      | Configured limit       |
| ------------------- | ------------- | ---------------------- |
| Desktop JS/CSS gzip | 36,443 bytes  | 65,536 bytes           |
| Website JS/CSS gzip | 25,387 bytes  | 32,768 bytes           |
| Source screenshots  | 219,300 bytes | 1,048,576 bytes        |
| Runtime JS packages | 2             | app.config.json budget |

## Native acceptance

The optimized macOS ARM64 app bundle built locally at 5.94 MiB; the native executable is 6,176,368
bytes. A signed release build also produced `TuckBar.app.tar.gz` (2.67 MiB) and its `.sig` using the
configured updater key. The v0.2.0 GitHub Release is published with a Universal DMG, the signed updater
archive, `latest.json`, `downloads.json`, and checksums. The app runs as an accessory with two native
status items (the spacer is hidden while the bar is expanded) and creates no webview until Settings is
opened; the first launch of the identifier opened the guide, and later launches did not.

Driving the real app and reading the status-item window geometry confirmed:

- Launch created the arrow and its hidden spacer and auto-folded after the status bar laid the items
  out. Before creating the spacer, launch writes its saved ordering position just above the arrow's
  saved position, so the spacer sits against the arrow's left edge; the arrow stayed onscreen in
  the collapsed state and the icons to its left were hidden.
- Left-clicking the arrow toggled the spacer between hidden while expanded and the 10,000 pt collapsed
  width. Screenshots of the expanded menu bar showed only the arrow — no separator line and no blank
  slot — while the collapsed bar hid every icon left of the arrow and kept the arrow in place.
  Auto-fold ran at the default 10 s delay, and two consecutive auto-collapse cycles stayed stable.
- Right-clicking the arrow showed the expand, collapse and 30-minute pause actions together with
  `设置…` / `退出 TuckBar`; `设置` opened the 940×641 settings window on demand, whose guide read
  `按住 ⌘ 拖动箭头到目标位置…` / `箭头本身就是折叠标记…`. The tabs read 通用/配置/外观/关于, the
  window opened on 通用, and the third 外观 tab rendered the appearance panel. Closing the window left
  the app running and the menu bar arrow kept folding; the activation policy returned to accessory, so
  the Dock no longer showed TuckBar as open. The window's 展开图标/收起图标 button toggled the bar
  through the native command.
- The 通用 page exposed 启动时收起 and 全局快捷键. Relaunching with the launch fold disabled stayed
  expanded past the 10 s delay; enabling it folded at launch. The tray expand/collapse actions worked,
  a paused expansion stayed open after 12 s, and pressing ⌥⌘T toggled the bar both immediately and
  after a relaunch.
- Relaunch restored the saved status-item layout. ⌘-dragging the arrow from x=998 to x=1040 and
  collapsing aligned the hidden spacer to the new position (right edge 1019), kept the arrow
  visible and hid the icons to its left; expanding again showed only the arrow, and auto-fold
  after 11 s remained stable.
- The 设置 → 通用 page exposed the 开机自启动 switch backed by the official autostart plugin
  (`enable` / `disable` / `is_enabled` and the autostart capability). The switch rendered with its
  current state; the automated run did not complete an end-to-end LaunchAgent toggle.

No Accessibility, Screen Recording or other system permission is requested by the app.

## Evidence boundaries

macOS does not render a status item's own icon when the item is widened, so one arrow item cannot act
as both the visible toggle and the fold spacer; a separate spacer is required. The spacer is hidden
whenever the bar is expanded, so the user sees only the arrow and no separator line or blank slot; it
is revealed only while a fold is active and re-aligned to the arrow's saved position before growing.
The app cannot move other apps' icons or place the spacer over an occupied slot.

The launch-at-login switch's LaunchAgent was not toggled end-to-end in this acceptance; the switch
rendering and the plugin/capability wiring are covered by the build, source and UI checks.

The eight catalogs and the updated guide copy are covered by the source checks; this acceptance did
not re-render every language in the native window. Both production bundles passed their size budgets,
but the website's browser interaction walkthrough was not re-run in this session. The updater is now
configured for GitHub Releases (`latest.json`) with a committed public key and a generated signing key;
an end-to-end signed update between two published versions and Apple notarization were not tested in
this acceptance. Windows/Linux hosts and macOS 27 were not tested; the menu bar layout targets the
pre-27 status-item behavior.
