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
//!
//! When the frontmost app's menus leave too little room, an option-click (or
//! the tray action) temporarily switches this app to the regular activation
//! policy and activates it, showing a brief Dock icon. Its short menu frees the
//! menu bar area without moving any status item; collapsing restores the
//! previous app and the accessory policy. This uses only public AppKit
//! activation and needs no additional system permission.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
#[cfg(target_os = "macos")]
use tauri::Manager;
use tauri::{AppHandle, Emitter, Rect, Wry};

pub const STATE_EVENT: &str = "tuckbar:state";
const TRAY_ID: &str = "tuckbar.toggle";
const EXPANDED_LENGTH: f64 = 1.0;
const COLLAPSED_LENGTH: f64 = 10_000.0;
pub const DEFAULT_DELAY_SECONDS: u64 = 10;
pub const ALLOWED_DELAY_SECONDS: [u64; 5] = [5, 10, 20, 30, 60];
#[cfg(target_os = "macos")]
const ARROW_AUTOSAVE_NAME: &str = "tuckbar.arrow";
#[cfg(target_os = "macos")]
const ARROW_POSITION_KEY: &str = "NSStatusItem Preferred Position tuckbar.arrow";
#[cfg(target_os = "macos")]
const LEGACY_ARROW_POSITION_KEY: &str = "NSStatusItem Preferred Position Item-0";
#[cfg(target_os = "macos")]
const ARROW_POSITION_BACKUP_KEY: &str = "tuckbar.arrowPosition";
#[cfg(target_os = "macos")]
const ARROW_EXIT_PENDING_KEY: &str = "tuckbar.arrowExitPending";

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
    reclaiming: bool,
    previous_frontmost_pid: Option<i32>,
}

impl FoldState {
    const fn new() -> Self {
        Self {
            collapsed: false,
            auto_collapse: true,
            delay_seconds: DEFAULT_DELAY_SECONDS,
            generation: 0,
            paused_until: None,
            reclaiming: false,
            previous_frontmost_pid: None,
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

/// True while the temporary space reclaim owns the regular activation policy.
/// The settings-window teardown uses this to avoid hiding the reclaimed menu
/// bar before the user folds it again.
#[cfg(target_os = "macos")]
pub(crate) fn reclaiming() -> bool {
    state().reclaiming
}

/// Creates the toggle arrow and the invisible spacer it inflates. The first
/// launch stays expanded so the guide explains the arrow; later launches fold
/// immediately unless the user disabled the launch fold.
pub fn setup(app: &AppHandle, first_launch: bool) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    prepare_arrow_position();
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
                #[cfg(target_os = "macos")]
                let reclaim = option_pressed();
                #[cfg(not(target_os = "macos"))]
                let reclaim = false;
                if reclaim {
                    expand_with_reclaim(tray.app_handle());
                } else {
                    toggle(tray.app_handle());
                }
            }
        })
        .build(app)?;

    #[cfg(target_os = "macos")]
    configure_arrow_autosave(app);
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

/// Expands the bar while temporarily taking over the frontmost app's menu
/// area. Switching to a regular app shows TuckBar's short menu in place of the
/// wide application menu, making icons hidden by that menu reachable without
/// moving any status item. Collapsing restores the previous app and the
/// accessory policy while TuckBar is still frontmost.
pub(crate) fn expand_with_reclaim(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    {
        // The settings window already makes TuckBar a regular, focused app;
        // expanding from there must not take focus away from that window.
        if app.get_webview_window("main").is_some() {
            set_collapsed(app, false);
            return;
        }
        let app = app.clone();
        let _ = app.clone().run_on_main_thread(move || {
            use objc2::MainThreadMarker;

            if MainThreadMarker::new().is_none() {
                return;
            }
            if app.get_webview_window("main").is_some() {
                set_collapsed(&app, false);
                return;
            }
            let own_pid = std::process::id() as i32;
            let frontmost = frontmost_pid();
            let was_collapsed = state().collapsed;
            if frontmost != Some(own_pid) {
                {
                    let mut state = state();
                    state.reclaiming = true;
                    state.previous_frontmost_pid = frontmost;
                }
                activate_self();
            }
            set_collapsed(&app, false);
            if !was_collapsed {
                // An already-expanded bar owns a pending auto-fold timer;
                // restart it so the reclaimed space is not folded right away.
                restart_auto_collapse(&app);
            }
        });
    }
    #[cfg(not(target_os = "macos"))]
    set_collapsed(app, false);
}

/// Restarts a pending auto-fold countdown after an already-expanded bar
/// enters the temporary reclaim mode.
#[cfg(target_os = "macos")]
fn restart_auto_collapse(app: &AppHandle) {
    let generation = {
        let mut state = state();
        state.generation = state.generation.wrapping_add(1);
        state.generation
    };
    schedule_auto_collapse(app, generation);
}

