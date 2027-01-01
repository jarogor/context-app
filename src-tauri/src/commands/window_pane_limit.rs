use std::sync::Mutex;

use tauri::State;

use crate::plugin::AppState;

#[tauri::command]
pub async fn window_pane_limit(state: State<'_, Mutex<AppState>>) -> Result<u32, String> {
    crate::commands::with_app_host(state.inner(), |host| host.pane_limit()).await
}
