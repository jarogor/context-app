use std::sync::Mutex;

use tauri::State;

use crate::plugin::AppState;

#[tauri::command]
pub async fn interface_locale(state: State<'_, Mutex<AppState>>) -> Result<String, String> {
    crate::commands::with_app_host(state.inner(), |host| host.interface_locale()).await
}