/// The previous app is restored only when TuckBar is still the active app.
/// If the user switched anywhere else meanwhile, collapsing must not steal
/// activation back.
#[cfg(any(target_os = "macos", test))]
fn restore_target(frontmost: Option<i32>, previous: Option<i32>, own: i32) -> Option<i32> {
    let previous = previous?;
    (frontmost == Some(own) && previous != own).then_some(previous)
}

#[cfg(target_os = "macos")]
#[allow(deprecated)]
fn finish_reclaim(app: &AppHandle) {
    let previous = {
        let mut state = state();
        if !state.reclaiming {
            return;
        }
        state.reclaiming = false;
        state.previous_frontmost_pid.take()
    };
    if app.get_webview_window("main").is_some() {
        // The settings window needs the regular policy and owns focus.
        return;
    }
    let own_pid = std::process::id() as i32;
    if let Some(target) = restore_target(frontmost_pid(), previous, own_pid) {
        use objc2::MainThreadMarker;
        use objc2_app_kit::{NSApplication, NSApplicationActivationOptions, NSRunningApplication};

        if let Some(application) =
            NSRunningApplication::runningApplicationWithProcessIdentifier(target)
        {
            if objc2::available!(macos = 14.0, ..) {
                if let Some(marker) = MainThreadMarker::new() {
                    let current = NSRunningApplication::currentApplication();
                    let app = NSApplication::sharedApplication(marker);
                    app.yieldActivationToApplication(&application);
                    application.activateFromApplication_options(
                        &current,
                        NSApplicationActivationOptions::empty(),
                    );
                }
            } else {
                #[allow(deprecated)]
                application
                    .activateWithOptions(NSApplicationActivationOptions::ActivateIgnoringOtherApps);
            }
        }
    }
    restore_accessory_policy();
}

/// True while the option key is part of the click being handled. Tray events
/// are delivered on the main thread; a non-main callback falls back to the
/// normal toggle.
#[cfg(target_os = "macos")]
fn option_pressed() -> bool {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSEvent, NSEventModifierFlags};

    if MainThreadMarker::new().is_none() {
        return false;
    }
    NSEvent::modifierFlags_class().contains(NSEventModifierFlags::Option)
}

#[cfg(target_os = "macos")]
fn frontmost_pid() -> Option<i32> {
    use objc2_app_kit::NSWorkspace;

    NSWorkspace::sharedWorkspace()
        .frontmostApplication()
        .map(|application| application.processIdentifier() as i32)
}

#[cfg(target_os = "macos")]
#[allow(deprecated)]
fn activate_self() {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication, NSApplicationActivationPolicy};

    let Some(marker) = MainThreadMarker::new() else {
        return;
    };
    let application = NSApplication::sharedApplication(marker);
    // An accessory app has no menu bar, so switch to the regular policy for
    // the temporary space reclaim. The Dock icon is visible only until the
    // bar folds again.
    application.setActivationPolicy(NSApplicationActivationPolicy::Regular);
    if objc2::available!(macos = 14.0, ..) {
        application.activate();
    } else {
        #[allow(deprecated)]
        application.activateIgnoringOtherApps(true);
    }
}

#[cfg(target_os = "macos")]
fn restore_accessory_policy() {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication, NSApplicationActivationPolicy};

    let Some(marker) = MainThreadMarker::new() else {
        return;
    };
    NSApplication::sharedApplication(marker)
        .setActivationPolicy(NSApplicationActivationPolicy::Accessory);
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
        if collapsed {
            #[cfg(target_os = "macos")]
            finish_reclaim(&app);
        }
    });
}

/// Picks the user-set arrow position. The backup lives in our own defaults
/// and survives the system deleting `NSStatusItem Preferred Position` when the
/// tray item is torn down for an update restart.
#[cfg(any(target_os = "macos", test))]
fn choose_arrow_position(backup: f64, current: f64, legacy: f64) -> Option<f64> {
    [backup, current, legacy]
        .into_iter()
        .find(|value| value.is_finite() && *value > 0.0)
}

