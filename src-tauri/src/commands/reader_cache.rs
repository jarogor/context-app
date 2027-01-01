use std::sync::Mutex;

use serde_json::Value;
use tauri::State;

use crate::plugin::AppState;
use crate::reader_cache::{self, ThumbInput};

fn state_root(state: &Mutex<AppState>) -> Result<std::path::PathBuf, String> {
    let state = crate::commands::lock_state(state)?;
    Ok(state.app_state_root().to_path_buf())
}

#[tauri::command]
pub async fn reader_cache_load(
    state: State<'_, Mutex<AppState>>,
    path: String,
) -> Result<Value, String> {
    let root = state_root(state.inner())?;
    let (size, mtime_ms) = AppState::file_fingerprint(&path);
    let Some(meta) = reader_cache::read_meta(&root, &path) else {
        return Ok(Value::Null);
    };
    if !reader_cache::is_fresh(&meta, size, mtime_ms) {
        return Ok(Value::Null);
    }
    let entry = reader_cache::read_entry(&root, &path, &meta);
    if entry.is_empty() {
        return Ok(Value::Null);
    }
    serde_json::to_value(entry).map_err(|error| error.to_string())
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn reader_cache_save(
    state: State<'_, Mutex<AppState>>,
    path: String,
    properties: Option<Value>,
    annotations: Option<Value>,
    thumbs: Option<Vec<ThumbInput>>,
) -> Result<Value, String> {
    let root = state_root(state.inner())?;
    let (size, mtime_ms) = AppState::file_fingerprint(&path);
    reader_cache::save(
        &root,
        &path,
        size,
        mtime_ms,
        properties,
        annotations,
        &thumbs.unwrap_or_default(),
    )?;
    Ok(Value::Bool(true))
}

#[tauri::command]
pub async fn reader_cache_forget(
    state: State<'_, Mutex<AppState>>,
    path: String,
) -> Result<Value, String> {
    let root = state_root(state.inner())?;
    reader_cache::forget(&root, &path)?;
    Ok(Value::Bool(true))
}
