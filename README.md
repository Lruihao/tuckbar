# TuckBar

English · [简体中文](README.zh-CN.md)

A lightweight menu bar icon organizer. Click the arrow in the menu bar and the icons you rarely use
move out of view; click again and they return instantly. No Accessibility, Screen Recording, or any
other system permission required.

Built with Tauri 2, Rust, and the system WebView. The settings window is created only when opened; at
idle, the app is just two native menu bar status items (only the arrow is visible when expanded).

## Preview

### Menu bar

![Menu bar expanded and collapsed](docs/images/menubar.png)

The arrow itself marks the fold boundary. When expanded there is no separator line or blank slot, and
the icons left of the arrow stay visible; when collapsed those icons are tucked away while the arrow
and the icons to its right remain visible.

### Main window

![TuckBar main window](docs/images/main-interface.png)

The main window shows the current fold state, lets you expand or collapse with one click, and explains
how to adjust the boundary by ⌘-dragging the arrow.

## How it works

- The menu bar shows a single visible arrow (the toggle). An invisible spacer status item sits to its
  left, hidden while expanded, and carries the fold width.
- Collapsing expands the spacer to 10,000 pt (wider than the widest display), pushing every icon to its
  left off the visible menu bar; expanding restores it to the minimum width and hides it, leaving no
  separator line or blank slot.
- This is the classic approach used by Hidden Bar, Dozer, and similar tools on macOS 26 and earlier. It
  does not rely on the native menu bar visibility APIs introduced in macOS 27.
- The arrow itself is the fold marker: icons to its left hide when collapsed, while icons to its right
  stay visible. Before every fold the spacer is aligned to the arrow's saved position. Both status item
  positions are persisted by macOS with a stable key and a local backup, so dragging the arrow moves
  the boundary and update restarts keep it.
- If the active app's menus still cover folded icons, hold ⌥ while clicking the arrow (or choose the
  tray's space action) to temporarily switch TuckBar to the regular activation policy; its short menu
  frees the area and TuckBar appears briefly in the Dock. Collapsing restores the previous app and
  the accessory policy. This uses only public AppKit activation and no additional permission.

## Getting started

1. After launch, an arrow appears in the menu bar; the arrow is the fold marker. The settings window
   opens on first launch.
2. Hold ⌘ and drag the arrow into place: icons to its left hide when collapsed, icons to its right stay
   visible.
3. Click the arrow to collapse or expand. Right-click it for temporary space, a 30-minute auto-fold
   pause, Settings, or Quit.
4. Adjust auto-fold, the delay, launch at login, the launch fold, and the optional ⌥⌘T global shortcut
   in Settings → General.

## Development

Requires Node.js 22.12+, pnpm 10, Rust 1.90+, and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (Xcode Command Line Tools on macOS).

```sh
pnpm install --frozen-lockfile
pnpm app:dev     # native app (the real menu bar behavior can only be verified here)
pnpm dev         # browser preview (UI only; cannot control the system menu bar)
```

Build a movable app bundle:

```sh
pnpm app:build -- --bundles app
```

Verify (formatting, types, frontend tests, script tests, Rust checks, Rust tests, and both frontend
build budgets):

```sh
pnpm verify
```

`app.config.json` is the single source for the name, identifier, version, window, and resource budgets;
run `pnpm configure` after changing it to sync the Tauri metadata. `src-tauri/src/menubar.rs` owns the
fold engine; preferences are maintained by `src/lib/settings.ts` and `src-tauri/src/preferences.rs`.

Prepare a complete release locally with:

```sh
pnpm release 0.2.0
```

It synchronizes the version metadata, runs `pnpm verify`, commits, and creates the release tag. Review
the commit, then push `main` and the tag; the GitHub Actions workflow builds and publishes the release.

## Limitations

- Do not run other menu bar folding tools (iBar, Hidden Bar, Dozer, etc.) at the same time: they push
  each other's status items offscreen, making the new tool appear to "disappear." Quit the old tool and
  remove its login item in System Settings before migrating.
- Targets the menu bar layout up to macOS 26; macOS 27 changed the menu bar architecture, and the
  third-party status-item widening approach may be ignored.
- macOS's own items (Clock, Control Center, etc.) always remain visible.
- The fold boundary is determined by the left side of the arrow; the arrow is the marker, so drag the
  icons you want to fold to its left.
- Auto-fold starts counting only after expansion; opening a menu does not interrupt it.
- Enable launch at login in Settings → General, or check it in System Settings → General → Login Items.

## Documentation

- [Architecture](docs/architecture.md) · [Code standards](docs/code-standards.md) · [Settings](docs/settings.md)
- [Releases](docs/releases.md) · [Design](DESIGN.md) · [Performance](docs/performance.md)
- Template source: [appbox](https://github.com/biugle/appbox)
