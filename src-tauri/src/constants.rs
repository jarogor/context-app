use std::path::{Path, PathBuf};

pub const PLUGINS_DIR_NAME: &str = "plugins";

pub const APP_DISPLAY_NAME: &str = "Контекст";

pub const BASE_PLUGINS_DIR_NAME: &str = "base-plugins";

pub const USER_PLUGINS_DIR_NAME: &str = "app-plugins";

pub const APP_STATE_DIR_NAME: &str = "app-state";

#[cfg(debug_assertions)]
pub fn resolve_app_data_root(_app_data_dir: Option<&Path>) -> PathBuf {
    crate::paths::dev_data_dir()
}

#[cfg(not(debug_assertions))]
pub fn resolve_app_data_root(app_data_dir: Option<&Path>) -> PathBuf {
    app_data_dir
        .map(Path::to_path_buf)
        .unwrap_or_else(|| PathBuf::from("."))
}

pub const WEBVIEW_DIR_NAME: &str = "webview";

#[cfg(debug_assertions)]
pub fn resolve_app_state_root(_app_data_dir: Option<&Path>) -> PathBuf {
    crate::paths::dev_data_dir().join(APP_STATE_DIR_NAME)
}

#[cfg(not(debug_assertions))]
pub fn resolve_app_state_root(app_data_dir: Option<&Path>) -> PathBuf {
    app_data_dir
        .map(|dir| dir.join(APP_STATE_DIR_NAME))
        .unwrap_or_else(|| PathBuf::from(APP_STATE_DIR_NAME))
}

#[cfg(debug_assertions)]
pub fn resolve_user_plugins_root(_app_data_dir: Option<&Path>) -> PathBuf {
    crate::paths::dev_data_dir().join(USER_PLUGINS_DIR_NAME)
}

#[cfg(not(debug_assertions))]
pub fn resolve_user_plugins_root(app_data_dir: Option<&Path>) -> PathBuf {
    app_data_dir
        .map(|dir| dir.join(USER_PLUGINS_DIR_NAME))
        .unwrap_or_else(|| PathBuf::from(USER_PLUGINS_DIR_NAME))
}

pub fn resolve_webview_root(app_state_root: &Path) -> PathBuf {
    app_state_root.join(WEBVIEW_DIR_NAME)
}

#[cfg(test)]
#[path = "constants_tests.rs"]
mod tests;
