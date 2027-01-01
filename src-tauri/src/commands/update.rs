use std::path::PathBuf;
use std::sync::Mutex;

use crate::plugin::AppState;
use crate::update::{self, UpdateConfig, UpdateSource};

#[derive(serde::Serialize)]
pub struct UpdateStatus {
    pub current_version: String,
    pub config: UpdateConfig,
    pub last_check: Option<update::UpdateCheck>,
}

fn context(state: &Mutex<AppState>) -> Result<(PathBuf, String), String> {
    let state = crate::commands::lock_state(state)?;
    Ok((
        state.app_state_root().to_path_buf(),
        state.app_info().version,
    ))
}

#[tauri::command]
pub async fn update_status(
    state: tauri::State<'_, Mutex<AppState>>,
) -> Result<UpdateStatus, String> {
    let (root, current_version) = context(state.inner())?;
    let persisted = update::load_state(&root)?;
    Ok(UpdateStatus {
        current_version,
        config: persisted.config,
        last_check: persisted.last_check,
    })
}

#[tauri::command]
pub async fn update_source_set(
    state: tauri::State<'_, Mutex<AppState>>,
    source: UpdateSource,
) -> Result<UpdateConfig, String> {
    let (root, _) = context(state.inner())?;
    update::set_source(&root, source)
}

#[tauri::command]
pub async fn update_source_clear(
    state: tauri::State<'_, Mutex<AppState>>,
) -> Result<UpdateConfig, String> {
    let (root, _) = context(state.inner())?;
    update::clear_source(&root)
}

#[tauri::command]
pub async fn update_check_on_startup_set(
    state: tauri::State<'_, Mutex<AppState>>,
    enabled: bool,
) -> Result<UpdateConfig, String> {
    let (root, _) = context(state.inner())?;
    update::set_check_on_startup(&root, enabled)
}

#[tauri::command]
pub async fn update_check(
    state: tauri::State<'_, Mutex<AppState>>,
) -> Result<update::UpdateCheck, String> {
    let (root, current_version) = context(state.inner())?;
    let config = update::config(&root)?;
    let sources: Vec<UpdateSource> = config.source.clone().into_iter().collect();
    update::check_sources_and_record(
        &root,
        &current_version,
        &sources,
        config.skipped_version.as_deref(),
    )
}

#[tauri::command]
pub async fn update_apply(
    state: tauri::State<'_, Mutex<AppState>>,
) -> Result<update::ApplyOutcome, String> {
    let (root, current_version) = context(state.inner())?;
    let config = update::config(&root)?;
    let sources: Vec<UpdateSource> = config.source.clone().into_iter().collect();
    update::apply_sources(
        &root,
        &current_version,
        &sources,
        config.skipped_version.as_deref(),
    )
}

#[tauri::command]
pub async fn plugin_source_clear(state: tauri::State<'_, Mutex<AppState>>) -> Result<(), String> {
    let default = crate::update::default_plugin_source();
    crate::commands::with_app_host(state.inner(), |host| {
        host.reset_plugin_source(default)
            .map_err(|error| error.to_string())
    })
    .await?
}

#[tauri::command]
pub async fn update_skip(
    state: tauri::State<'_, Mutex<AppState>>,
    version: String,
) -> Result<UpdateConfig, String> {
    let (root, _) = context(state.inner())?;
    update::skip_version(&root, &version)
}

#[tauri::command]
pub async fn update_restart() -> Result<(), String> {
    update::relaunch()?;
    std::process::exit(0);
}

#[tauri::command]
pub async fn update_quit() -> Result<(), String> {
    std::process::exit(0);
}
