use std::sync::Mutex;

use tauri::State;

use crate::plugin::AppState;

#[tauri::command]
pub async fn interface_scale(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    crate::commands::with_app_host(state.inner(), |host| host.interface_scale()).await
}
