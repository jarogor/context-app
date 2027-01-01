use std::sync::{Arc, Mutex};

use serde_json::Value;
use tauri::State;

use crate::plugin::{AppState, PluginRuntime, SharedRuntime};

fn reader_handle(state: &Mutex<AppState>) -> Result<Arc<SharedRuntime<PluginRuntime>>, String> {
    let mut state = crate::commands::lock_state(state)?;
    Ok(state.reader_handle())
}

async fn with_reader<T, F>(state: &Mutex<AppState>, action: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(&mut PluginRuntime) -> T + Send + 'static,
{
    let handle = reader_handle(state)?;
    tauri::async_runtime::spawn_blocking(move || handle.with_ready(action))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn reader_formats(state: State<'_, Mutex<AppState>>) -> Result<Vec<String>, String> {
    with_reader(state.inner(), |runtime| runtime.supported_formats()).await
}

#[tauri::command]
pub async fn reader_plugin_for_format(
    state: State<'_, Mutex<AppState>>,
    format: String,
) -> Result<Value, String> {
    with_reader(state.inner(), move |runtime| {
        match runtime.format_plugin_for_format(&format) {
            Some(id) => serde_json::json!({
                "plugin_id": id,
                "flowing": runtime.format_plugin_flowing(&format),
            }),
            None => Value::Null,
        }
    })
    .await
}

#[tauri::command]
pub async fn reader_viewer(
    state: State<'_, Mutex<AppState>>,
    plugin_id: String,
) -> Result<String, String> {
    with_reader(state.inner(), move |runtime| {
        let path = runtime
            .viewer_path(&plugin_id)
            .ok_or_else(|| format!("плагин проекта не найден: {plugin_id}"))?;
        std::fs::read_to_string(&path)
            .map_err(|error| format!("не удалось прочитать модуль рисования: {error}"))
    })
    .await?
}

#[tauri::command]
pub async fn reader_viewer_files(
    state: State<'_, Mutex<AppState>>,
    plugin_id: String,
) -> Result<Value, String> {
    with_reader(state.inner(), move |runtime| {
        AppState::viewer_files_of(runtime, &plugin_id)
    })
    .await?
}

#[tauri::command]
pub async fn reader_viewer_file(
    state: State<'_, Mutex<AppState>>,
    plugin_id: String,
    path: String,
) -> Result<Value, String> {
    with_reader(state.inner(), move |runtime| {
        AppState::viewer_file_of(runtime, &plugin_id, &path)
    })
    .await?
}

#[tauri::command]
pub async fn reader_content(
    state: State<'_, Mutex<AppState>>,
    path: String,
) -> Result<Value, String> {
    with_reader(state.inner(), move |runtime| {
        AppState::reader_content_of(runtime, &path)
    })
    .await?
}

#[tauri::command]
pub async fn reader_cover(
    state: State<'_, Mutex<AppState>>,
    path: String,
) -> Result<Value, String> {
    let (size, mtime_ms) = AppState::file_fingerprint(&path);
    if let Some(cached) = {
        let mut state = crate::commands::lock_state(state.inner())?;
        state.cover_cache_lookup(&path, size, mtime_ms)
    } {
        return Ok(cover_value(cached.as_ref()));
    }
    let cover_path = path.clone();
    let value = with_reader(state.inner(), move |runtime| {
        AppState::reader_cover_of(runtime, &cover_path)
    })
    .await??;
    let cover = AppState::cover_data_from_value(&value);
    {
        let mut state = crate::commands::lock_state(state.inner())?;
        state.cover_cache_store(&path, size, mtime_ms, cover);
        state.cover_cache_flush();
    }
    Ok(value)
}

#[tauri::command]
pub async fn project_covers(
    state: State<'_, Mutex<AppState>>,
    paths: Vec<String>,
) -> Result<Value, String> {
    let mut result = serde_json::Map::new();
    let mut missing: Vec<String> = Vec::new();
    {
        let mut guard = crate::commands::lock_state(state.inner())?;
        for path in &paths {
            let (size, mtime_ms) = AppState::file_fingerprint(path);
            match guard.cover_cache_lookup(path, size, mtime_ms) {
                Some(cover) => {
                    result.insert(path.clone(), cover_value(cover.as_ref()));
                }
                None => missing.push(path.clone()),
            }
        }
    }
    if missing.is_empty() {
        return Ok(Value::Object(result));
    }
    let extracted = with_reader(state.inner(), move |runtime| {
        let mut values: Vec<(String, Option<Value>)> = Vec::new();
        for path in &missing {
            let value = AppState::reader_cover_of(runtime, path).ok();
            values.push((path.clone(), value));
        }
        values
    })
    .await?;
    {
        let mut guard = crate::commands::lock_state(state.inner())?;
        for (path, value) in extracted {
            let Some(value) = value else {
                result.insert(path, serde_json::json!({ "data": null }));
                continue;
            };
            let (size, mtime_ms) = AppState::file_fingerprint(&path);
            let cover = AppState::cover_data_from_value(&value);
            guard.cover_cache_store(&path, size, mtime_ms, cover);
            result.insert(path, value);
        }
        guard.cover_cache_flush();
    }
    Ok(Value::Object(result))
}

fn cover_value(cover: Option<&crate::plugin::cover_cache::CoverData>) -> Value {
    match cover {
        Some(cover) => serde_json::json!({ "data": cover.data, "format": cover.format }),
        None => serde_json::json!({ "data": null }),
    }
}

#[tauri::command]
pub async fn reader_open_external(
    state: State<'_, Mutex<AppState>>,
    path: String,
) -> Result<Value, String> {
    let open_path = path.clone();
    with_reader(state.inner(), move |runtime| {
        AppState::reader_open_external_of(runtime, &open_path)
    })
    .await??;
    Ok(serde_json::json!({ "opened": true }))
}

#[tauri::command]
pub async fn reader_book_chunk(
    _state: State<'_, Mutex<AppState>>,
    path: String,
    offset: usize,
    length: usize,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut file =
            std::fs::File::open(&path).map_err(|_| "файл книги не читается".to_string())?;
        let total = file
            .metadata()
            .map_err(|_| "файл книги не читается".to_string())?
            .len() as usize;
        let start = offset.min(total);
        let end = offset.saturating_add(length).min(total);
        let chunk = if end > start {
            use std::io::{Read, Seek, SeekFrom};
            file.seek(SeekFrom::Start(start as u64))
                .map_err(|_| "файл книги не читается".to_string())?;
            let mut buffer = vec![0u8; end - start];
            file.read_exact(&mut buffer)
                .map_err(|_| "файл книги не читается".to_string())?;
            buffer
        } else {
            Vec::new()
        };
        Ok(crate::plugin::app_state::book_chunk_bounds(
            &chunk, start, end, total,
        ))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn reader_forget_book(
    state: State<'_, Mutex<AppState>>,
    path: String,
) -> Result<Value, String> {
    let root = {
        let state = crate::commands::lock_state(state.inner())?;
        state.app_state_root().to_path_buf()
    };
    crate::reader_cache::forget(&root, &path)?;
    Ok(serde_json::json!({ "forgotten": true }))
}
