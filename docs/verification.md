# TuckBar verification — 0.1.0

Recorded on 2026-12-04 for the macOS menu bar organizer on macOS 15.8 (Darwin 24.6.0), Apple Silicon.

## Source gates

The complete `pnpm verify` passed: Prettier, both TypeScript scopes, 45 frontend tests in 13 files,
10 script tests, metadata/changelog/runtime guards, rustfmt and `cargo check`, 3 native tests and both
production frontend builds. **58 tests passed.**

| Item                | Measured      | Configured limit       |
| ------------------- | ------------- | ---------------------- |
| Desktop JS/CSS gzip | 35,583 bytes  | 65,536 bytes           |
| Website JS/CSS gzip | 25,097 bytes  | 32,768 bytes           |
| Source screenshots  | 219,300 bytes | 1,048,576 bytes        |
| Runtime JS packages | 2             | app.config.json budget |

## Native acceptance

The optimized macOS ARM64 app bundle built locally at 5.9 MiB; the native executable is 6,081,008
bytes. The app runs as an accessory with two native status items and creates no webview until Settings
is opened; the first launch of the new identifier opened the guide, and later launches did not.

Driving the real app and reading the status-item window geometry confirmed:

- Launch created the arrow and accent-colored separator and auto-folded after the status bar laid the items
  out. Before creating the separator, launch writes its saved ordering position just above the arrow's
  saved position, so the separator sits against the arrow's left edge; the arrow stayed onscreen in
  the collapsed state and the icons to its left were hidden.
- Left-clicking the arrow toggled the separator between the minimum expanded slot (a thin lavender
  line with no action, marking the boundary) and the 10,000 pt collapsed width. Auto-fold ran at the
  default 10 s delay, and the auto-collapse path applied the same safety check.
- Right-clicking the arrow showed `设置…` / `退出 TuckBar`; `设置` opened the 940×641 settings window
  on demand. Closing the window left the app running and the menu bar arrow kept folding; the
  window's 展开图标/收起图标 button toggled the bar through the async native command.
- Relaunch restored the saved status-item layout. A saved layout with the separator to the arrow's
  right was repaired when the arrow was clicked; the arrow stayed visible and the app folded safely.
  The same dangerous layout saved before relaunch was repaired at launch; the arrow stayed visible
  and the app folded safely.
- The collapse guard compares the arrow with the separator before growing the separator: when the
  arrow would be covered, the bar stays expanded instead of hiding the toggle.
- The 设置 → 通用 page exposed the 开机自启动 switch backed by the official autostart plugin
  (`enable` / `disable` / `is_enabled` and the autostart capability). The switch rendered with its
  current state; the automated run did not complete an end-to-end LaunchAgent toggle.

No Accessibility, Screen Recording or other system permission is requested by the app.

## Evidence boundaries

macOS does not render a status item's own icon when the item is widened, so one arrow item cannot act
as both the visible toggle and the fold spacer; a separate separator is required. It is drawn as a
thin accent-colored line with no action or menu, so it is not mistaken for an application icon, and it is
the actual fold boundary. Icons between the separator and the arrow stay visible. The app cannot move
other apps' icons or place the separator over an occupied slot. The self-heal re-creates the separator
and the collapse guard keeps the bar expanded when the arrow cannot be kept to its right.

The launch-at-login switch's LaunchAgent was not toggled end-to-end in this acceptance; the switch
rendering and the plugin/capability wiring are covered by the build, source and UI checks.

The eight catalogs and the updated guide copy are covered by the source checks; this acceptance did
not re-render every language in the native window. Both production bundles passed their size budgets,
but the website's browser interaction walkthrough was not re-run in this session. Signed updates,
Windows/Linux hosts and macOS 27 were not tested; the updater remains unconfigured and the menu bar
layout targets the pre-27 status-item behavior.
