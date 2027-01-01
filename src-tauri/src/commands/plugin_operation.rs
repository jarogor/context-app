use std::sync::Mutex;

use serde_json::Value;
use tauri::State;

use crate::plugin::{AppState, PluginSession};

#[tauri::command]
pub async fn invoke_plugin_operation(
    state: State<'_, Mutex<AppState>>,
    plugin: Option<String>,
    root: Option<String>,
    writable: Option<bool>,
    storage_root: String,
    operation: String,
    payload: Value,
) -> Result<Value, String> {
    let session = {
        let state = crate::commands::lock_state(state.inner())?;
        state.session.clone()
    };

    let mut session = session
        .lock()
        .map_err(|_| "сессия плагинов недоступна".to_string())?;

    let reloaded = if let Some(plugin) = plugin {
        let root = root.ok_or_else(|| "не указан root plugin".to_string())?;
        session
            .configure(root, plugin, writable.unwrap_or(false), storage_root)
            .map_err(|error| error.to_string())?;
        true
    } else {
        false
    };

    let response = session
        .invoke(&operation, payload)
        .map_err(|error| error.to_string())?;
    drop(session);

    let mut state = crate::commands::lock_state(state.inner())?;
    if reloaded {
        state.after_session_reload();
    }

    serde_json::from_str(&response).map_err(|error| error.to_string())
}

pub(crate) fn with_session<T>(
    state: &Mutex<AppState>,
    action: impl FnOnce(&mut PluginSession) -> T,
) -> Result<T, String> {
    let session = {
        let state = crate::commands::lock_state(state)?;
        state.session.clone()
    };
    let mut session = session
        .lock()
        .map_err(|_| "сессия плагинов недоступна".to_string())?;
    Ok(action(&mut session))
}

#[cfg(test)]
#[path = "plugin_operation_tests.rs"]
mod tests;
