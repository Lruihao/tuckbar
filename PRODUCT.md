# TuckBar

TuckBar is a lightweight macOS menu bar icon organizer. Users fold rarely used menu bar icons behind a
separator and bring them back with one click, without granting Accessibility, Screen Recording or any
other system permission. The first shipping scope is macOS; the desktop shell remains portable.

Users are macOS users whose menu bar is crowded by background apps. Success means a single visible
chevron controls a stable fold boundary, the app survives relaunches with its positions and preferences,
and its settings window only exists while it is open. Performance is a product requirement: the idle app
is two native status items plus a tray menu, with no polling, webview or background worker.

The settings window uses restrained neutral surfaces, subtle lavender accents, aligned controls, system
typography and clear hierarchy. It follows the system language and appearance on first launch and keeps
explicit choices afterwards. French, Spanish, Russian, Korean, Japanese and both Chinese variants are
included alongside English.

The menu bar boundary is the user's to arrange: icons to the left of the separator fold when collapsed,
icons to the right stay visible. The arrow toggles folding; the small accent-colored separator to its left
carries the fold width and marks the boundary. The separator has no action or menu, so it cannot be
mistaken for an application icon. If it is dragged to the arrow's right, the app re-creates it before
folding and stays expanded if the arrow would still be covered, so the arrow never disappears. Icons
between the separator and the arrow stay visible because the separator is the actual fold boundary.
The guide explains the ⌘-drag gesture; the app restores status item visibility if one is dragged off
the bar. Auto-fold waits a configurable 5–60 seconds after expansion and never runs an idle timer.

The wider shell keeps bounded atomic preference writes, configuration import/export, single-instance
focus, native menus, an optional signed updater (disabled until configured) and the template's release
tooling. Those capabilities must not turn the idle menu bar utility into a background web app.
