//! Предел числа областей в раскладке проекта из настроек приложения.

use std::sync::Mutex;

use tauri::State;

use crate::plugin::AppState;

/// Предел числа областей в раскладке проекта.
///
/// Значение нормализуется ядром: отсутствующее или некорректное заменяется
/// значением по умолчанию (3), а значение вне диапазона 2–10 прижимается к
/// ближайшей границе. Чтение идёт через runtime базовых плагинов; готовность
/// фоновой сборки ожидается вне общего замка состояния.
#[tauri::command]
pub async fn window_pane_limit(state: State<'_, Mutex<AppState>>) -> Result<u32, String> {
    crate::commands::with_app_host(state.inner(), |host| host.pane_limit()).await
}
