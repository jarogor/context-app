use std::path::{Path, PathBuf};

use crate::plugin::contract::CAPABILITY_SETTINGS;
use crate::plugin::{get_bus, PluginError, PluginRuntime, PluginScope, Severity};

const APP_SETTINGS_SCHEMA: &str = r#"{
  "title": "app.settings.app.owner",
  "sections": [
    {
      "id": "interface",
      "title": "app.settings.app.interface.title",
      "fields": [
        {
          "key": "appearance.language",
          "title": "app.settings.app.interface.language.label",
          "type": "select",
          "default": "ru",
          "options": [
            { "value": "ru", "title": "app.settings.app.interface.language.option.ru" },
            { "value": "en", "title": "app.settings.app.interface.language.option.en" }
          ]
        },
        {
          "key": "appearance.theme",
          "title": "app.settings.app.interface.theme.label",
          "type": "select",
          "default": "system",
          "options": [
            { "value": "light", "title": "app.settings.app.interface.theme.option.light" },
            { "value": "dark", "title": "app.settings.app.interface.theme.option.dark" },
            { "value": "system", "title": "app.settings.app.interface.theme.option.system" }
          ]
        },
        {
          "key": "interface.mode",
          "title": "app.settings.app.interface.mode.label",
          "type": "select",
          "description": "app.settings.app.interface.mode.description",
          "default": "auto",
          "options": [
            { "value": "auto", "title": "app.settings.app.interface.mode.option.auto" },
            { "value": "tablet", "title": "app.settings.app.interface.mode.option.tablet" },
            { "value": "desktop", "title": "app.settings.app.interface.mode.option.desktop" }
          ]
        },
        {
          "key": "interface.scale",
          "title": "app.settings.app.interface.scale.label",
          "type": "select",
          "default": "100",
          "options": [
            { "value": "70", "title": "70%" },
            { "value": "80", "title": "80%" },
            { "value": "90", "title": "90%" },
            { "value": "100", "title": "100%" },
            { "value": "110", "title": "110%" },
            { "value": "125", "title": "125%" },
            { "value": "150", "title": "150%" },
            { "value": "175", "title": "175%" },
            { "value": "200", "title": "200%" }
          ]
        }
      ]
    },
    {
      "id": "general",
      "title": "app.settings.app.general.title",
      "fields": [
        {
          "key": "window.open_last_project",
          "title": "app.settings.app.general.open_last_project.label",
          "type": "boolean",
          "description": "app.settings.app.general.open_last_project.description",
          "default": false
        },
        {
          "key": "window.open_tabs_limit",
          "title": "app.settings.app.general.open_tabs_limit.label",
          "type": "number",
          "description": "app.settings.app.general.open_tabs_limit.description",
          "default": 50
        },
        {
          "key": "window.pane_limit",
          "title": "app.settings.app.general.pane_limit.label",
          "type": "number",
          "description": "app.settings.app.general.pane_limit.description",
          "default": 3
        }
      ]
    }
  ]
}"#;

const APP_SETTINGS_SECTIONS: [&str; 2] = ["app.interface", "app.general"];

pub struct AppPluginHost {
    runtime: PluginRuntime,
    storage_root: PathBuf,
}

impl AppPluginHost {
    #[cfg(test)]
    pub fn load(
        directories: &[PathBuf],
        storage_root: impl Into<PathBuf>,
    ) -> Result<Self, PluginError> {
        Self::load_with_cache(directories, storage_root, None)
    }

    pub fn load_with_cache(
        directories: &[PathBuf],
        storage_root: impl Into<PathBuf>,
        cache_config: Option<&Path>,
    ) -> Result<Self, PluginError> {
        let storage_root = storage_root.into();
        let mut runtime = PluginRuntime::load_scopes(
            directories,
            PathBuf::from("."),
            Some(&[PluginScope::Application]),
            cache_config,
        )?;
        runtime.set_storage_root(storage_root.clone());
        Ok(Self {
            runtime,
            storage_root,
        })
    }

    pub fn plugin_names(&self) -> Vec<String> {
        self.runtime.plugin_names()
    }

    pub fn plugin_details(&self) -> Vec<crate::plugin::discovery::PluginEntry> {
        self.runtime.plugin_details()
    }

    pub fn storage_root(&self) -> &std::path::Path {
        &self.storage_root
    }

    pub fn set_plugin_store_root(&mut self, root: PathBuf) {
        self.runtime.set_plugin_store_root(root);
    }

