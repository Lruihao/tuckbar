//! Menu bar folding.
//!
//! The visible toggle arrow is a tray icon. To its left sits a second, empty
//! status item — the separator. Collapsing inflates the separator to the width
//! of the widest display, which pushes every icon to its left off the visible
//! bar; expanding returns the separator to a narrow gap. This is the
//! permission-free mechanism used by Hidden Bar and Dozer on macOS versions
//! before menu bar item visibility became a system feature.
//!
//! Users choose the boundary once: icons are ⌘-dragged across the separator,
//! and macOS persists both positions per autosave name.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Rect, Wry};

pub const STATE_EVENT: &str = "tuckbar:state";
const TRAY_ID: &str = "tuckbar.toggle";
const EXPANDED_LENGTH: f64 = 1.0;
const COLLAPSED_LENGTH: f64 = 10_000.0;
pub const DEFAULT_DELAY_SECONDS: u64 = 10;
pub const ALLOWED_DELAY_SECONDS: [u64; 5] = [5, 10, 20, 30, 60];

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MenubarState {
    pub collapsed: bool,
    pub auto_collapse: bool,
    pub auto_collapse_seconds: u64,
}

struct FoldState {
    collapsed: bool,
    auto_collapse: bool,
    delay_seconds: u64,
    generation: u64,
}

impl FoldState {
    const fn new() -> Self {
        Self {
            collapsed: false,
            auto_collapse: true,
            delay_seconds: DEFAULT_DELAY_SECONDS,
            generation: 0,
        }
    }
}

static STATE: Mutex<FoldState> = Mutex::new(FoldState::new());
#[cfg(target_os = "macos")]
static SEPARATOR: Mutex<Option<usize>> = Mutex::new(None);

fn state() -> MutexGuard<'static, FoldState> {
    STATE.lock().unwrap_or_else(|error| error.into_inner())
}

pub fn snapshot() -> MenubarState {
    let state = state();
    MenubarState {
        collapsed: state.collapsed,
        auto_collapse: state.auto_collapse,
        auto_collapse_seconds: state.delay_seconds,
    }
}

/// Creates the toggle arrow and the separator it inflates. The first launch
/// stays expanded so the separator is visible while the guide teaches the
/// boundary; later launches fold immediately when auto-fold is enabled.
pub fn setup(app: &AppHandle, first_launch: bool) -> tauri::Result<()> {
    let menu = tray_menu(app, &TrayLabels::default())?;
    let icon = tauri::image::Image::new(include_bytes!("../icons/tray-expanded.rgba"), 44, 44);
    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .icon_as_template(true)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("TuckBar")
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                toggle(tray.app_handle(), Some(rect));
            }
        })
        .build(app)?;

    #[cfg(target_os = "macos")]
    align_separator_to_arrow();
    #[cfg(target_os = "macos")]
    create_separator(false);

    apply_preferences(app, &crate::preferences::saved_value(app));
    if first_launch {
        // Keep the separator visible for the guide: no auto-fold countdown
        // starts until the first deliberate expand/collapse.
        let mut state = state();
        state.generation = state.generation.wrapping_add(1);
    } else if snapshot().auto_collapse {
        fold_at_launch(app);
    }
    Ok(())
}

/// Re-reads the behavior preferences after a save; called by the native
/// preferences boundary so the fold state follows the window without polling.
pub fn apply_preferences(app: &AppHandle, preferences: &Value) {
    let auto_collapse = preferences
        .get("autoCollapse")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let delay_seconds = preferences
        .get("autoCollapseSeconds")
        .and_then(Value::as_u64)
        .filter(|value| ALLOWED_DELAY_SECONDS.contains(value))
        .unwrap_or(DEFAULT_DELAY_SECONDS);
    let (generation, collapsed) = {
        let mut state = state();
        state.auto_collapse = auto_collapse;
        state.delay_seconds = delay_seconds;
        state.generation = state.generation.wrapping_add(1);
        (state.generation, state.collapsed)
    };
    emit_state(app);
    if auto_collapse && !collapsed {
        schedule_auto_collapse(app, generation);
    }
}

