use std::sync::Mutex;

use serde_json::Value;
use tauri::State;

use crate::library_history;
use crate::plugin::AppState;

#[tauri::command]
pub async fn library_history_list(state: State<'_, Mutex<AppState>>) -> Result<Value, String> {
    let providers = crate::commands::plugin_operation::with_session(state.inner(), |session| {
        session.available_source_plugins()
    })?;
    let (root, disabled) = {
        let state = crate::commands::lock_state(state.inner())?;
        (
            state.app_state_root().to_path_buf(),
            state.disabled_plugins(),
        )
    };
    let entries =
        library_history::list(&root, &providers, &disabled).map_err(|error| error.to_string())?;
    Ok(serde_json::json!({ "entries": entries }))
}
