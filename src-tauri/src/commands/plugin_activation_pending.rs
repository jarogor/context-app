use std::sync::Mutex;

use serde_json::Value;
use tauri::State;

use crate::plugin::AppState;

#[tauri::command]
pub async fn plugin_activation_pending(state: State<'_, Mutex<AppState>>) -> Result<Value, String> {
    let pending = crate::commands::plugin_operation::with_session(state.inner(), |session| {
        session.activation_pending()
    })?;
    Ok(serde_json::json!({ "pending": pending }))
}
