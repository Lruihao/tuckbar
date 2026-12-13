# Settings and localization

`src/lib/settings.ts` owns the schema/defaults and independent normalization. Font choices and bounded
file size come from `app.config.json`. `src/views/settings.ts` renders the settings groups; `appearance.ts`
applies semantic CSS variables immediately. No web font is downloaded. Custom font names select an
installed font, with the system family as fallback. Density, weight, italic and size persist normally.

`src/shared/locale.ts` owns available languages. Desktop `src/i18n.ts` and website `site/src/i18n.ts` use
Chinese semantic keys with typed catalogs. Both support 简体中文、繁體中文、English、日本語、한국어、Русский、Français and Español; add new catalogs and
registry entries together. Key/placeholder tests prevent partial language additions.
Fresh preferences match the first supported system language, including regional variants, and follow the
system's light/dark appearance. Explicit saved/imported choices take precedence. The shared select
enhancer styles native values consistently and preserves change events, disabled fieldsets and keyboard
focus; it introduces no runtime dependency.

Configuration export contains `format`, product id, timestamp and complete preferences. Import accepts
both that envelope and legacy plain JSON, validates known fields, defaults missing fields and preserves
future fields. Unsupported formats, arrays, invalid JSON and oversized documents fail before application.
A preview/confirmation applies the replacement; reset uses the same explicit confirmation boundary.

Native file import/export uses the official Rust dialog plugin through custom typed IPC. There is no new
JavaScript dialog dependency or arbitrary filesystem API. Native writes are atomic; temporary names are
unique and cannot overwrite an unrelated `.tmp` file. Browser preview uses local file selection/download.

HTTPS import is user-triggered, credential-free, timed and bounded through the complete body stream. The
native client uses the updater's existing Rust TLS stack; browser imports require the source's CORS
permission. Configuration size is currently capped at `app.config.json → preferences.maxBytes` (128 KiB).

“Hot updates” mean three distinct behaviors: settings/appearance apply immediately, Vite supplies dev HMR,
and production updates use signed Tauri packages with an explicit restart. No unsigned remote frontend
code is downloaded or executed. Closing/restarting waits for pending settings writes.

A damaged/unread preferences file never triggers an implicit write of defaults. Appearance controls stay
locked, while Configuration permits an explicit, confirmed backup import or reset. Export is unavailable
until a valid in-memory configuration exists. Import success is shown only after persistence succeeds;
write failures stay visible and recoverable instead of reporting a false success.

Native menu text comes from the desktop catalog through bounded typed IPC. A new locale needs only
the shared registry and both catalogs; no second native translation table is required.

Menu bar behavior shares the same preference file: `autoCollapse`, `autoCollapseSeconds`
(5/10/20/30/60 seconds), `startCollapsed` and the `globalShortcut` switch are normalized in
`src/lib/settings.ts` and re-read by the native boundary after each successful write. The tray menu adds
expand, collapse, a temporary-space action and a runtime-only 30-minute auto-fold pause; its labels are
synced from the same catalog, so the native side never keeps a second translation table. The optional
⌥⌘T shortcut is registered
in Rust through the official global-shortcut plugin, without adding a frontend runtime dependency.

The shared dropdown explicitly focuses its trigger when opened. Safari/WKWebView does not always focus
buttons on pointer or accessibility activation, so keyboard selection must not rely on browser defaults.
