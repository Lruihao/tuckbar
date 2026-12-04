# Performance contract

Product budgets live in `app.config.json`; `scripts/budget.mjs` measures built JS/CSS gzip sizes. Initial
asset budget is 32KiB, total runtime JS/CSS 64KiB. These are limits, not fabricated measurements. Record
actual package, launch and process measurements in [verification](verification.md).

- Use the OS WebView; do not bundle Electron/Chromium. Keep production dependencies minimal.
- No font/icon packages, telemetry, global store framework, polling interval, timer animation, retained
  hidden pages or idle worker. Native updater registers only for configured release builds. Automatic
  checking defaults off and runs at most once per startup/day, never on an interval.
- Core window and updater JS are loaded on demand. Old page DOM becomes unreachable on navigation.
- Native configuration dialogs open only on request. HTTPS configuration imports reuse the updater's
  existing ring/rustls stack instead of adding another crypto provider. No dialog JS dependency is added.
- Fonts use local/system families. Website screenshots, CSS effects and downloadable packages
  are built separately and do not enter the application bundle. The two screenshot rows use CSS
  transforms at the configured speed, opposite directions and a half-step stagger. Hidden/offscreen,
  hover, enlarged and explicitly paused walls have no running animation; `will-change` is present only
  while running. Each stable button owns a lightly tilted image; hover/focus flattens only that child.
  Resize/visibility observers replace polling; duplicate groups are the minimum needed for seamless
  coverage and reuse cached image URLs. Keyboard and reduced motion use flat native scrolling with only
  original controls. Dispose observers and listeners on render/HMR. The former slideshow/timer is removed.
  No frame loop, worker or new desktop dependency is added.
- Configured GitHub Stars use one credential-free, abortable 64KiB request with a 10-second deadline and
  one small session-cache record. `site/site.config.json → github.cacheTtlMs` owns its lifetime. No idle
  refresh or fake count is used; request failures leave repository navigation available.
- Preferences are capped at 128KiB natively; updates retain one available release, not full changelog history.
- Single-instance launch focuses the existing window. Closing ends the application instead of retaining
  an invisible tray process. No tray service is part of this template.
- Release uses size optimization, thin LTO and stripped symbols. `.cargo/config.toml` limits build jobs to
  two to reduce compiler peak memory. Lockfiles make installs reproducible.

Measure the production build, not Vite/HMR or a debug executable. Native-process RSS excludes WebView
helper processes; state that boundary when reporting it. GPU/OS WebView allocations vary by platform and
cannot be inferred from compressed bundle size. Avoid hard-coded memory claims or artificial loading waits.

Builds can use `CARGO_TARGET_DIR` as a local cache optimization; the project never depends on another
checkout, a symlinked node_modules directory or a machine-specific cache path.

Native caption cursors reuse one ivar-free subclass per native button class. Existing Tauri/AppKit
libraries supply cursor and menu functionality; no extra JS package, tracking timer or retained native
window is added. Native menu synchronization runs only at startup/language changes or explicit retry.
