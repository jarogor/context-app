use std::path::{Path, PathBuf};

use crate::constants::PLUGINS_DIR_NAME;

use super::{get_bus, PluginError, PluginRuntime, Severity};

pub struct PluginSession {
    root: PathBuf,
    active_plugin: Option<String>,
    runtime: PluginRuntime,
    bundled_plugins_dir: PathBuf,
    user_plugins_dir: Option<PathBuf>,
    disabled_plugins: Vec<String>,
    applied_disabled: Vec<String>,
    wasm_cache: Option<PathBuf>,
}

impl PluginSession {
    pub fn idle(root: PathBuf, bundled: PathBuf) -> Self {
        Self {
            root,
            active_plugin: None,
            runtime: PluginRuntime::empty(),
            bundled_plugins_dir: bundled,
            user_plugins_dir: None,
            disabled_plugins: Vec::new(),
            applied_disabled: Vec::new(),
            wasm_cache: None,
        }
    }

    pub fn set_user_plugins_dir(&mut self, dir: PathBuf) {
        self.user_plugins_dir = Some(dir);
    }

    pub fn set_wasm_cache(&mut self, cache_config: Option<PathBuf>) {
        self.wasm_cache = cache_config;
    }

    pub fn set_disabled_plugins(&mut self, disabled: Vec<String>) {
        self.disabled_plugins = disabled;
    }

    pub fn mark_activation_applied(&mut self) {
        self.applied_disabled = self.disabled_plugins.clone();
    }

    pub fn activation_pending(&self) -> bool {
        let mut desired = self.disabled_plugins.clone();
        let mut applied = self.applied_disabled.clone();
        desired.sort();
        desired.dedup();
        applied.sort();
        applied.dedup();
        desired != applied
    }

    pub fn configure(
        &mut self,
        root: impl Into<PathBuf>,
        plugin: String,
        writable: bool,
        storage_root: impl Into<PathBuf>,
    ) -> Result<(), PluginError> {
        let root = self.prepare(root.into(), writable)?;
        self.install(&root, storage_root.into(), writable)?;
        self.active_plugin = Some(plugin);
        Ok(())
    }

    pub fn select_source(
        &mut self,
        root: impl Into<PathBuf>,
        writable: bool,
        storage_root: impl Into<PathBuf>,
    ) -> Result<String, PluginError> {
        let root = match self.prepare(root.into(), writable) {
            Ok(root) => root,
            Err(error) => {
                get_bus().publish(
                    Severity::Warn,
                    format!("Библиотека недоступна: {error}"),
                    "core",
                    serde_json::json!({}),
                );
                return Err(error);
            }
        };
        if let Err(error) = self.install(&root, storage_root.into(), writable) {
            get_bus().publish(
                Severity::Warn,
                format!("Не удалось загрузить плагины библиотеки: {error}"),
                "core",
                serde_json::json!({}),
            );
            return Err(error);
        }

        let mut candidates = Vec::new();
        for id in self.runtime.source_plugin_ids() {
            match self.runtime.probe_priority(&id) {
                Ok(Some(priority)) => candidates.push((id, priority)),
                Ok(None) => {}
                Err(error) => {
                    get_bus().publish(
                        Severity::Warn,
                        format!("Опрос source-плагина не удался: {error}"),
                        "core",
                        serde_json::json!({}),
                    );
                }
            }
        }

        let Some(provider) = pick_best(candidates) else {
            get_bus().publish(
                Severity::Warn,
                "Ни один source-плагин не подтвердил директорию",
                "core",
                serde_json::json!({}),
            );
            return Err(PluginError::runtime(
                "ни один source-плагин не подтвердил директорию",
            ));
        };
        self.active_plugin = Some(provider.clone());
        Ok(provider)
    }

    pub fn active_library(&self) -> Option<(String, String, String)> {
        let provider = self.active_plugin.clone()?;
        let path = self.root.to_string_lossy().to_string();
        let provider_name = self.runtime.plugin_name(&provider).unwrap_or_default();
        Some((path, provider, provider_name))
    }

    pub fn release(&mut self) {
        self.root = PathBuf::from(".");
        self.active_plugin = None;
        self.runtime = PluginRuntime::empty();
    }

