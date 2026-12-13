# TuckBar

TuckBar is a lightweight macOS menu bar icon organizer. Users fold rarely used menu bar icons past
the arrow and bring them back with one click, without granting Accessibility, Screen Recording or any
other system permission. The first shipping scope is macOS; the desktop shell remains portable.

Users are macOS users whose menu bar is crowded by background apps. Success means a single visible
chevron controls a stable fold boundary, the app survives relaunches with its positions and preferences,
and its settings window only exists while it is open. Performance is a product requirement: the idle app
is two native status items plus a tray menu, with no polling, webview or background worker.

The settings window uses restrained neutral surfaces, subtle lavender accents, aligned controls, system
typography and clear hierarchy. It follows the system language and appearance on first launch and keeps
explicit choices afterwards. French, Spanish, Russian, Korean, Japanese and both Chinese variants are
included alongside English.

The menu bar boundary is the user's to arrange: icons to the left of the arrow fold when collapsed,
icons to the right stay visible. The arrow is the only visible status item and marks the fold
boundary; an invisible spacer status item sits immediately to its left, carries the fold width and
is hidden whenever the bar is expanded, so no separator line or blank slot is shown. Before each fold
the spacer is aligned to the arrow's saved position, then hidden again on expansion. The arrow
toggles folding. When a wide application menu still covers folded icons, an option-click temporarily
switches the app to the regular activation policy so its short menu frees the area (showing a brief
Dock icon); collapsing returns activation to the previous app and the accessory policy while TuckBar
is still frontmost, without an additional permission. The guide explains
the ⌘-drag gesture; the app restores status item visibility if
one is dragged off the bar. Auto-fold waits a configurable 5–60 seconds after expansion and never
runs an idle timer.

The wider shell keeps bounded atomic preference writes, configuration import/export, single-instance
focus, native menus, an optional signed updater (disabled until configured) and the template's release
tooling. Those capabilities must not turn the idle menu bar utility into a background web app.