fn fold_at_launch(app: &AppHandle) {
    {
        let mut state = state();
        state.collapsed = true;
        state.generation = state.generation.wrapping_add(1);
    }
    emit_state(app);
    // Read the arrow from this thread so the main-thread fold can verify that
    // collapsing cannot cover it; `TrayIcon::rect` hops to the main thread and
    // waits, which must not be called from the main thread itself.
    let app = app.clone();
    std::thread::spawn(move || {
        // The status bar lays the items out asynchronously during launch. Wait
        // for a real arrow rect and let the saved separator slot settle;
        // otherwise the safety check runs on placeholder geometry and the
        // initial fold could cover the arrow.
        let mut arrow_rect = None;
        for _ in 0..20 {
            let rect = app
                .tray_by_id(TRAY_ID)
                .and_then(|tray| tray.rect().ok().flatten());
            if rect.as_ref().is_some_and(rect_is_usable) {
                arrow_rect = rect;
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        if arrow_rect.is_some() {
            std::thread::sleep(Duration::from_millis(150));
        }
        // A missing rect makes the guard keep the bar expanded, never fold
        // without knowing where the arrow is.
        apply_visual(&app, true, arrow_rect);
    });
}

fn toggle(app: &AppHandle, arrow_rect: Option<Rect>) {
    let (collapsed, generation) = {
        let mut state = state();
        state.collapsed = !state.collapsed;
        state.generation = state.generation.wrapping_add(1);
        (state.collapsed, state.generation)
    };
    apply_visual(app, collapsed, arrow_rect);
    emit_state(app);
    if !collapsed {
        schedule_auto_collapse(app, generation);
    }
}

fn schedule_auto_collapse(app: &AppHandle, generation: u64) {
    let (enabled, delay_seconds) = {
        let state = state();
        (state.auto_collapse, state.delay_seconds)
    };
    if !enabled {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(delay_seconds));
        let should_collapse = {
            let state = state();
            !state.collapsed && state.auto_collapse && state.generation == generation
        };
        if !should_collapse {
            return;
        }
        let mut state = state();
        if state.collapsed {
            return;
        }
        state.collapsed = true;
        state.generation = state.generation.wrapping_add(1);
        drop(state);
        // The arrow rect is read from this thread so the main-thread visual
        // update can restore the separator beside the arrow if the user moved
        // either item while the countdown was running.
        let arrow_rect = app
            .tray_by_id(TRAY_ID)
            .and_then(|tray| tray.rect().ok().flatten());
        apply_visual(&app, true, arrow_rect);
        emit_state(&app);
    });
}

fn emit_state(app: &AppHandle) {
    let _ = app.emit(STATE_EVENT, snapshot());
}

/// Status item lengths are main-thread-only AppKit state, so every visual
/// update is queued onto the main thread. The tiny icons are embedded as raw
/// RGBA to avoid a PNG decoder dependency.
fn apply_visual(app: &AppHandle, collapsed: bool, arrow_rect: Option<Rect>) {
    let app = app.clone();
    let _ = app.clone().run_on_main_thread(move || {
        let mut collapsed = collapsed;
        #[cfg(target_os = "macos")]
        {
            repair_separator_order(arrow_rect.as_ref());
            // The separator occupies the space to the left of its right edge.
            // If the arrow is not to the right of that edge, folding would
            // cover it; stay expanded and let the state follow the bar.
            if collapsed && !arrow_reachable(arrow_rect.as_ref()) {
                collapsed = false;
                let mut state = state();
                state.collapsed = false;
                state.generation = state.generation.wrapping_add(1);
                drop(state);
                emit_state(&app);
            }
            set_separator_length(if collapsed {
                COLLAPSED_LENGTH
            } else {
                EXPANDED_LENGTH
            });
        }
        if let Some(tray) = app.tray_by_id(TRAY_ID) {
            let bytes: &[u8] = if collapsed {
                include_bytes!("../icons/tray-collapsed.rgba")
            } else {
                include_bytes!("../icons/tray-expanded.rgba")
            };
            let icon = tauri::image::Image::new(bytes, 44, 44);
            let _ = tray.set_icon_with_as_template(Some(icon), true);
        }
    });
}

