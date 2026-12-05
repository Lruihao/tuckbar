//! Menu bar folding.
//!
//! The visible toggle arrow is a tray icon. An invisible spacer status item
//! sits immediately to its left. Collapsing aligns the spacer with the arrow,
//! reveals it and inflates it to the width of the widest display, which pushes
//! every icon to its left off the visible bar; expanding restores the minimum
//! slot and hides the spacer again, leaving only the arrow. This is the
//! permission-free mechanism used by Hidden Bar and Dozer on macOS versions
//! before menu bar item visibility became a system feature.
//!
//! The arrow itself marks the boundary: users ⌘-drag it into place, and macOS
//! persists both positions per autosave name.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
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
    paused_until: Option<Instant>,
}

impl FoldState {
    const fn new() -> Self {
        Self {
            collapsed: false,
            auto_collapse: true,
            delay_seconds: DEFAULT_DELAY_SECONDS,
            generation: 0,
            paused_until: None,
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

/// Creates the toggle arrow and the invisible spacer it inflates. The first
/// launch stays expanded so the guide explains the arrow; later launches fold
/// immediately unless the user disabled the launch fold.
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
                ..
            } = event
            {
                toggle(tray.app_handle());
            }
        })
        .build(app)?;

    #[cfg(target_os = "macos")]
    align_separator_to_arrow();
    #[cfg(target_os = "macos")]
    create_separator();
    // No placeholder slot while the bar is expanded; the spacer is revealed
    // only for a fold.
    #[cfg(target_os = "macos")]
    set_separator_visible(false);

    let preferences = crate::preferences::saved_value(app);
    apply_preferences(app, &preferences);
    let start_collapsed = preferences
        .get("startCollapsed")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    if first_launch || !start_collapsed {
        // The first launch stays expanded for the guide; disabling the launch
        // fold also cancels the auto-collapse countdown that apply_preferences
        // scheduled a moment ago.
        let mut state = state();
        state.generation = state.generation.wrapping_add(1);
    } else {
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
    // The status bar lays the items out asynchronously during launch; wait for
    // a real arrow rect so the spacer is aligned to the arrow's settled
    // position before the first fold.
    let app = app.clone();
    std::thread::spawn(move || {
        for _ in 0..20 {
            let rect = app
                .tray_by_id(TRAY_ID)
                .and_then(|tray| tray.rect().ok().flatten());
            if rect.as_ref().is_some_and(rect_is_usable) {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        std::thread::sleep(Duration::from_millis(150));
        apply_visual(&app, true);
    });
}

pub(crate) fn set_collapsed(app: &AppHandle, collapsed: bool) {
    let generation = {
        let mut state = state();
        if state.collapsed == collapsed {
            return;
        }
        state.collapsed = collapsed;
        state.generation = state.generation.wrapping_add(1);
        state.generation
    };
    apply_visual(app, collapsed);
    emit_state(app);
    if !collapsed {
        schedule_auto_collapse(app, generation);
    }
}

pub(crate) fn toggle(app: &AppHandle) {
    let collapsed = state().collapsed;
    set_collapsed(app, !collapsed);
}

/// Temporarily suppresses auto-collapse. The pause is runtime-only and resets
/// when the app relaunches; a later manual toggle can still fold the bar.
pub(crate) fn pause_auto_collapse(app: &AppHandle) {
    let mut state = state();
    state.paused_until = Some(Instant::now() + Duration::from_secs(30 * 60));
    state.generation = state.generation.wrapping_add(1);
    drop(state);
    emit_state(app);
}

fn schedule_auto_collapse(app: &AppHandle, generation: u64) {
    let (enabled, delay_seconds, paused) = {
        let state = state();
        (
            state.auto_collapse,
            state.delay_seconds,
            state
                .paused_until
                .is_some_and(|until| until > Instant::now()),
        )
    };
    if !enabled || paused {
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
        apply_visual(&app, true);
        emit_state(&app);
    });
}

fn emit_state(app: &AppHandle) {
    let _ = app.emit(STATE_EVENT, snapshot());
}

/// Status item lengths are main-thread-only AppKit state, so every visual
/// update is queued onto the main thread. The tiny icons are embedded as raw
/// RGBA to avoid a PNG decoder dependency.
fn apply_visual(app: &AppHandle, collapsed: bool) {
    let app = app.clone();
    let _ = app.clone().run_on_main_thread(move || {
        #[cfg(target_os = "macos")]
        {
            if collapsed {
                align_separator_to_arrow();
                set_separator_visible(true);
            }
            set_separator_length(if collapsed {
                COLLAPSED_LENGTH
            } else {
                EXPANDED_LENGTH
            });
            if !collapsed {
                set_separator_visible(false);
            }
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
fn create_separator() {
    use objc2::rc::Retained;
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSStatusBar;
    use objc2_foundation::NSString;

    if MainThreadMarker::new().is_none() {
        return;
    }
    // A normal launch restores the separator's saved slot so the user's
    // boundary survives; each fold re-aligns it to the arrow first.
    let item = NSStatusBar::systemStatusBar().statusItemWithLength(EXPANDED_LENGTH);
    item.setAutosaveName(Some(&NSString::from_str("tuckbar.separator")));
    // The spacer stays hidden while expanded and is revealed for each fold.
    // A status item dragged off the bar persists as hidden; restore
    // visibility on launch.
    item.setVisible(true);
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

#[cfg(target_os = "macos")]
fn set_separator_visible(visible: bool) {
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
    item.setVisible(visible);
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TrayLabels {
    pub expand: Option<String>,
    pub collapse: Option<String>,
    pub pause: Option<String>,
    pub settings: Option<String>,
    pub quit: Option<String>,
}

fn tray_menu(app: &AppHandle, labels: &TrayLabels) -> tauri::Result<Menu<Wry>> {
    let expand = MenuItem::with_id(
        app,
        "tuckbar:expand",
        labels.expand.as_deref().unwrap_or("展开图标"),
        true,
        None::<&str>,
    )?;
    let collapse = MenuItem::with_id(
        app,
        "tuckbar:collapse",
        labels.collapse.as_deref().unwrap_or("收起图标"),
        true,
        None::<&str>,
    )?;
    let pause = MenuItem::with_id(
        app,
        "tuckbar:pause",
        labels.pause.as_deref().unwrap_or("暂停自动收起 30 分钟"),
        true,
        None::<&str>,
    )?;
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
    let first_separator = PredefinedMenuItem::separator(app)?;
    let second_separator = PredefinedMenuItem::separator(app)?;
    Menu::with_items(
        app,
        &[
            &expand,
            &collapse,
            &pause,
            &first_separator,
            &settings,
            &second_separator,
            &quit,
        ],
    )
}

#[tauri::command]
pub fn menubar_state() -> MenubarState {
    snapshot()
}

#[tauri::command]
pub fn toggle_menubar(app: AppHandle) -> MenubarState {
    toggle(&app);
    snapshot()
}

#[tauri::command]
pub fn sync_tray_menu(app: AppHandle, labels: TrayLabels) -> Result<(), String> {
    if [
        labels.expand.as_deref(),
        labels.collapse.as_deref(),
        labels.pause.as_deref(),
        labels.settings.as_deref(),
        labels.quit.as_deref(),
    ]
    .into_iter()
    .flatten()
    .any(|value| {
        value.trim().is_empty()
            || value.chars().count() > 120
            || value.chars().any(char::is_control)
    }) {
        return Err("Invalid tray menu label".into());
    }
    let menu = tray_menu(&app, &labels).map_err(|error| error.to_string())?;
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_menu(Some(menu))
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}
