# TuckBar — Development rules

Read [architecture](docs/architecture.md) first; load only the touched domain:
UI → [DESIGN.md](DESIGN.md), resources → [performance](docs/performance.md), release →
[releases](docs/releases.md), website → [website](docs/website.md), settings/i18n →
[settings](docs/settings.md), developer skills → [skills](docs/skills.md).
All implementation also follows [code standards](docs/code-standards.md).

- Minimize runtime memory, dependencies and startup work. Ask the developer before exceeding the configured
  budgets. Tooling/skills must never enter the application bundle.
- Product identity, window defaults, update feed and budgets belong to `app.config.json`; preferences have
  one schema/default source. Preserve future preference fields and default missing fields independently.
- i18n keys are readable Chinese semantic phrases, for example `t('打开示例')`. Synchronize all catalogs
  and placeholder names. Stable IPC commands, JSON field names and external protocols stay independent.
- Custom IPC goes through `src/lib/api.ts`; official window/update SDK calls are shell-owned integrations,
  not business-page dependencies. Add the minimum Tauri capabilities. Validate input;
  never concatenate untrusted data into commands or expose arbitrary filesystem access.
- Native writes are bounded, serialized and atomic. Dispose listeners/resources; avoid idle polling.
- UI actions use pointer, editing uses text, disabled controls use not-allowed and explain their state.
  Center icons/text, preserve keyboard focus, system chrome, reduced motion and responsive layouts.
- Initial language, download platform and appearance come from the user's system. Match supported
  regional languages and fall back only when unsupported; retain explicit user preferences.
- User-visible copy follows [polish-ui-copy](.agents/skills/polish-ui-copy/SKILL.md). UI work also follows
  [Impeccable](.agents/skills/impeccable/SKILL.md); verify actual rendering and preserve native expectations.
- Run the user's requested checks. `pnpm verify` runs sequential gates; do not run simultaneous Rust/TS
  gates. GUI acceptance is a separate, explicit task. Fix failures without weakening guards.
- Keep desktop and website outputs separate. Website images/animations, community docs, skills and
  installers must never enter the desktop frontend bundle. Respect reduced motion. The user-requested
  website screenshot wall may advance at its configured speed only while visible
  and unattended; pause on hover, keyboard focus, detail mode and hidden pages. Keep wall copies
  out of keyboard navigation and expose native scrolling for keyboard/reduced motion. No desktop background loops.
- Keep [changes/unreleased.md](changes/unreleased.md) current before commits/releases. Release notes are
  generated from real tags and commits; do not invent historical versions or embed the full archive in UI.
- Commit, push, tag, publish and install developer tools only when the user requests them. Do not
  synchronize global skills/MCP/hooks as a side effect. Never store signing secrets in the project.
- Repository automation is opt-in. Keep Dependabot and workflow examples in `templates/github/`, outside
  GitHub's active configuration paths. Enable only the selected examples for a real product on request.
- Prefer `rg` and focused reads. Update the owning document and tests when behavior contracts change.

## Delivery hygiene

- Keep the scaffold independent: no old product names, domain features, machine-specific paths or release
  endpoints in source, active documentation or configuration. Keep necessary third-party licenses/source records.
- Keep native menus aligned with actual shell capabilities. Configuration fields retain native clipboard,
  undo and selection; do not add editor/project menus to the template. Update native menu locale with the UI.
- Before delivery remove unused code, stale review screenshots, temporary downloads and disposable compile
  output. Keep only website source screenshots, required design records and the acceptance artifact.
- README must explain clean installation, rename/configuration, preview/build, validation, publishing and
  real platform/update prerequisites. Never call unrun native/CI/signed-upgrade checks passed.
