use std::path::PathBuf;

use extism::Plugin;

use crate::plugin::{PluginError, PluginKind, PluginLevel, PluginScope};

pub struct LoadedPlugin {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub level: PluginLevel,
    pub kind: PluginKind,
    pub scope: PluginScope,
    pub provides: Vec<String>,
    pub requires: Vec<String>,
    pub settings: Option<serde_json::Value>,
    pub function: String,
    pub formats: Vec<String>,
    pub viewer: Option<String>,
    pub flowing: bool,
    pub dir: PathBuf,
    pub(super) plugin: Option<Plugin>,
}

impl LoadedPlugin {
    pub fn invoke(&mut self, input: &str) -> Result<String, PluginError> {
        let Some(plugin) = self.plugin.as_mut() else {
            return Err(PluginError::Call {
                plugin: self.name.clone(),
                message: "плагин формата не предоставляет WASM-модуль".to_string(),
            });
        };
        let output: String = plugin
            .call::<&str, String>(&self.function, input)
            .map_err(|e| PluginError::Call {
                plugin: self.name.clone(),
                message: e.to_string(),
            })?;
        Ok(output)
    }

    pub fn supports_format(&self, format: &str) -> bool {
        let format = format.trim().to_ascii_lowercase();
        !format.is_empty()
            && self
                .formats
                .iter()
                .any(|value| value.trim().eq_ignore_ascii_case(&format))
    }
}
