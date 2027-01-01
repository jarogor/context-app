use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use super::shared_runtime::SharedRuntime;
use crate::plugin::discovery::PluginEntry;
use crate::plugin::{AppInfo, AppPluginHost, PluginRuntime, PluginScope, PluginSession};

use super::cover_cache::{CoverCache, CoverData};

#[derive(Clone)]
pub struct ReaderConfig {
    pub directories: Vec<PathBuf>,
    pub disabled: Vec<String>,
    pub storage_root: PathBuf,
    pub cache: Option<PathBuf>,
}

#[derive(Clone)]
pub struct AppHostConfig {
    pub directories: Vec<PathBuf>,
    pub storage_root: PathBuf,
    pub user_plugins_dir: PathBuf,
    pub activation_root: PathBuf,
    pub catalog_dirs: Vec<PathBuf>,
    pub cache: Option<PathBuf>,
}

impl AppHostConfig {
    pub fn build_host(&self) -> Result<AppPluginHost, String> {
        let mut host = AppPluginHost::load_with_cache(
            &self.directories,
            self.storage_root.clone(),
            self.cache.as_deref(),
        )
        .map_err(|error| error.to_string())?;
        host.set_plugin_store_root(self.user_plugins_dir.clone());
        host.set_activation_root(self.activation_root.clone());
        host.set_catalog_dirs(self.catalog_dirs.clone());
        let _ = host.ensure_plugin_source(crate::update::default_plugin_source());
        let _ = host.refresh_settings_registry(&[]);
        if let Some(config) = self.cache.as_deref() {
            if let Some(root) = config.parent() {
                crate::plugin::wasm_cache::prune(
                    &root.join(crate::plugin::wasm_cache::WASM_CACHE_DIR_NAME),
                );
            }
        }
        crate::startup::mark("фон: базовые плагины собраны");
        Ok(host)
    }
}

fn build_support_report(
    app_info: &AppInfo,
    installed: &[PluginEntry],
    loaded: &[PluginEntry],
    update_source: Option<&crate::update::UpdateSource>,
    diagnostics: Option<String>,
) -> String {
    let mut content = String::new();
    content.push_str("Отчёт «Контекст»\n");
    content.push_str("=================\n\n");

    content.push_str(&format!("Приложение: {}\n", app_info.name));
    content.push_str(&format!("Версия: {}\n", app_info.version));
    content.push_str(&format!(
        "Платформа: {}-{}\n",
        std::env::consts::OS,
        std::env::consts::ARCH
    ));
    content.push_str(&format!(
        "Дата отчёта: {}\n\n",
        crate::plugin::diagnostics::timestamp_for_report()
    ));

    content.push_str("Расположения данных\n");
    content.push_str("------------------\n");
    for path in &app_info.paths {
        content.push_str(&format!("{}\n", path.path));
    }
    content.push('\n');

    let loaded_names: std::collections::HashSet<&str> =
        loaded.iter().map(|plugin| plugin.name.as_str()).collect();
    let disabled_count = installed.iter().filter(|plugin| !plugin.enabled).count();
    let plugins_total = installed.len().max(loaded.len());
    content.push_str(&format!(
        "Плагины: установлено {}, загружено {}, отключено {}\n",
        plugins_total,
        loaded.len(),
        disabled_count
    ));
    content.push_str("-------------------\n");
    if installed.is_empty() && loaded.is_empty() {
        content.push_str("(ни один плагин не найден)\n");
    } else {
        for plugin in installed {
            let description = plugin.description.trim();
            let suffix = if description.is_empty() {
                String::new()
            } else {
                format!(" — {description}")
            };
            let state = if !plugin.enabled {
                "отключён"
            } else if loaded_names.contains(plugin.name.as_str()) {
                "загружен"
            } else {
                "не загружен (нет открытой библиотеки или книги)"
            };
            content.push_str(&format!(
                "{} [{}] {}{} — {state}\n",
                plugin.name, plugin.kind, plugin.version, suffix
            ));
        }
        for plugin in loaded {
            if installed.iter().any(|item| item.name == plugin.name) {
                continue;
            }
            content.push_str(&format!(
                "{} [{}] {} — загружен\n",
                plugin.name, plugin.kind, plugin.version
            ));
        }
    }
    content.push('\n');

    content.push_str("Источник обновлений\n");
    content.push_str("-------------------\n");
    match update_source {
        Some(source) => content.push_str(&format!("{}: {}\n", source.kind, source.location)),
        None => content.push_str("(не задан)\n"),
    }
    content.push('\n');

    content.push_str("Журнал диагностики\n");
    content.push_str("------------------\n");
    content.push_str(&diagnostics.unwrap_or_else(|| "(журнал пуст или недоступен)\n".to_string()));
    content.push('\n');
    content
}

