//! The shell's own menus: application, text input and window controls only.

#[cfg(target_os = "macos")]
use tauri::menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu};

#[derive(serde::Deserialize, Default)]
pub struct MenuLabels {
    pub about: Option<String>,
    pub quit: Option<String>,
    pub input: Option<String>,
    pub window: Option<String>,
    pub hide: Option<String>,
    pub hide_others: Option<String>,
    pub undo: Option<String>,
    pub redo: Option<String>,
    pub cut: Option<String>,
    pub copy: Option<String>,
    pub paste: Option<String>,
    pub select_all: Option<String>,
    pub minimize: Option<String>,
    pub fullscreen: Option<String>,
    pub close: Option<String>,
}

#[cfg(target_os = "macos")]
pub fn build(app: &tauri::AppHandle, labels: &MenuLabels) -> tauri::Result<Menu<tauri::Wry>> {
    let name = app
        .config()
        .product_name
        .as_deref()
        .unwrap_or(&app.package_info().name);
    let about = AboutMetadata {
        name: Some(name.to_string()),
        version: Some(app.package_info().version.to_string()),
        ..Default::default()
    };
    let application = Submenu::with_items(
        app,
        name,
        true,
        &[
            &PredefinedMenuItem::about(app, labels.about.as_deref(), Some(about))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, labels.hide.as_deref())?,
            &PredefinedMenuItem::hide_others(app, labels.hide_others.as_deref())?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(
                app,
                "shell:quit",
                labels.quit.as_deref().unwrap_or("Quit"),
                true,
                Some("CmdOrCtrl+Q"),
            )?,
        ],
    )?;
    let input = Submenu::with_items(
        app,
        labels.input.as_deref().unwrap_or("Input"),
        true,
        &[
            &PredefinedMenuItem::undo(app, labels.undo.as_deref())?,
            &PredefinedMenuItem::redo(app, labels.redo.as_deref())?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, labels.cut.as_deref())?,
            &PredefinedMenuItem::copy(app, labels.copy.as_deref())?,
            &PredefinedMenuItem::paste(app, labels.paste.as_deref())?,
            &PredefinedMenuItem::select_all(app, labels.select_all.as_deref())?,
        ],
    )?;
    let window = Submenu::with_items(
        app,
        labels.window.as_deref().unwrap_or("Window"),
        true,
        &[
            &PredefinedMenuItem::minimize(app, labels.minimize.as_deref())?,
            &PredefinedMenuItem::fullscreen(app, labels.fullscreen.as_deref())?,
            &PredefinedMenuItem::close_window(app, labels.close.as_deref())?,
        ],
    )?;
    Menu::with_items(app, &[&application, &input, &window])
}

#[tauri::command]
pub fn sync_native_menu(app: tauri::AppHandle, labels: MenuLabels) -> Result<(), String> {
    // Locale choice belongs to the shared frontend registry; this boundary accepts bounded plain text.
    let values = [
        labels.about.as_deref(),
        labels.quit.as_deref(),
        labels.input.as_deref(),
        labels.window.as_deref(),
        labels.hide.as_deref(),
        labels.hide_others.as_deref(),
        labels.undo.as_deref(),
        labels.redo.as_deref(),
        labels.cut.as_deref(),
        labels.copy.as_deref(),
        labels.paste.as_deref(),
        labels.select_all.as_deref(),
        labels.minimize.as_deref(),
        labels.fullscreen.as_deref(),
        labels.close.as_deref(),
    ];
    if values.into_iter().flatten().any(|value| {
        value.trim().is_empty()
            || value.chars().count() > 120
            || value.chars().any(char::is_control)
    }) {
        return Err("Invalid native menu label".into());
    }
    #[cfg(target_os = "macos")]
    app.set_menu(build(&app, &labels).map_err(|error| error.to_string())?)
        .map_err(|error| error.to_string())?;
    #[cfg(not(target_os = "macos"))]
    let _ = app;
    Ok(())
}