/// The status bar places a newly created spacer at the far left unless its
/// saved position says otherwise. Ordering values decrease to the right, so a
/// small offset above the arrow's value puts the spacer against the arrow's
/// left edge. This keeps the invisible boundary attached to the visible
/// marker across launches and follows an arrow the user has dragged.
#[cfg(target_os = "macos")]
fn align_separator_to_arrow() {
    use objc2_foundation::{NSString, NSUserDefaults};

    let defaults = NSUserDefaults::standardUserDefaults();
    let arrow = defaults.doubleForKey(&NSString::from_str(
        "NSStatusItem Preferred Position Item-0",
    ));
    if arrow > 0.0 {
        defaults.setDouble_forKey(
            arrow + 2.0,
            &NSString::from_str("NSStatusItem Preferred Position tuckbar.separator"),
        );
    }
}

/// Re-creates the separator only when it sits under or to the right of the
/// arrow; folding then grows it across the arrow and would push the toggle
/// offscreen. A gap between the separator and the arrow is the user's chosen
/// boundary — other apps' icons may live there — and must be left alone.
#[cfg(target_os = "macos")]
fn repair_separator_order(arrow_rect: Option<&Rect>) {
    use objc2::MainThreadMarker;

    let (Some(mtm), Some(rect)) = (MainThreadMarker::new(), arrow_rect) else {
        return;
    };
    let Some(window) = separator_window(mtm) else {
        return;
    };
    let frame = window.frame();
    let scale = window.backingScaleFactor();
    let Some(arrow_left) = rect_left_in_points(rect, scale) else {
        return;
    };
    // During launch AppKit may not have laid the tray out yet; a zero or
    // negative origin is placeholder geometry, not a real position.
    if arrow_left <= 0.0 {
        return;
    }
    let separator_right = frame.origin.x + frame.size.width;
    if separator_right > arrow_left + 2.0 {
        eprintln!(
            "TuckBar: separator at {separator_right}, arrow starts at {arrow_left}; restoring"
        );
        recreate_separator();
    }
}

/// Collapsing grows the separator leftwards from its right edge, so the arrow
/// stays visible only while it sits to the right of that edge. Missing
/// geometry is treated as unsafe: never fold without knowing where the arrow
/// is.
#[cfg(target_os = "macos")]
fn arrow_reachable(arrow_rect: Option<&Rect>) -> bool {
    use objc2::MainThreadMarker;

    let (Some(mtm), Some(rect)) = (MainThreadMarker::new(), arrow_rect) else {
        return false;
    };
    let Some(window) = separator_window(mtm) else {
        return false;
    };
    let frame = window.frame();
    let Some(arrow_left) = rect_left_in_points(rect, window.backingScaleFactor()) else {
        return false;
    };
    if arrow_left <= 0.0 {
        return false;
    }
    let separator_right = frame.origin.x + frame.size.width;
    arrow_left >= separator_right - 2.0
}

#[cfg(target_os = "macos")]
fn rect_is_usable(rect: &Rect) -> bool {
    use tauri::{Position, Size};

    match (&rect.position, &rect.size) {
        (Position::Physical(position), Size::Physical(size)) => {
            position.x as f64 > 0.0 && size.width as f64 > 0.0
        }
        (Position::Logical(position), Size::Logical(size)) => position.x > 0.0 && size.width > 0.0,
        _ => false,
    }
}

#[cfg(target_os = "macos")]
fn separator_window(
    mtm: objc2::MainThreadMarker,
) -> Option<objc2::rc::Retained<objc2_app_kit::NSWindow>> {
    use objc2_app_kit::NSStatusItem;

    let pointer = SEPARATOR.lock().ok().and_then(|separator| *separator)?;
    // SAFETY: the pointer owns the retained reference stored by create_separator.
    let item = unsafe { &*(pointer as *const NSStatusItem) };
    item.button(mtm)?.window()
}

#[cfg(target_os = "macos")]
fn rect_left_in_points(rect: &Rect, scale: f64) -> Option<f64> {
    use tauri::Position;

    match &rect.position {
        Position::Physical(position) => Some(position.x as f64 / scale),
        Position::Logical(position) => Some(position.x),
    }
}

#[cfg(target_os = "macos")]
fn recreate_separator() {
    use objc2::rc::Retained;
    use objc2_app_kit::{NSStatusBar, NSStatusItem};

    let pointer = SEPARATOR
        .lock()
        .ok()
        .and_then(|mut separator| separator.take());
    if let Some(pointer) = pointer {
        // SAFETY: create_separator leaked exactly one retained reference for
        // this pointer; taking it back balances that retain before the new
        // separator replaces it.
        if let Some(item) = unsafe { Retained::from_raw(pointer as *mut NSStatusItem) } {
            NSStatusBar::systemStatusBar().removeStatusItem(&item);
        }
    }
    create_separator(true);
}