fn sandbox_for(path: &str) -> Result<(PathBuf, String), String> {
    let canonical = Path::new(path)
        .canonicalize()
        .map_err(|_| "файл книги недоступен".to_string())?;
    let root = canonical
        .parent()
        .ok_or_else(|| "у файла книги нет директории".to_string())?
        .to_path_buf();
    let name = canonical
        .file_name()
        .and_then(|value| value.to_str())
        .ok_or_else(|| "некорректное имя файла книги".to_string())?
        .to_string();
    Ok((root, name))
}

pub struct AppState {
    pub session: Arc<Mutex<PluginSession>>,
    pub app_state_root: PathBuf,
    app_info: AppInfo,
    reader_config: ReaderConfig,
    reader: Option<Arc<SharedRuntime<PluginRuntime>>>,
    app_host_config: AppHostConfig,
    app_host: Option<Arc<SharedRuntime<AppPluginHost>>>,
    cover_cache: Option<CoverCache>,
}

impl AppState {
    pub fn new(
        session: PluginSession,
        app_state_root: PathBuf,
        app_info: AppInfo,
        reader_config: ReaderConfig,
        app_host_config: AppHostConfig,
    ) -> Self {
        Self {
            session: Arc::new(Mutex::new(session)),
            app_state_root,
            app_info,
            reader_config,
            reader: None,
            app_host_config,
            app_host: None,
            cover_cache: None,
        }
    }

    pub fn spawn_app_host(&mut self) -> Arc<SharedRuntime<AppPluginHost>> {
        if let Some(existing) = &self.app_host {
            return Arc::clone(existing);
        }
        let config = self.app_host_config.clone();
        let shared = SharedRuntime::spawn(move || config.build_host());
        self.app_host = Some(Arc::clone(&shared));
        shared
    }

    pub fn app_host_handle(&mut self) -> Arc<SharedRuntime<AppPluginHost>> {
        self.spawn_app_host()
    }

    pub fn with_app_host<R>(
        &mut self,
        action: impl FnOnce(&mut AppPluginHost) -> R,
    ) -> Result<R, String> {
        self.spawn_app_host();
        let shared = self
            .app_host
            .as_ref()
            .expect("фоновая сборка app-level runtime запущена");
        shared.with_ready(action)
    }

    pub fn reader_handle(&mut self) -> Arc<SharedRuntime<PluginRuntime>> {
        if let Some(existing) = &self.reader {
            return Arc::clone(existing);
        }
        let config = self.reader_config.clone();
        let shared = SharedRuntime::spawn(move || {
            let scopes = [PluginScope::Session, PluginScope::Book];
            let mut runtime = PluginRuntime::load_filtered(
                &config.directories,
                config.storage_root.clone(),
                Some(&scopes),
                &config.disabled,
                config.cache.as_deref(),
            )
            .map_err(|error| error.to_string())?;
            runtime.set_storage_root(config.storage_root.clone());
            Ok(runtime)
        });
        self.reader = Some(Arc::clone(&shared));
        shared
    }

    pub fn app_info(&self) -> AppInfo {
        self.app_info.clone()
    }

    pub fn set_app_name(&mut self, name: impl Into<String>) {
        self.app_info.set_name(name);
    }

    pub fn app_state_root(&self) -> &Path {
        &self.app_state_root
    }

    pub fn support_report(&mut self) -> crate::commands::support_report::SupportReport {
        let mut loaded = self
            .with_app_host(|host| host.plugin_details())
            .unwrap_or_default();
        if let Ok(session) = self.session.lock() {
            loaded.extend(session.plugin_details());
        }
        if let Some(reader) = &self.reader {
            let details = reader
                .with_ready(|runtime| runtime.plugin_details())
                .unwrap_or_default();
            loaded.extend(details);
        }
        loaded.sort_by(|left, right| left.name.cmp(&right.name));
        loaded.dedup_by(|left, right| left.name == right.name);

        let disabled_ids = self.disabled_plugins();
        let installed = crate::plugin::discovery::list_installed(
            &self.app_host_config.directories,
            &disabled_ids,
        );

        let update_source = crate::update::load_state(&self.app_state_root)
            .ok()
            .and_then(|state| state.config.source);

        let content = build_support_report(
            &self.app_info,
            &installed,
            &loaded,
            update_source.as_ref(),
            crate::plugin::diagnostics::read(),
        );
        crate::commands::support_report::SupportReport {
            file_name: crate::commands::support_report::report_file_name(),
            content,
        }
    }