/// Restores the backed-up arrow position before the tray item is created.
/// Tauri creates the item before the explicit autosave name is applied, so the
/// legacy key is written too; that keeps the first launch after migration in
/// the user's position. The new key takes over after the explicit name is set.
#[cfg(target_os = "macos")]
fn prepare_arrow_position() {
    use objc2_foundation::{NSString, NSUserDefaults};

    let defaults = NSUserDefaults::standardUserDefaults();
    let backup = defaults.doubleForKey(&NSString::from_str(ARROW_POSITION_BACKUP_KEY));
    let current = defaults.doubleForKey(&NSString::from_str(ARROW_POSITION_KEY));
    let legacy = defaults.doubleForKey(&NSString::from_str(LEGACY_ARROW_POSITION_KEY));
    // A graceful quit/restart marks the backup as authoritative because
    // Tauri's cleanup can make macOS drop or default the system key. After a
    // crash the current system key is newer than the backup.
    let pending = defaults.boolForKey(&NSString::from_str(ARROW_EXIT_PENDING_KEY));
    let position = if pending {
        choose_arrow_position(backup, current, legacy)
    } else {
        choose_arrow_position(0.0, current, legacy)
            .or_else(|| choose_arrow_position(backup, 0.0, 0.0))
    };
    let pending_key = NSString::from_str(ARROW_EXIT_PENDING_KEY);
    let Some(position) = position else {
        defaults.setBool_forKey(false, &pending_key);
        #[allow(deprecated)]
        let _ = defaults.synchronize();
        return;
    };
    defaults.setDouble_forKey(position, &NSString::from_str(ARROW_POSITION_KEY));
    defaults.setDouble_forKey(position, &NSString::from_str(LEGACY_ARROW_POSITION_KEY));
    defaults.setDouble_forKey(position, &NSString::from_str(ARROW_POSITION_BACKUP_KEY));
    defaults.setBool_forKey(false, &pending_key);
    #[allow(deprecated)]
    let _ = defaults.synchronize();
}

/// Gives the tray arrow a stable autosave key instead of Tauri's implicit
/// creation-order key, so its position cannot swap with another item later.
#[cfg(target_os = "macos")]
fn configure_arrow_autosave(app: &AppHandle) {
    use objc2_foundation::NSString;

    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };
    let _ = tray.with_inner_tray_icon(|inner| {
        if let Some(item) = inner.ns_status_item() {
            item.setAutosaveName(Some(&NSString::from_str(ARROW_AUTOSAVE_NAME)));
        }
    });
}

/// Snapshots the current arrow position before quit/restart. macOS clears the
/// system position key when the tray item is removed during Tauri's cleanup;
/// the backup restores the boundary on the next launch.
#[cfg(target_os = "macos")]
pub(crate) fn save_arrow_position() {
    use objc2_foundation::{NSString, NSUserDefaults};

    let defaults = NSUserDefaults::standardUserDefaults();
    let current = defaults.doubleForKey(&NSString::from_str(ARROW_POSITION_KEY));
    let legacy = defaults.doubleForKey(&NSString::from_str(LEGACY_ARROW_POSITION_KEY));
    let Some(position) = choose_arrow_position(0.0, current, legacy) else {
        return;
    };
    defaults.setDouble_forKey(position, &NSString::from_str(ARROW_POSITION_BACKUP_KEY));
    defaults.setBool_forKey(true, &NSString::from_str(ARROW_EXIT_PENDING_KEY));
    #[allow(deprecated)]
    let _ = defaults.synchronize();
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
    let current = defaults.doubleForKey(&NSString::from_str(ARROW_POSITION_KEY));
    let legacy = defaults.doubleForKey(&NSString::from_str(LEGACY_ARROW_POSITION_KEY));
    if let Some(arrow) = choose_arrow_position(0.0, current, legacy) {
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
    pub reclaim: Option<String>,
    pub pause: Option<String>,
    pub settings: Option<String>,
    pub quit: Option<String>,
}

fn tray_menu(app: &AppHandle, labels: &TrayLabels) -> tauri::Result<Menu<Wry>> {
    let reclaim = MenuItem::with_id(
        app,
        "tuckbar:reclaim",
        labels.reclaim.as_deref().unwrap_or("展开并临时腾出空间"),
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
            &reclaim,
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
        labels.reclaim.as_deref(),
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

#[cfg(test)]
mod tests {
    use super::{choose_arrow_position, restore_target};

    #[test]
    fn restores_the_previous_app_only_while_this_app_is_frontmost() {
        assert_eq!(restore_target(Some(7), Some(9), 7), Some(9));
        assert_eq!(restore_target(None, Some(9), 7), None);
        assert_eq!(restore_target(Some(9), Some(7), 7), None);
        assert_eq!(restore_target(Some(7), Some(7), 7), None);
        assert_eq!(restore_target(Some(7), None, 7), None);
    }

    #[test]
    fn prefers_the_backed_up_arrow_position() {
        assert_eq!(choose_arrow_position(433.0, 500.0, 600.0), Some(433.0));
        assert_eq!(choose_arrow_position(0.0, 500.0, 600.0), Some(500.0));
        assert_eq!(choose_arrow_position(0.0, 0.0, 600.0), Some(600.0));
        assert_eq!(choose_arrow_position(0.0, 0.0, 0.0), None);
        assert_eq!(choose_arrow_position(f64::NAN, 500.0, 0.0), Some(500.0));
    }
}
