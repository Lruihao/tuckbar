#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod menubar;
mod native_menu;
mod preferences;
mod settings_transfer;
mod window_cursor;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager, WebviewWindowBuilder};

static QUITTING: AtomicBool = AtomicBool::new(false);

fn config() -> Value {
    serde_json::from_str(include_str!("../../app.config.json")).expect("validated app.config.json")
}

#[tauri::command]
fn app_info(app: tauri::AppHandle) -> Value {
    json!({"name": config()["name"], "version": app.package_info().version.to_string(),
        "platform": std::env::consts::OS, "architecture": std::env::consts::ARCH,
        "debug": cfg!(debug_assertions), "updatesReady": !cfg!(debug_assertions) && config()["updates"]["enabled"] == true })
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    app.restart()
}

#[tauri::command]
fn open_repository() -> Result<(), String> {
    let config = config();
    let repository = config["repository"]
        .as_str()
        .ok_or("Repository is not configured")?;
    if repository.is_empty()
        || !repository
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"/._-".contains(&c))
    {
        return Err("Invalid repository".into());
    }
    let url = format!("https://github.com/{repository}");
    #[cfg(target_os = "macos")]
    let mut command = {
        let mut c = std::process::Command::new("open");
        c.arg(&url);
        c
    };
    #[cfg(target_os = "windows")]
    let mut command = {
        use std::os::windows::process::CommandExt;
        let mut c = std::process::Command::new("cmd");
        c.creation_flags(0x08000000).args(["/C", "start", "", &url]);
        c
    };
    #[cfg(target_os = "linux")]
    let mut command = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(&url);
        c
    };
    let status = command
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err("Could not open repository".into())
    }
}

/// Opens the settings window, creating it on first use so a menu bar launch
/// never pays for a webview it does not need. The window configuration lives in
/// `tauri.conf.json` with `create: false`.
pub(crate) fn open_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    } else if let Some(window_config) = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .cloned()
    {
        match WebviewWindowBuilder::from_config(app, &window_config) {
            Ok(builder) => match builder.build() {
                Ok(window) => {
                    window_cursor::install(app, window.label());
                    let _ = window.set_focus();
                }
                Err(error) => eprintln!("TuckBar: could not open settings: {error}"),
            },
            Err(error) => eprintln!("TuckBar: invalid window configuration: {error}"),
        }
    }
    #[cfg(target_os = "macos")]
    let _ = app.show();
}

/// Quits through the window's close path when it is open, so pending
/// preference writes finish before the process exits.
fn quit_app(app: &AppHandle) {
    QUITTING.store(true, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.close();
    } else {
        app.exit(0);
    }
}

/// The first launch has no menu bar boundary yet, so show the short guide once.
fn is_first_launch(app: &AppHandle) -> bool {
    let Ok(directory) = app.path().app_config_dir() else {
        return false;
    };
    let marker = directory.join(".onboarded");
    if marker.exists() {
        return false;
    }
    let _ = std::fs::create_dir_all(&directory);
    let _ = std::fs::write(&marker, b"1");
    true
}

pub(crate) fn apply_global_shortcut(app: &AppHandle, preferences: &Value) {
    use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

    let shortcut = Shortcut::new(Some(Modifiers::ALT | Modifiers::META), Code::KeyT);
    let manager = app.global_shortcut();
    let _ = manager.unregister(shortcut.clone());
    if preferences
        .get("globalShortcut")
        .and_then(Value::as_bool)
        .unwrap_or(false)
    {
        if let Err(error) = manager.register(shortcut) {
            eprintln!("TuckBar: could not register global shortcut: {error}");
        }
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        menubar::toggle(app);
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            open_settings(app);
        }))
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                app.set_menu(native_menu::build(
                    app.handle(),
                    &native_menu::MenuLabels::default(),
                )?)?;
            }
            if !cfg!(debug_assertions) && config()["updates"]["enabled"] == true {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            let first_launch = is_first_launch(app.handle());
            menubar::setup(app.handle(), first_launch)?;
            apply_global_shortcut(app.handle(), &preferences::saved_value(app.handle()));
            if first_launch {
                open_settings(app.handle());
            }
            Ok(())
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "shell:quit" | "tuckbar:quit" => quit_app(app),
            "tuckbar:settings" => open_settings(app),
            "tuckbar:expand" => menubar::set_collapsed(app, false),
            "tuckbar:collapse" => menubar::set_collapsed(app, true),
            "tuckbar:reclaim" => menubar::expand_with_reclaim(app),
            "tuckbar:pause" => menubar::pause_auto_collapse(app),
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            preferences::load_preferences,
            preferences::save_preferences,
            restart_app,
            open_repository,
            native_menu::sync_native_menu,
            settings_transfer::import_settings_file,
            settings_transfer::export_settings_file,
            settings_transfer::import_settings_url,
            menubar::menubar_state,
            menubar::toggle_menubar,
            menubar::sync_tray_menu
        ])
        .build(tauri::generate_context!())
        .expect("application startup failed")
        .run(|app, event| match event {
            tauri::RunEvent::WindowEvent {
                event: tauri::WindowEvent::Destroyed,
                label,
                ..
            } => {
                // Closing the settings window keeps the menu bar utility alive;
                // quitting waits for the window's pending preference writes.
                if QUITTING.load(Ordering::SeqCst) {
                    app.exit(0);
                } else {
                    #[cfg(target_os = "macos")]
                    if label == "main" && !menubar::reclaiming() {
                        // Showing the settings window activates the app as a
                        // regular application. Once its last window is gone,
                        // return to the menu bar utility's accessory policy so
                        // no open TuckBar icon remains in the Dock. A temporary
                        // reclaim keeps the regular policy until it folds.
                        let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                    }
                    #[cfg(not(target_os = "macos"))]
                    let _ = label;
                }
            }
            // macOS requests an exit when the last window closes. Refuse it
            // unless the user chose Quit, so the menu bar items stay available
            // after the settings window is closed.
            tauri::RunEvent::ExitRequested { api, .. } => {
                if !QUITTING.load(Ordering::SeqCst) {
                    api.prevent_exit();
                }
            }
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => open_settings(app),
            _ => {}
        });
}