    pub fn disabled_plugins(&self) -> Vec<String> {
        crate::plugin::activation::load(&self.app_state_root).unwrap_or_default()
    }

    pub fn after_session_reload(&mut self) {
        let sources = match self.session.lock() {
            Ok(session) => session.settings_sources(),
            Err(_) => Vec::new(),
        };
        let _ = self.with_app_host(|host| host.refresh_settings_registry(&sources));
        crate::plugin::relay::emit(
            "plugin-store:changed",
            serde_json::json!({ "reason": "session" }),
        );
    }

    pub fn set_reader_runtime(&mut self, shared: Arc<SharedRuntime<PluginRuntime>>) {
        self.reader = Some(shared);
    }

    fn apply_sandbox(runtime: &mut PluginRuntime, path: &str) -> Result<String, String> {
        let (root, name) = sandbox_for(path)?;
        runtime.set_sandbox_root(root);
        Ok(name)
    }

    pub(crate) fn viewer_dir_of(
        runtime: &PluginRuntime,
        plugin_id: &str,
    ) -> Result<PathBuf, String> {
        runtime
            .viewer_dir(plugin_id)
            .ok_or_else(|| format!("модуль рисования плагина не найден: {plugin_id}"))
    }

    pub(crate) fn viewer_files_of(
        runtime: &PluginRuntime,
        plugin_id: &str,
    ) -> Result<serde_json::Value, String> {
        let dir = Self::viewer_dir_of(runtime, plugin_id)?;
        let files = crate::plugin::viewer::list_files(&dir).map_err(|error| error.to_string())?;
        serde_json::to_value(files).map_err(|error| error.to_string())
    }

