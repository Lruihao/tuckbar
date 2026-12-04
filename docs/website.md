# Product website

The independent static website is in `site/`, built with the existing Vite/TypeScript toolchain. It adds
no desktop runtime dependency. `pnpm site:dev` serves port 1432; `pnpm site:build` produces `site-dist`.
Desktop and website Vite caches are separate, and desktop file watching excludes website outputs. Both
development servers can run together without stale dependency URLs or cross-page reloads.
`pnpm site:acceptance` also prepares an actual local macOS `.app.zip` download from the current application.

The user-facing page contains the offer, a single real screenshot wall, enlargement, platform downloads,
checksum copying and release notes. The former single-screen slideshow, view tabs, second feature
section and public developer-guide links are removed. Developer instructions live in README and source documentation; the removed guide has no shipped page.

First use reads the visitor's OS, supported browser language and system color scheme. Manual language
and theme choices persist on the website. The theme button cycles system/light/dark;
platform selection starts with the current OS. Mobile/unknown systems leave the desktop choice open.
Shell, language and platform dropdowns share `src/shared/select-control.ts`, with inset chevrons,
keyboard navigation, Escape, disabled states and focus preservation.

The screenshot section combines the earlier two presentation areas. It shows two caption-free rows:
top moves left, bottom right, with a half-card-plus-half-gap starting stagger. Desktop cards grow to
560px and phone cards use about 82% of viewport width. Stable buttons contain images with four slight,
repeatable perspective angles. Hover pauses both rows and flattens only the targeted image; keyboard
focus also flattens it. `#showcase` and `#screenshots` address this same section.
`presentation.wallSpeedPxPerSecond` controls the CSS loop. No JavaScript frame loop or per-image
animation is used. Hover, hidden/offscreen pages, enlargement and explicit pause stop it. Keyboard and
reduced motion use flat, native scrolling with one accessible original set; copies cannot receive focus.
Resize allocates only the repeats needed to cover both endpoints. Every visible original or copy opens
the shared enlarged view. Closing returns pointer focus to its row or keyboard focus to its original.
The fit/original toggle and bounded native scroller preserve readable mobile detail and Escape recovery.

GitHub navigation derives from `app.config.json → repository` or the existing build override
`VITE_PUBLIC_REPOSITORY`; values must be an `owner/repo` slug. No link/request is fabricated when empty.
The header requests an actual Star count once, retaining only a number/time/repository cache record in
session storage. `site/site.config.json → github.cacheTtlMs` owns expiration. Requests omit credentials,
are limited to 64KiB and 10 seconds, and abort on disposal. Rate limits/offline/invalid data display 0, as specified for this template, while retaining the
repository link. Locale/theme rerenders reuse the result, without
rebuilding the page when the count arrives. The public footer keeps license, releases and feedback.

## Content and assets

Rename the product with `pnpm configure`; edit translated marketing copy in `site/src/i18n.ts`. Put actual
screenshots in `site/public/screenshots/`, then update `site/site.config.json`. The shipped samples are real
TuckBar browser-preview captures, not invented product screens. Preserve raster provenance. Fonts remain
system-local; no animation library, worker, particle loop or telemetry is included. Only the explicitly
requested, visible screenshot wall advances automatically; the desktop app has no such timer.

Screenshot and JS/CSS budgets are in `site/site.config.json`; `scripts/site-budget.mjs` checks the outputs
and rejects a native bridge/design-metadata leak. `.generated/dev` and `.generated/build` are separate disposable staging, not
source. Production builds always discard local preview archives unless `--local` was explicitly selected.

## Downloads and deployment

Release publication creates `downloads.json` and `SHA256SUMS.txt` from actual built installers. The website
can embed that snapshot with `SITE_DOWNLOADS_FILE`; otherwise it fetches the configured GitHub repository's
latest stable release once, with bounded input and timeout, and provides retry/empty states. Draft,
prerelease, foreign-host, updater-internal and missing platform assets never become user download links.

The website workflow is an inactive example at `templates/github/workflows/website.yml`. Activate it
as `.github/workflows/website.yml` using the [automation guide](../templates/github/README.md) when a
real product needs deployment; the scaffold itself does not run or deploy on pushes or releases.
The activated workflow builds trusted default-branch code and deploys through GitHub Pages. Enable Pages →
Source → GitHub Actions in the new repository once. A completed Release `workflow_run` refreshes the site from published stable metadata; draft or failed
tags never become downloads, and a later archival failure cannot suppress an already published version.
this also works when release publication used `GITHUB_TOKEN`, whose release events do not trigger another
workflow. Default-branch pushes and manual dispatch also work. Pages base paths derive from the actual
repository or configured `site.url`; external hosting can deploy `site-dist` as static files.

Set a public HTTPS `site.url` for canonical deployment and sitemap/robots generation. Keep signing secrets
out of frontend environment variables. `VITE_PUBLIC_REPOSITORY` contains only the public repository name.

Native packaging/updates use [Tauri](https://v2.tauri.app/) and deployment uses official GitHub Pages
actions. Presentation images are genuine shell captures; no third-party product screenshots or fonts
are included. Navigation is Home, Download, Changelog and FAQ. The configured GitHub icon/name/Star count appears
before the theme button. The default repository is the replaceable `biugle/appbox` placeholder.
Release notes occupy their own section and come from actual download/release metadata; FAQ questions
and answers use configurable Chinese semantic keys.