    pub fn set_activation_root(&mut self, root: PathBuf) {
        self.runtime.set_activation_root(root);
    }

    pub fn set_catalog_dirs(&mut self, directories: Vec<PathBuf>) {
        self.runtime.set_catalog_dirs(directories);
    }

    pub fn invoke_capability(
        &mut self,
        capability: &str,
        operation: &str,
        payload: serde_json::Value,
    ) -> Result<String, PluginError> {
        self.runtime
            .invoke_capability(capability, operation, payload)
    }

    pub fn reset_plugin_source(
        &mut self,
        source: crate::update::UpdateSource,
    ) -> Result<(), PluginError> {
        let listed = self.invoke_capability(
            crate::plugin::contract::CAPABILITY_PLUGIN_STORE,
            "stores_list",
            serde_json::json!({}),
        )?;
        if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&listed) {
            if let Some(stores) = parsed["stores"].as_array() {
                for store in stores {
                    if let Some(id) = store["id"].as_str() {
                        let _ = self.invoke_capability(
                            crate::plugin::contract::CAPABILITY_PLUGIN_STORE,
                            "stores_remove",
                            serde_json::json!({ "id": id }),
                        );
                    }
                }
            }
        }
        self.ensure_plugin_source(source)
    }

    pub fn ensure_plugin_source(
        &mut self,
        source: crate::update::UpdateSource,
    ) -> Result<(), PluginError> {
        if source.location.trim().is_empty() {
            return Ok(());
        }
        let listed = self.invoke_capability(
            crate::plugin::contract::CAPABILITY_PLUGIN_STORE,
            "stores_list",
            serde_json::json!({}),
        )?;
        let parsed: serde_json::Value = match serde_json::from_str(&listed) {
            Ok(value) => value,
            Err(_) => return Ok(()),
        };
        let already = parsed["stores"]
            .as_array()
            .map(|stores| {
                stores.iter().any(|store| {
                    store["kind"].as_str() == Some(source.kind.as_str())
                        && store["location"].as_str() == Some(source.location.as_str())
                })
            })
            .unwrap_or(false);
        if already {
            return Ok(());
        }
        let title = source
            .location
            .trim_end_matches(['/', '\\'])
            .rsplit(['/', '\\'])
            .next()
            .filter(|value| !value.is_empty())
            .unwrap_or(&source.location)
            .to_string();
        self.invoke_capability(
            crate::plugin::contract::CAPABILITY_PLUGIN_STORE,
            "stores_add",
            serde_json::json!({
                "store": {
                    "id": "plugin-updates",
                    "kind": source.kind,
                    "title": title,
                    "location": source.location,
                },
            }),
        )?;
        Ok(())
    }

    pub fn notify_user(
        &mut self,
        severity: Severity,
        message: impl Into<String>,
        source: impl Into<String>,
        details: serde_json::Value,
    ) {
        get_bus().publish(severity, message, source, details);
    }

    #[cfg(test)]
    pub fn notify_technical(
        &mut self,
        severity: Severity,
        message: impl Into<String>,
        source: impl Into<String>,
        details: serde_json::Value,
    ) {
        get_bus().publish(severity, message, source, details);
    }

    pub fn refresh_settings_registry(
        &mut self,
        session_sources: &[serde_json::Value],
    ) -> Result<(), PluginError> {
        if self.runtime.plugin_providing(CAPABILITY_SETTINGS).is_none() {
            return Ok(());
        }
        let mut sources = self.runtime.settings_sources();
        sources.extend(session_sources.iter().cloned());
        let app_schema: serde_json::Value = match serde_json::from_str(APP_SETTINGS_SCHEMA) {
            Ok(schema) => schema,
            Err(error) => {
                get_bus().publish(
                    Severity::Warn,
                    format!("Некорректная схема настроек приложения: {error}"),
                    "core",
                    serde_json::json!({}),
                );
                return Err(PluginError::runtime(format!(
                    "некорректная схема настроек приложения: {error}"
                )));
            }
        };
        sources.push(serde_json::json!({
            "owner": "app",
            "kind": "app",
            "schema": app_schema,
        }));
        if let Err(error) = self.runtime.invoke_capability(
            CAPABILITY_SETTINGS,
            "register",
            serde_json::json!({ "sources": sources }),
        ) {
            get_bus().publish(
                Severity::Warn,
                format!("Не удалось обновить реестр настроек: {error}"),
                "core",
                serde_json::json!({}),
            );
            return Err(error);
        }
        Ok(())
    }

    pub fn theme_preference(&mut self) -> String {
        let value = self.app_setting_string("appearance.theme");
        match value.as_deref() {
            Some("light") => "light".to_string(),
            Some("dark") => "dark".to_string(),
            _ => "system".to_string(),
        }
    }

    pub fn interface_locale(&mut self) -> String {
        match self.app_setting_string("appearance.language").as_deref() {
            Some("en") => "en".to_string(),
            _ => "ru".to_string(),
        }
    }

    pub fn reader_theme(&mut self) -> String {
        match self.app_setting_string("reader.theme").as_deref() {
            Some("dark") => "dark".to_string(),
            _ => "light".to_string(),
        }
    }

    pub fn reader_font(&mut self) -> String {
        match self.app_setting_string("reader.font").as_deref() {
            Some("sans") => "sans".to_string(),
            _ => "serif".to_string(),
        }
    }

    pub fn open_tabs_limit(&mut self) -> u32 {
        const DEFAULT_LIMIT: u32 = 50;
        self.app_setting_value("window.open_tabs_limit")
            .and_then(|value| value.as_f64())
            .filter(|value| value.is_finite())
            .map(|value| u32::try_from((value.trunc() as i64).max(1)).unwrap_or(DEFAULT_LIMIT))
            .unwrap_or(DEFAULT_LIMIT)
    }

    pub fn pane_limit(&mut self) -> u32 {
        const DEFAULT_LIMIT: u32 = 3;
        const MIN_LIMIT: u32 = 2;
        const MAX_LIMIT: u32 = 10;
        self.app_setting_value("window.pane_limit")
            .and_then(|value| value.as_f64())
            .filter(|value| value.is_finite())
            .map(|value| u32::try_from(value.trunc() as i64).unwrap_or(DEFAULT_LIMIT))
            .map(|value| value.clamp(MIN_LIMIT, MAX_LIMIT))
            .unwrap_or(DEFAULT_LIMIT)
    }

    pub fn open_last_project(&mut self) -> bool {
        self.app_setting_value("window.open_last_project")
            .and_then(|value| value.as_bool())
            .unwrap_or(false)
    }

    pub fn interface_mode(&mut self) -> String {
        match self.app_setting_string("interface.mode").as_deref() {
            Some("tablet") => "tablet".to_string(),
            Some("desktop") => "desktop".to_string(),
            _ => "auto".to_string(),
        }
    }

    pub fn interface_scale(&mut self) -> String {
        const DEFAULT_SCALE: u32 = 100;
        const STEPS: [u32; 9] = [70, 80, 90, 100, 110, 125, 150, 175, 200];
        let percent = self
            .app_setting_value("interface.scale")
            .and_then(|value| {
                value
                    .as_f64()
                    .or_else(|| value.as_str().and_then(|text| text.parse::<f64>().ok()))
            })
            .filter(|value| value.is_finite())
            .map(|value| value.round() as i64);
        let Some(percent) = percent else {
            return DEFAULT_SCALE.to_string();
        };
        let nearest = STEPS
            .iter()
            .copied()
            .min_by_key(|step| (i64::from(*step) - percent).abs())
            .unwrap_or(DEFAULT_SCALE);
        nearest.to_string()
    }

    fn app_setting_string(&mut self, key: &str) -> Option<String> {
        self.app_setting_value(key)
            .and_then(|value| value.as_str().map(str::to_string))
    }

    fn app_setting_value(&mut self, key: &str) -> Option<serde_json::Value> {
        for section in APP_SETTINGS_SECTIONS {
            let Ok(response) = self.runtime.invoke_capability(
                CAPABILITY_SETTINGS,
                "get",
                serde_json::json!({ "section": section }),
            ) else {
                continue;
            };
            let value = serde_json::from_str::<serde_json::Value>(&response)
                .ok()
                .and_then(|parsed| {
                    parsed
                        .get("values")
                        .and_then(|values| values.get(key))
                        .cloned()
                });
            if value.is_some() {
                return value;
            }
        }
        None
    }
}

impl std::fmt::Debug for AppPluginHost {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AppPluginHost")
            .field("plugins", &self.runtime.plugin_names())
            .field("storage_root", &self.storage_root)
            .finish()
    }
}

#[cfg(test)]
#[path = "app_host_tests.rs"]
mod tests;