    pub(crate) fn viewer_file_of(
        runtime: &PluginRuntime,
        plugin_id: &str,
        path: &str,
    ) -> Result<serde_json::Value, String> {
        let dir = Self::viewer_dir_of(runtime, plugin_id)?;
        let bytes =
            crate::plugin::viewer::read_file(&dir, path).map_err(|error| error.to_string())?;
        let encoded = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, &bytes);
        Ok(serde_json::json!({
            "path": path,
            "data": encoded,
        }))
    }

    pub(crate) fn reader_content_of(
        runtime: &mut PluginRuntime,
        path: &str,
    ) -> Result<serde_json::Value, String> {
        let name = Self::apply_sandbox(runtime, path)?;
        let format = std::path::Path::new(path)
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();
        let id = runtime
            .format_plugin_for_format(&format)
            .ok_or_else(|| format!("нет плагина формата для книги: {format}"))?;
        let output = runtime
            .invoke_operation(&id, "content", serde_json::json!({ "path": name }))
            .map_err(|error| error.to_string())?;
        serde_json::from_str(&output).map_err(|error| error.to_string())
    }

    pub(crate) fn reader_open_external_of(
        runtime: &mut PluginRuntime,
        path: &str,
    ) -> Result<(), String> {
        let name = Self::apply_sandbox(runtime, path)?;
        let ids = runtime.source_plugin_ids();
        let mut last = "нет source-плагина для открытия книги".to_string();
        for id in ids {
            match runtime.invoke_operation(
                &id,
                "open_external",
                serde_json::json!({ "path": name }),
            ) {
                Ok(_) => return Ok(()),
                Err(error) => last = error.to_string(),
            }
        }
        Err(last)
    }

    pub(crate) fn reader_cover_of(
        runtime: &mut PluginRuntime,
        path: &str,
    ) -> Result<serde_json::Value, String> {
        let name = Self::apply_sandbox(runtime, path)?;
        let book_format = std::path::Path::new(path)
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();
        let mut ids = runtime.source_plugin_ids();
        ids.sort_by_key(|id| {
            let name = runtime.plugin_name(id).unwrap_or_default();
            if name.contains("calibre") {
                0
            } else {
                1
            }
        });
        for id in ids {
            let Ok(output) =
                runtime.invoke_operation(&id, "cover", serde_json::json!({ "path": name }))
            else {
                continue;
            };
            let Ok(value) = serde_json::from_str::<serde_json::Value>(&output) else {
                continue;
            };
            if value.get("data").map(|data| data.is_null()).unwrap_or(true) {
                continue;
            }
            let format = value
                .get("format")
                .and_then(|format| format.as_str())
                .unwrap_or_default()
                .to_ascii_lowercase();
            if format == book_format {
                continue;
            }
            return Ok(value);
        }
        Ok(serde_json::json!({ "data": null }))
    }

    pub(crate) fn file_fingerprint(path: &str) -> (Option<u64>, Option<i64>) {
        let Ok(metadata) = std::fs::metadata(path) else {
            return (None, None);
        };
        let size = Some(metadata.len());
        let mtime_ms = metadata
            .modified()
            .ok()
            .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|duration| duration.as_millis() as i64);
        (size, mtime_ms)
    }

    pub(crate) fn cover_cache_lookup(
        &mut self,
        path: &str,
        size: Option<u64>,
        mtime_ms: Option<i64>,
    ) -> Option<Option<CoverData>> {
        let root = self.app_state_root.clone();
        let cache = self
            .cover_cache
            .get_or_insert_with(|| CoverCache::load(&root));
        cache
            .fresh(path, size, mtime_ms)
            .map(|entry| entry.cover.clone())
    }

    pub(crate) fn cover_cache_store(
        &mut self,
        path: &str,
        size: Option<u64>,
        mtime_ms: Option<i64>,
        cover: Option<CoverData>,
    ) {
        let root = self.app_state_root.clone();
        let cache = self
            .cover_cache
            .get_or_insert_with(|| CoverCache::load(&root));
        cache.store(path, size, mtime_ms, cover);
    }

    pub(crate) fn cover_cache_flush(&mut self) {
        if let Some(cache) = &self.cover_cache {
            let _ = cache.save(&self.app_state_root);
        }
    }

    pub(crate) fn cover_data_from_value(value: &serde_json::Value) -> Option<CoverData> {
        let data = value.get("data")?.as_str()?;
        if data.is_empty() {
            return None;
        }
        let format = value
            .get("format")
            .and_then(|format| format.as_str())
            .unwrap_or("jpeg")
            .to_ascii_lowercase();
        Some(CoverData {
            format,
            data: data.to_string(),
        })
    }

    pub fn project_book_chunk(
        &mut self,
        path: &str,
        start: usize,
        end: usize,
    ) -> Result<(Vec<u8>, usize), String> {
        use std::io::{Read, Seek, SeekFrom};
        let mut file =
            std::fs::File::open(path).map_err(|_| "файл книги не читается".to_string())?;
        let total = file
            .metadata()
            .map_err(|_| "файл книги не читается".to_string())?
            .len() as usize;
        let start = start.min(total);
        let end = end.min(total);
        let length = end.saturating_sub(start);
        if length == 0 {
            return Ok((Vec::new(), total));
        }
        file.seek(SeekFrom::Start(start as u64))
            .map_err(|_| "файл книги не читается".to_string())?;
        let mut buffer = vec![0u8; length];
        file.read_exact(&mut buffer)
            .map_err(|_| "файл книги не читается".to_string())?;
        Ok((buffer, total))
    }

    pub fn book_chunk_response(
        &mut self,
        path: &str,
        offset: usize,
        length: usize,
    ) -> Result<serde_json::Value, String> {
        let (chunk, total) =
            self.project_book_chunk(path, offset, offset.saturating_add(length))?;
        Ok(crate::plugin::app_state::book_chunk_bounds(
            &chunk,
            offset,
            offset.saturating_add(chunk.len()),
            total,
        ))
    }
}

pub fn book_chunk_bounds(
    chunk: &[u8],
    start: usize,
    end: usize,
    total: usize,
) -> serde_json::Value {
    let encoded = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, chunk);
    serde_json::json!({
        "chunk": encoded,
        "offset": start,
        "next": end,
        "total": total,
        "done": end >= total,
    })
}

pub fn chunk_bounds(total: usize, offset: usize, length: usize) -> (usize, usize) {
    let start = offset.min(total);
    let aligned = length - length % 3;
    let step = if aligned == 0 { length } else { aligned };
    (start, start.saturating_add(step).min(total))
}

pub fn book_chunk_of(bytes: &[u8], offset: usize, length: usize) -> serde_json::Value {
    let total = bytes.len();
    let (start, end) = chunk_bounds(total, offset, length);
    book_chunk_bounds(&bytes[start..end], start, end, total)
}

#[cfg(test)]
#[path = "app_state_tests.rs"]
mod tests;
