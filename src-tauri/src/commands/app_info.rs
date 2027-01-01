use std::sync::Mutex;

use tauri::State;

use crate::plugin::{AppInfo, AppState};

#[tauri::command]
pub async fn app_info(state: State<'_, Mutex<AppState>>) -> Result<AppInfo, String> {
    let state = crate::commands::lock_state(state.inner())?;
    Ok(state.app_info())
}

#[tauri::command]
pub fn diagnostics_open_folder(state: State<'_, Mutex<AppState>>) -> Result<(), String> {
    let root = crate::commands::lock_state(state.inner())?
        .app_state_root()
        .to_path_buf();
    open::that(root).map_err(|_| "не удалось открыть папку".to_string())
}

#[tauri::command]
pub async fn app_name_set(state: State<'_, Mutex<AppState>>, name: String) -> Result<(), String> {
    let mut state = crate::commands::lock_state(state.inner())?;
    state.set_app_name(name);
    Ok(())
}
