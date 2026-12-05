use serde_json::{json, Value};
use std::{
    fs,
    io::{Read, Write},
    path::Path,
    sync::Mutex,
};
use tauri::Manager;
pub(crate) fn max_bytes() -> u64 {
    crate::config()["preferences"]["maxBytes"]
        .as_u64()
        .expect("validated preference size limit")
}
static WRITE_LOCK: Mutex<()> = Mutex::new(());

fn load(path: &Path) -> Result<Value, String> {
    let file = match fs::File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(json!({})),
        Err(error) => return Err(error.to_string()),
    };
    let mut bytes = Vec::new();
    file.take(max_bytes() + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    if bytes.len() as u64 > max_bytes() {
        return Err("Preferences exceed the size limit".into());
    }
    let value: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    if !value.is_object() {
        return Err("Preferences must be an object".into());
    }
    Ok(value)
}

pub(crate) fn save(path: &Path, value: &Value) -> Result<(), String> {
    if !value.is_object() {
        return Err("Preferences must be an object".into());
    }
    let bytes = serde_json::to_vec(value).map_err(|e| e.to_string())?;
    if bytes.len() as u64 > max_bytes() {
        return Err("Preferences exceed the size limit".into());
    }
    let parent = path.parent().ok_or("Preferences directory is missing")?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let suffix = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let temporary = parent.join(format!(
        ".{}-{}-{suffix}.tmp",
        path.file_name()
            .ok_or("Missing file name")?
            .to_string_lossy(),
        std::process::id()
    ));
    let result = (|| {
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)
            .map_err(|e| e.to_string())?;
        file.write_all(&bytes)
            .and_then(|_| file.sync_all())
            .map_err(|e| e.to_string())?;
        drop(file);
        fs::rename(&temporary, path).map_err(|e| e.to_string())?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(temporary);
    }
    result
}

pub(crate) fn saved_value(app: &tauri::AppHandle) -> Value {
    let Ok(directory) = app.path().app_config_dir() else {
        return json!({});
    };
    load(&directory.join("preferences.json")).unwrap_or_else(|_| json!({}))
}

#[tauri::command]
pub fn load_preferences(app: tauri::AppHandle) -> Result<Value, String> {
    let _guard = WRITE_LOCK.lock().map_err(|e| e.to_string())?;
    load(
        &app.path()
            .app_config_dir()
            .map_err(|e| e.to_string())?
            .join("preferences.json"),
    )
}

#[tauri::command]
pub fn save_preferences(app: tauri::AppHandle, preferences: Value) -> Result<(), String> {
    let guard = WRITE_LOCK.lock().map_err(|e| e.to_string())?;
    save(
        &app.path()
            .app_config_dir()
            .map_err(|e| e.to_string())?
            .join("preferences.json"),
        &preferences,
    )?;
    drop(guard);
    // The menu bar fold behavior follows the same stored preferences, without
    // asking the window to stay alive or poll.
    crate::menubar::apply_preferences(&app, &preferences);
    crate::apply_global_shortcut(&app, &preferences);
    Ok(())
}

pub(crate) fn read_external(path: &Path) -> Result<Value, String> {
    if !path.is_file() {
        return Err("Settings file is missing".into());
    }
    load(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preferences_are_atomic_bounded_and_keep_future_fields() {
        let dir = std::env::temp_dir().join(format!("tuckbar-preferences-{}", std::process::id()));
        let path = dir.join("preferences.json");
        let _ = fs::remove_dir_all(&dir);
        assert_eq!(load(&path).unwrap(), json!({}));
        let value = json!({"theme":"dark", "future":{"retain":true}});
        save(&path, &value).unwrap();
        save(&path, &json!({"theme":"light"})).unwrap();
        save(&path, &value).unwrap();
        assert_eq!(load(&path).unwrap(), value);
        assert!(save(&path, &json!({"huge":"x".repeat(max_bytes() as usize)})).is_err());
        assert_eq!(load(&path).unwrap(), value);
        fs::write(&path, "broken").unwrap();
        assert!(load(&path).is_err());
        fs::remove_dir_all(dir).unwrap();
    }
}