#[cfg(target_os = "macos")]
fn create_separator(clear_saved: bool) {
    use objc2::rc::Retained;
    use objc2::{AllocAnyThread, MainThreadMarker};
    use objc2_app_kit::{NSImage, NSStatusBar};
    use objc2_foundation::{NSData, NSSize, NSString, NSUserDefaults};

    let Some(main_thread) = MainThreadMarker::new() else {
        return;
    };
    // A normal launch restores the separator's saved slot so the user's
    // boundary survives; the launch fold verifies it against the arrow. A
    // self-heal drops the stale slot so the recreated item cannot return to a
    // position that would cover the arrow.
    if clear_saved {
        NSUserDefaults::standardUserDefaults().removeObjectForKey(&NSString::from_str(
            "NSStatusItem Preferred Position tuckbar.separator",
        ));
    }
    let item = NSStatusBar::systemStatusBar().statusItemWithLength(EXPANDED_LENGTH);
    item.setAutosaveName(Some(&NSString::from_str("tuckbar.separator")));
    // The spacer is a small accent-colored boundary line. It has no action or
    // menu, so it cannot be mistaken for an application's icon. A status item
    // dragged off the bar persists as hidden; restore visibility on launch.
    item.setVisible(true);
    if let Some(button) = item.button(main_thread) {
        let data = NSData::with_bytes(include_bytes!("../icons/separator.png"));
        if let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) {
            image.setSize(NSSize {
                width: 6.0,
                height: 18.0,
            });
            image.setTemplate(false);
            button.setImage(Some(&image));
        }
    }
    // NSStatusBar owns the item; the pointer backs length updates for the
    // lifetime of the process.
    let pointer = Retained::as_ptr(&item) as usize;
    std::mem::forget(item);
    if let Ok(mut separator) = SEPARATOR.lock() {
        *separator = Some(pointer);
    }
}

#[cfg(target_os = "macos")]
fn set_separator_length(length: f64) {
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSStatusItem;

    if MainThreadMarker::new().is_none() {
        return;
    }
    let Ok(separator) = SEPARATOR.lock() else {
        return;
    };
    let Some(pointer) = *separator else {
        return;
    };
    // SAFETY: the pointer was created from a leaked Retained above and is only
    // dereferenced on the main thread while the app runs.
    let item = unsafe { &*(pointer as *const NSStatusItem) };
    item.setLength(length);
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TrayLabels {
    pub settings: Option<String>,
    pub quit: Option<String>,
}

fn tray_menu(app: &AppHandle, labels: &TrayLabels) -> tauri::Result<Menu<Wry>> {
    let settings = MenuItem::with_id(
        app,
        "tuckbar:settings",
        labels.settings.as_deref().unwrap_or("设置…"),
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(
        app,
        "tuckbar:quit",
        labels.quit.as_deref().unwrap_or("退出 TuckBar"),
        true,
        None::<&str>,
    )?;
    Menu::with_items(
        app,
        &[&settings, &PredefinedMenuItem::separator(app)?, &quit],
    )
}

#[tauri::command]
pub fn menubar_state() -> MenubarState {
    snapshot()
}

#[tauri::command]
pub async fn toggle_menubar(app: AppHandle) -> MenubarState {
    // Async commands run off the main thread, so reading the tray rect (which
    // hops to the main thread and waits) is safe and gives the collapse guard
    // the same geometry as a tray click.
    let arrow_rect = app
        .tray_by_id(TRAY_ID)
        .and_then(|tray| tray.rect().ok().flatten());
    toggle(&app, arrow_rect);
    snapshot()
}

#[tauri::command]
pub fn sync_tray_menu(app: AppHandle, labels: TrayLabels) -> Result<(), String> {
    if [labels.settings.as_deref(), labels.quit.as_deref()]
        .into_iter()
        .flatten()
        .any(|value| {
            value.trim().is_empty()
                || value.chars().count() > 120
                || value.chars().any(char::is_control)
        })
    {
        return Err("Invalid tray menu label".into());
    }
    let menu = tray_menu(&app, &labels).map_err(|error| error.to_string())?;
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_menu(Some(menu))
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}
