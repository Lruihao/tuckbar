# Updates and releases

TuckBar ships **macOS Universal** builds. The folding mechanism is macOS-only, so the release pipeline
does not publish Windows or Linux installers. The updater feed is served from GitHub Releases.

## Updater configuration

`app.config.json` is the source of truth:

- `repository` is `Lruihao/tuckbar`.
- `updates.enabled` is `true`; debug builds never check for updates.
- `updates.publicKey` is the Tauri updater public key. It is public and safe to commit.
- `updates.endpoint` is
  `https://github.com/Lruihao/tuckbar/releases/latest/download/latest.json`.

The matching **private key** must never enter the repository. Add it to the GitHub repository as
`TAURI_SIGNING_PRIVATE_KEY`, and add its password as `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if the key is
encrypted. The release workflow refuses to publish without the private key.

```sh
gh secret set TAURI_SIGNING_PRIVATE_KEY -R Lruihao/tuckbar < /safe/location/tuckbar.key
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD -R Lruihao/tuckbar < /safe/location/tuckbar.key.password
```

Keep a secure backup of the key and password. Installed apps only accept updates signed by the matching
public key, so rotating the key requires a new public key release and a manual update path for existing
users.

Apple code signing and notarization are optional and separate from updater signing. The release workflow
builds an unsigned DMG by default. To enable Developer ID signing/notarization, add the standard
`APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`,
`APPLE_PASSWORD`, and `APPLE_TEAM_ID` secrets and add them to the `tauri-action` env in
`.github/workflows/release.yml`. Without them the DMG may show a Gatekeeper warning.

## Release flow

The release pipeline is active in `.github/workflows/release.yml`. Pushing a `v*` tag triggers it.

1. Run `pnpm release <version>` (or `pnpm release patch|minor|major`). The command requires a clean
   `main` branch, validates the version, synchronizes all metadata, runs `pnpm verify`, commits
   `chore(release): prepare <version>`, and creates a local signed (annotated) tag.
2. Review the commit, then push both the branch and tag:
   `git push origin main v<version>`.
3. The workflow:
   - creates a draft release and collects the exact release notes and commit range;
   - builds a macOS Universal DMG and a signed `.app.tar.gz` updater archive;
   - generates `latest.json` for `darwin-aarch64` and `darwin-x86_64`, plus `downloads.json` and
     `SHA256SUMS.txt` from the actual artifacts;
   - publishes stable or prerelease releases with the full changelog and archives the released notes
     back to the default branch.
4. Already-published tags cannot be reused. Prerelease tags remain prereleases and do not replace the
   stable `latest` release.

`pnpm release` never pushes. If verification fails, the version changes remain uncommitted and no tag is
created, so the failure can be fixed before publishing. `pnpm release:prepare <version>` remains available
if you want to inspect the metadata changes before committing and tagging manually.

The pipeline publishes these assets:

| Asset                             | Purpose                                        |
| --------------------------------- | ---------------------------------------------- |
| `TuckBar_<version>_universal.dmg` | User download                                  |
| `TuckBar.app.tar.gz`              | Updater archive                                |
| `TuckBar.app.tar.gz.sig`          | Tauri signature checked before installation    |
| `latest.json`                     | Updater feed served by the configured endpoint |
| `downloads.json`                  | Website download metadata                      |
| `SHA256SUMS.txt`                  | Artifact checksums                             |
| `CHANGELOG.md`                    | Full release history                           |

The website deployment workflow is not enabled by this pipeline; `downloads.json` is produced so a
website workflow can consume it later.

## CI

`.github/workflows/ci.yml` checks every push and pull request:

- frontend formatting, types, tests, configuration checks, and both production builds on Ubuntu;
- native build, Rust formatting/checks, and Rust tests on macOS.

CI does not sign, package, or publish releases.

## Update behavior

The app checks `latest.json` only in release builds when updates are enabled. A manual check only checks;
the explicit **Download & restart** action downloads, verifies, and installs. Preferences are saved
before restart. Only the new version's notes are shown when an update exists; full history remains in
`CHANGELOG.md` and the release assets.

## Verification before publishing

Run `pnpm verify`, review `changes/unreleased.md`, confirm the signing secret is set, and test an
installation/update between two signed versions on Apple Silicon and Intel Macs. Local checks do not
prove Apple notarization or a real signed upgrade; those require the CI environment and Apple
credentials.
