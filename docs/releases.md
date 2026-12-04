# Updates and releases

## First configuration

Repository automation is disabled in the scaffold. Dependabot and the Check/Release/Website workflows
live in `templates/github/`, outside GitHub's active paths. Copy only the required examples using the
[activation guide](../templates/github/README.md) before configuring a real product's release flow.
Local verification/build/release-preparation commands remain manual.

1. Create your own GitHub repository and choose a unique reverse-DNS identifier.
2. Run `pnpm configure --name "My App" --id com.example.myapp --repository owner/repo`.
3. Generate an updater key with `pnpm exec tauri signer generate -w /safe/location/app.key`.
4. Put the public key in the GitHub secret `APPBOX_UPDATER_PUBLIC_KEY`, the private key in
   `TAURI_SIGNING_PRIVATE_KEY`, and its password (if used) in `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
   Keep a secure backup of the private key; never commit it.
5. Configure local release testing with `pnpm configure --updater-key "PUBLIC_KEY" --updates`.

Updater signing is mandatory for published automatic updates. Apple/Windows OS code signing is separate:
macOS uses optional `APPLE_*` secrets through Tauri; Windows production signing requires the project's
certificate and a reviewed Tauri signing configuration. Unsigned OS packages can show platform warnings.

## Automated pipeline

After activating `templates/github/workflows/release.yml` as `.github/workflows/release.yml`,
`git tag vX.Y.Z` + `git push origin vX.Y.Z` triggers the release pipeline:

Use `pnpm release:prepare <version>` first in the new project's own Git repository. It validates semantic
version/tag reuse, fills an empty unreleased note from real reachable commits, and synchronizes product,
Cargo/lock/Tauri and page title metadata. It does not commit, tag or push. Run `pnpm verify`, review and
commit the resulting changes, then push that version's tag.

1. Check signing setup, collect the exact unreleased fragment and real commit range, create a draft release.
2. Build macOS Universal, Windows x64 NSIS, Linux x64 AppImage/deb with a version stamped from the tag.
3. Wait for every build. Download all assets and verify each supported updater artifact has its signature.
4. Generate one `latest.json`, a user-facing `downloads.json` and `SHA256SUMS.txt` from actual artifacts,
   upload them with full history/CHANGELOG, then publish. Already-published tags cannot be reused.
   Prereleases remain prereleases and do not replace the stable latest release.
5. Archive records to the default branch with a non-forced push and bounded retries; consume only the exact
   released summary, preserving concurrent new unreleased changes.
6. Website's completed Release `workflow_run` rebuilds trusted default-branch source with published
   download metadata and deploys through GitHub Pages. This avoids the `GITHUB_TOKEN` release-event trap.

The feed belongs to the configured repository, never this template's source. Runtime defaults to updates
off when repository/key setup is absent. Debug builds never check. A manual check only checks; the explicit
“Download & restart” action downloads, verifies and installs. Settings save before restart.

Only the new version's notes are shown in About when an update exists. Full history stays in the repository
and release assets. No generated `latest.json`, private keys, installers or historical archives enter the
frontend bundle. The manifest is created once after all matrix builds to avoid concurrent upload races.
Stable publication uses GitHub's semantic `make_latest=legacy` policy instead of force-promoting a slower,
older release. Website download classification and build-time generation share the same pure module.

## Verification before publishing

Run `pnpm verify`, review [changes/unreleased.md](../changes/unreleased.md), check branding/key setup,
and test installation/update between two signed versions on each target OS. Local checks here do not prove
Windows/Linux packaging or real signed upgrades; those need their CI/OS test environments.
