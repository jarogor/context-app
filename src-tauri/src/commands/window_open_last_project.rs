use std::sync::Mutex;

use tauri::State;

use crate::plugin::AppState;

#[tauri::command]
pub async fn window_open_last_project(state: State<'_, Mutex<AppState>>) -> Result<bool, String> {
    crate::commands::with_app_host(state.inner(), |host| host.open_last_project()).await
}
