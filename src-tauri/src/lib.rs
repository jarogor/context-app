#[cfg(test)]
pub mod test_util;

pub mod atomic_file;
pub mod book_properties;
pub mod commands;
pub mod constants;
pub mod documents;
pub mod library_history;
pub mod library_identity;
pub mod paths;
pub mod plugin;
pub mod project_state;
pub mod reader_cache;
pub mod startup;
pub mod update;

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::Manager;

use crate::constants::{
    resolve_app_data_root, resolve_app_state_root, resolve_user_plugins_root, resolve_webview_root,
    APP_DISPLAY_NAME, BASE_PLUGINS_DIR_NAME, PLUGINS_DIR_NAME,
};

use crate::plugin::{AppHostConfig, AppInfo, AppState, PluginSession, ReaderConfig};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    crate::startup::mark_start();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            plugin::relay::set_app_handle(app.handle().clone());
            crate::startup::mark("setup:начало");

            let resource_dir = app.path().resource_dir()?;
            let app_data_dir = app.path().app_data_dir().ok();
            let user_plugins_dir = resolve_user_plugins_root(app_data_dir.as_deref());
            let app_state_root = resolve_app_state_root(app_data_dir.as_deref());
            crate::plugin::diagnostics::init(&app_state_root);
            let app_data_root = resolve_app_data_root(app_data_dir.as_deref());

            let bundled_plugins_dir = resource_dir.join(PLUGINS_DIR_NAME);
            let bundled_base = resource_dir.join(BASE_PLUGINS_DIR_NAME);
            let wasm_cache = crate::plugin::wasm_cache::prepare(&app_state_root);

            let webview_root = resolve_webview_root(&app_state_root);
            std::fs::create_dir_all(&webview_root).ok();
            crate::plugin::webview_cache::prune(&webview_root);

            let app_host_config = AppHostConfig {
                directories: application_scope_directories(
                    &bundled_base,
                    &bundled_plugins_dir,
                    &user_plugins_dir,
                ),
                storage_root: base_storage_root(&app_state_root),
                user_plugins_dir: user_plugins_dir.clone(),
                activation_root: app_state_root.clone(),
                catalog_dirs: session_plugin_directories(&bundled_plugins_dir, &user_plugins_dir),
                cache: wasm_cache.clone(),
            };

            let root = PathBuf::from(".");
            let mut host = PluginSession::idle(root, bundled_plugins_dir.clone());
            host.set_user_plugins_dir(user_plugins_dir.clone());
            host.set_wasm_cache(wasm_cache.clone());
            let disabled = crate::plugin::activation::load(&app_state_root).unwrap_or_default();
            host.set_disabled_plugins(disabled.clone());
            host.mark_activation_applied();

            let reader_config = ReaderConfig {
                directories: session_plugin_directories(&bundled_plugins_dir, &user_plugins_dir),
                disabled,
                storage_root: app_state_root.clone(),
                cache: wasm_cache.clone(),
            };

            let app_info = AppInfo::build(
                APP_DISPLAY_NAME,
                app.package_info().version.to_string(),
                &app_data_root,
            );

            app.manage(Mutex::new(AppState::new(
                host,
                app_state_root,
                app_info,
                reader_config.clone(),
                app_host_config,
            )));

            let state = app.state::<Mutex<AppState>>();
            {
                let mut state = crate::commands::lock_state(state.inner())?;
                let reader = crate::plugin::warmup::spawn_reader_warmup(reader_config);
                state.set_reader_runtime(reader);
                let _ = state.spawn_app_host();
            }
            crate::startup::mark("setup:готово (фоновые сборки запущены)");

            let window = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title(APP_DISPLAY_NAME)
            .inner_size(1100.0, 750.0)
            .visible(false)
            .data_directory(webview_root)
            .build()?;
            crate::commands::show_window::schedule_fallback_show(window);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::invoke_plugin_operation,
            commands::invoke_base_plugin_operation,
            commands::app_log,
            commands::app_info,
            commands::app_name_set,
            commands::diagnostics_open_folder,
            commands::open_folder,
            commands::support_report,
            commands::support_report_save,
            commands::save_text_file,
            commands::select_source_library,
            commands::active_library,
            commands::book_properties_get,
            commands::book_properties_set,
            commands::library_history_list,
            commands::library_history_appearance,
            commands::library_history_forget,
            commands::get_projects,
            commands::save_projects,
            commands::plugin_activation_pending,
            commands::interface_mode,
            commands::interface_scale,
            commands::theme_preference,
            commands::interface_locale,
            commands::app_title_set,
            commands::reader_theme,
            commands::reader_font,
            commands::reader_open_link,
            commands::window_open_last_project,
            commands::window_open_tabs_limit,
            commands::window_pane_limit,
            commands::show_window,
            commands::window_background_set,
            commands::reader_formats,
            commands::reader_plugin_for_format,
            commands::reader_viewer,
            commands::reader_viewer_files,
            commands::reader_viewer_file,
            commands::reader_content,
            commands::reader_cover,
            commands::project_covers,
            commands::reader_open_external,
            commands::reader_book_chunk,
            commands::reader_cache_load,
            commands::reader_cache_save,
            commands::reader_cache_forget,
            commands::reader_forget_book,
            commands::update_status,
            commands::update_source_set,
            commands::update_source_clear,
            commands::plugin_source_clear,
            commands::update_check_on_startup_set,
            commands::update_check,
            commands::update_apply,
            commands::update_skip,
            commands::update_restart,
            commands::update_quit,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn base_plugin_directories(bundled: &Path) -> Vec<PathBuf> {
    let mut directories = Vec::new();
    let development = crate::paths::resources_dir().join(BASE_PLUGINS_DIR_NAME);
    if development != bundled && development.is_dir() {
        directories.push(development);
    }
    directories.push(bundled.to_path_buf());
    directories
}

fn application_scope_directories(
    bundled_base: &Path,
    bundled_plugins: &Path,
    user_plugins: &Path,
) -> Vec<PathBuf> {
    let mut directories = base_plugin_directories(bundled_base);
    directories.extend(session_plugin_directories(bundled_plugins, user_plugins));
    directories
}

fn base_storage_root(app_state_root: &Path) -> PathBuf {
    app_state_root.join(BASE_PLUGINS_DIR_NAME)
}

fn session_plugin_directories(bundled: &Path, user: &Path) -> Vec<PathBuf> {
    let mut directories = vec![user.to_path_buf()];
    let development = crate::paths::resources_dir().join(PLUGINS_DIR_NAME);
    if development != *bundled && development.is_dir() {
        directories.push(development);
    }
    directories.push(bundled.to_path_buf());
    directories
}

#[cfg(test)]
#[path = "lib_tests.rs"]
mod tests;
