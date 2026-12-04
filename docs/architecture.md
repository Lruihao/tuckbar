# Architecture

TuckBar uses Tauri 2 + TypeScript + Vite. The runtime consists of two JavaScript dependencies: Tauri's core
bridge and its official updater bridge. Tests/build tools are development dependencies. The frontend can
also run in a browser, where preferences use localStorage and native-only actions are clearly disabled.

| Owner                                | Responsibility                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `app.config.json`                    | Product name/id/version, window defaults, optional updates and budgets                                                          |
| `scripts/configure.mjs`              | Validate one product source and generate platform-specific native metadata                                                      |
| `src/main.ts`                        | Minimal navigation, menu/settings views, state and shell event lifetimes                                                        |
| `src/lib/navigation.ts`              | Framework-free hash routes and safe fallback                                                                                    |
| `src/lib/api.ts`                     | Typed native boundary; browser fallback                                                                                         |
| `src/lib/settings.ts`                | Independent defaults/migration, unknown-field retention, HTML escaping                                                          |
| `src/i18n.ts`                        | Typed Chinese semantic keys and Simplified/Traditional Chinese, English, Japanese, Korean, Russian, French and Spanish catalogs |
| `src/shared/locale.ts`               | One locale registry; Chinese semantic key contract                                                                              |
| `src/shared/select-control.ts`       | Shared native-value dropdown, keyboard choice/cancel and disposed listeners                                                     |
| `src/shared/focus.ts`                | Preserve the active control across shell/website DOM replacement                                                                |
| `src/views/settings.ts`              | Appearance/general/configuration/about presentation                                                                             |
| `src/lib/appearance.ts`              | Immediate typography and density application                                                                                    |
| `src/lib/config-transfer.ts`         | Version-compatible bounded JSON import/export                                                                                   |
| `src/shared/http.ts`                 | Timed requests and bounded complete-body JSON reads                                                                             |
| `src/styles.css`                     | Semantic tokens, controls, appearance and responsive structure                                                                  |
| `src-tauri/src/preferences.rs`       | Bounded, mutex-serialized, flushed temporary-file writes                                                                        |
| `src-tauri/src/main.rs`              | Native information, lazy settings window, single instance, signed updater and quit flow                                         |
| `src-tauri/src/menubar.rs`           | Menu bar toggle arrow, flexible separator, fold state, auto-collapse timer, tray menu and status IPC                            |
| `src-tauri/src/settings_transfer.rs` | Native selected-file dialogs and explicit HTTPS settings imports                                                                |
| `templates/github/`                  | Inactive, opt-in dependency update, CI, release and website deployment examples                                                 |
| `site/`                              | Separate user-facing static product website                                                                                     |
| `site/src/marquee.ts`                | Opposite CSS screenshot loops, half-step geometry, native keyboard mode and observers                                           |

## Extending the template

Add application-specific pages/modules and route them from `src/main.ts`. Keep shell services separate.
For a larger application, introduce a framework only after checking the configured bundle/dependency limits.
Replacing the rendering layer does not require changing the native bridge, configuration or release flow.

Native settings live in the OS application config directory, scoped to the product identifier. No absolute
machine paths are stored. Browser storage/first-paint cache use that same identifier to isolate cloned apps.
The schema preserves unknown fields; damaged known fields use defaults. A failed
native read shows a retry path and blocks saving defaults over unread settings. Saving uses one serialized
frontend chain; only the newest write may update the displayed save state. Closing waits for pending saves.

## Internationalization

`src/i18n.ts` owns Chinese semantic keys and all eight supported catalogs. Add new copy there, keep placeholders aligned and
translate at the UI boundary. Product identity and version are dynamic. Escape names and update notes;
external text must never become executable HTML. Additional languages extend this catalog contract.

## Native boundaries

The shell exposes only information, preferences, restart and a configured repository opener. It does not
grant arbitrary filesystem or shell access. Configuration import permits only the selected local file or
an explicit, timed, bounded, credential-free HTTPS request. Update checks/downloads execute in the native updater;
HTTPS plus Minisign verification protect installation. Browser preview does not pretend to install updates.

Tauri's `data-tauri-drag-region` implementation owns dragging and double-click maximize behavior. Do not
register a second gesture handler: macOS and Windows/Linux use different event timing, and duplicate
handlers can immediately undo a maximize action.

Browser fullscreen is capability/permission-dependent. Disable it when unavailable; a rejected request
shows the disabled state and returns focus to the current heading instead of leaving an unhandled promise.
Native window controls continue to use the official Tauri SDK and the platform's chrome.

The desktop shell is portable source, not a promise of identical OS behavior: Windows needs WebView2,
Linux needs its WebKit/desktop libraries, and macOS uses WKWebView. Native iOS/Android requires Tauri mobile
entrypoints, mobile capabilities and an adapted navigation/window model; desktop captions do not apply there.

For local startup diagnostics, `APPBOX_DIAGNOSTICS=1` prints the native window's visible/minimized/size
state once. It is off by default; it adds no telemetry, timer, log service or persisted runtime history.

`site/src/github.ts` owns the optional repository Star request: one bounded response, one compact
session-cache record and an abortable request. It has no desktop dependency or idle polling.

`src-tauri/src/window_cursor.rs` installs ivar-free cursor subclasses only on this application's native
macOS caption buttons. AppKit owns their layout/actions and refreshes rectangles after redraw/resize;
no retained window, global AppKit mutation, frame loop or timer is used.
`src-tauri/src/native_menu.rs` owns application/input/window menus. Input items serve real configuration
fields, with no editor/project commands or empty Help/File/View menus. Locale updates are serialized
through typed `sync_native_menu` IPC; failures keep the shell usable and offer retry. Native Quit uses
CloseRequested so pending configuration writes can finish.
The close listener always prevents the SDK's default destruction, coalesces repeated requests, waits
for pending writes and explicitly destroys the window. Its scoped `allow-destroy` capability is required;
failed saves or destruction reset the close state so the user can recover and retry.

## Menu bar folding

`src-tauri/src/menubar.rs` owns two `NSStatusItem`s: the visible toggle arrow (a Tauri tray icon) and a
small accent-colored separator created immediately after it, which AppKit places to its left. The separator
has no action or menu and draws a thin accent-colored line, so it is not mistaken for an application
icon. Folding sets the separator length to 10,000 pt, pushing every item left of it outside the visible
bar; expanding restores the minimum slot, leaving the thin line as the boundary marker. Both positions
are autosaved so relaunches keep the user's chosen layout. Before every fold the separator is compared
with the arrow; when it lies under or to the right of the arrow it is re-created and its stale slot
discarded. A gap between the separator and the arrow is preserved. Collapsing also verifies that the
arrow lies to the right of the separator's right edge and leaves the bar expanded otherwise, so a
separator dragged to the arrow's right can never hide the toggle. The separator is the actual fold
boundary; icons between it and the arrow stay visible. The arrow's own click toggles folding; its
right-click menu holds Settings and Quit. The fold state, delay and a
single generation counter live in native memory; auto-collapse uses one short-lived thread per expansion
and never polls. Visual updates hop to the main thread, and state changes are emitted to the window as
`tuckbar:state`.
The settings window is configured with `create: false` and built from its Tauri window config on demand,
so the webview only exists while the window is open. The app runs as an accessory (no Dock icon) and
quitting routes through the window close path so pending preference writes finish.
