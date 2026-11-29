//! Реестр проектов для интерфейса.

use std::sync::Mutex;

use tauri::State;

use crate::plugin::AppState;
use crate::project_state::{self, ProjectsFile};

/// Реестр проектов из служебного каталога приложения.
///
/// Команда асинхронная: чтение и разбор файла идут в фоновом потоке, а общий
/// `Mutex<AppState>` берётся только на мгновенное чтение корня состояния.
/// Иначе разбор большого реестра занимал главный поток и задерживал первый кадр.
#[tauri::command]
pub async fn get_projects(state: State<'_, Mutex<AppState>>) -> Result<ProjectsFile, String> {
    crate::startup::mark("команда: get_projects");
    let root = {
        let state = crate::commands::lock_state(state.inner())?;
        state.app_state_root().to_path_buf()
    };
    tauri::async_runtime::spawn_blocking(move || {
        project_state::load(&root).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}
