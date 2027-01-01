use std::path::Path;
use std::sync::Mutex;

use serde_json::Value;
use tauri::State;

use crate::library_history;
use crate::plugin::AppState;

#[tauri::command]
pub async fn select_source_library(
    state: State<'_, Mutex<AppState>>,
    path: String,
    storage_root: String,
) -> Result<Value, String> {
    let (session, history_root) = {
        let state = crate::commands::lock_state(state.inner())?;
        (state.session.clone(), state.app_state_root.clone())
    };
    let mut session = session
        .lock()
        .map_err(|_| "сессия плагинов недоступна".to_string())?;

    if let Some((active_path, provider, provider_name)) = session.active_library() {
        if active_path == path {
            drop(session);
            return reuse_active_library(&history_root, &path, &provider, &provider_name);
        }
    }

    let provider = session
        .select_source(path.clone(), false, storage_root)
        .map_err(|error| error.to_string())?;
    let provider_name = session.plugin_name(&provider).unwrap_or_default();

    session
        .invoke(
            "open",
            serde_json::json!({ "mode": "external", "path": path }),
        )
        .map_err(|error| error.to_string())?;
    drop(session);

    library_history::remember(&history_root, &path, &provider)
        .map_err(|error| error.to_string())?;

    let mut state = crate::commands::lock_state(state.inner())?;
    state.after_session_reload();

    crate::plugin::relay::emit(
        "source-catalog-changed",
        serde_json::json!({
            "path": path,
            "provider": provider.clone(),
            "provider_name": provider_name.clone(),
        }),
    );

    Ok(serde_json::json!({ "provider": provider, "provider_name": provider_name }))
}

fn reuse_active_library(
    history_root: &Path,
    path: &str,
    provider: &str,
    provider_name: &str,
) -> Result<Value, String> {
    library_history::remember(history_root, path, provider).map_err(|error| error.to_string())?;
    Ok(serde_json::json!({
        "provider": provider,
        "provider_name": provider_name,
        "reused": true,
    }))
}

#[cfg(test)]
#[path = "select_source_library_tests.rs"]
mod tests;
