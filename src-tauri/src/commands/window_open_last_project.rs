//! Открывать ли последний проект при запуске — из настроек приложения.

use std::sync::Mutex;

use tauri::State;

use crate::plugin::AppState;

/// Открывать ли последний проект при запуске.
///
/// По умолчанию выключено: пользователь выбирает проект сам. Значение
/// нормализуется ядром: отсутствующее или некорректное трактуется как `false`.
#[tauri::command]
pub async fn window_open_last_project(state: State<'_, Mutex<AppState>>) -> Result<bool, String> {
    crate::commands::with_app_host(state.inner(), |host| host.open_last_project()).await
}