    pub fn plugin_name(&self, id: &str) -> Option<String> {
        self.runtime.plugin_name(id)
    }

    pub fn plugin_names(&self) -> Vec<String> {
        self.runtime.plugin_names()
    }

    pub fn plugin_details(&self) -> Vec<crate::plugin::discovery::PluginEntry> {
        self.runtime.plugin_details()
    }

    pub fn invoke(
        &mut self,
        operation: &str,
        payload: serde_json::Value,
    ) -> Result<String, PluginError> {
        let plugin = self
            .active_plugin
            .clone()
            .ok_or_else(|| PluginError::runtime("plugin не выбран"))?;
        self.runtime.invoke_operation(&plugin, operation, payload)
    }

    #[cfg(test)]
    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn settings_sources(&self) -> Vec<serde_json::Value> {
        self.runtime.settings_sources()
    }

    pub fn available_source_plugins(&self) -> Vec<crate::plugin::SourceProvider> {
        let directories = plugin_directories(
            &self.root,
            &self.bundled_plugins_dir,
            self.user_plugins_dir.as_deref(),
            development_plugins(),
        );
        crate::plugin::discover_source_plugins(&directories)
    }

    fn prepare(&self, root: PathBuf, writable: bool) -> Result<PathBuf, PluginError> {
        let root = if root.is_absolute() {
            root
        } else {
            crate::paths::project_root().join(root)
        };
        if writable {
            std::fs::create_dir_all(&root).map_err(|error| {
                PluginError::runtime(format!("не удалось подготовить sandbox: {error}"))
            })?;
        }
        if !root.is_dir() {
            return Err(PluginError::runtime(format!(
                "путь не является директорией: {}",
                root.display()
            )));
        }
        Ok(root)
    }

    fn install(
        &mut self,
        root: &Path,
        storage_root: PathBuf,
        writable: bool,
    ) -> Result<(), PluginError> {
        let storage_root = resolve_project_path(storage_root);
        self.runtime = Self::load_runtime(
            root,
            &self.bundled_plugins_dir,
            &storage_root,
            self.user_plugins_dir.as_deref(),
            &self.disabled_plugins,
            self.wasm_cache.as_deref(),
        )?;
        self.runtime.set_sandbox_root(root.to_path_buf());
        self.runtime.set_sandbox_writable(writable);
        self.root = root.to_path_buf();
        self.applied_disabled = self.disabled_plugins.clone();
        Ok(())
    }

    fn load_runtime(
        root: &Path,
        bundled: &Path,
        storage_root: &Path,
        user_plugins: Option<&Path>,
        disabled: &[String],
        cache_config: Option<&Path>,
    ) -> Result<PluginRuntime, PluginError> {
        let directories = plugin_directories(root, bundled, user_plugins, development_plugins());
        let mut runtime =
            PluginRuntime::load_filtered(&directories, root, None, disabled, cache_config)?;
        runtime.set_storage_root(storage_root.to_path_buf());
        Ok(runtime)
    }
}

fn pick_best(candidates: Vec<(String, i32)>) -> Option<String> {
    let mut best: Option<(String, i32)> = None;
    for (name, priority) in candidates {
        match &best {
            Some((_, current)) if *current >= priority => {}
            _ => best = Some((name, priority)),
        }
    }
    best.map(|(name, _)| name)
}

fn plugin_directories(
    root: &Path,
    bundled: &Path,
    user_plugins: Option<&Path>,
    development: Option<PathBuf>,
) -> Vec<PathBuf> {
    let mut directories = vec![root.join(PLUGINS_DIR_NAME)];
    if let Some(user) = user_plugins {
        directories.push(user.to_path_buf());
    }
    if let Some(development) = development {
        directories.push(development);
    }
    directories.push(bundled.to_path_buf());
    directories
}

fn development_plugins() -> Option<PathBuf> {
    let path = crate::paths::resources_dir().join(PLUGINS_DIR_NAME);
    path.is_dir().then_some(path)
}

fn resolve_project_path(path: PathBuf) -> PathBuf {
    if path.is_absolute() {
        return path;
    }
    crate::paths::project_root().join(path)
}

#[cfg(test)]
#[path = "session_tests.rs"]
mod tests;
