use std::path::Path;

use serde::Deserialize;

use crate::plugin::plugin_kind::PluginKind;
use crate::plugin::plugin_level::PluginLevel;
use crate::plugin::plugin_scope::PluginScope;
use crate::plugin::PluginError;

use super::contract::CONTRACT_VERSION;

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct PluginManifest {
    pub contract_version: u32,
    #[serde(default)]
    pub level: PluginLevel,
    #[serde(default)]
    pub kind: PluginKind,
    #[serde(default)]
    pub scope: Option<PluginScope>,
    pub id: String,
    pub name: String,
    pub description: String,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub module: String,
    #[serde(default)]
    pub export: String,
    #[serde(default)]
    pub formats: Vec<String>,
    #[serde(default)]
    pub viewer: Option<String>,
    #[serde(default)]
    pub flowing: bool,
    pub host_functions: Vec<String>,
    #[serde(default)]
    pub provides: Vec<String>,
    #[serde(default)]
    pub requires: Vec<String>,
    #[serde(default)]
    pub settings: Option<serde_json::Value>,
    #[serde(default)]
    pub sample: bool,
}

impl PluginManifest {
    pub fn load(path: &Path) -> Result<Self, PluginError> {
        let content = std::fs::read(path).map_err(|e| PluginError::InvalidManifest {
            dir: path.to_path_buf(),
            reason: e.to_string(),
        })?;
        let value: serde_json::Value =
            serde_json::from_slice(&content).map_err(|e| PluginError::InvalidManifest {
                dir: path.to_path_buf(),
                reason: e.to_string(),
            })?;
        crate::documents::schema::validate_text(
            &value,
            crate::documents::PLUGIN_MANIFEST.current_schema(),
            "plugin-manifest",
        )
        .map_err(|reason| PluginError::InvalidManifest {
            dir: path.to_path_buf(),
            reason,
        })?;
        let manifest: PluginManifest =
            serde_json::from_value(value).map_err(|e| PluginError::InvalidManifest {
                dir: path.to_path_buf(),
                reason: e.to_string(),
            })?;
        Ok(manifest)
    }

    pub fn scope(&self) -> PluginScope {
        if let Some(scope) = self.scope {
            return scope;
        }
        if self.level.is_framework() || self.kind == PluginKind::Notes {
            return PluginScope::Application;
        }
        if self.kind == PluginKind::Format {
            return PluginScope::Book;
        }
        PluginScope::Session
    }

    pub fn version_or_zero(&self) -> String {
        let value = self.version.trim();
        if value.is_empty() {
            "0.0.0".to_string()
        } else {
            value.to_string()
        }
    }

    pub fn validate(&self, dir: &Path) -> Result<(), PluginError> {
        if self.contract_version != CONTRACT_VERSION {
            return Err(PluginError::UnsupportedContract {
                dir: dir.to_path_buf(),
                version: self.contract_version,
            });
        }
        if self.name.trim().is_empty() {
            return Err(PluginError::InvalidManifest {
                dir: dir.to_path_buf(),
                reason: "имя плагина не может быть пустым".to_string(),
            });
        }
        if !self.version.trim().is_empty() && semver::Version::parse(self.version.trim()).is_err() {
            return Err(PluginError::InvalidManifest {
                dir: dir.to_path_buf(),
                reason: format!("версия плагина не является SemVer: {}", self.version),
            });
        }
        if uuid::Uuid::parse_str(&self.id).is_err() {
            return Err(PluginError::InvalidManifest {
                dir: dir.to_path_buf(),
                reason: format!("идентификатор плагина не является UUID: {}", self.id),
            });
        }
        if self.kind == PluginKind::Format {
            self.validate_format(dir)?;
        } else {
            if self.module.trim().is_empty() {
                return Err(PluginError::InvalidManifest {
                    dir: dir.to_path_buf(),
                    reason: "модуль плагина не указан".to_string(),
                });
            }
            if self.export.trim().is_empty() {
                return Err(PluginError::InvalidManifest {
                    dir: dir.to_path_buf(),
                    reason: "имя экспортируемой функции не указано".to_string(),
                });
            }
        }
        for capability in self.provides.iter().chain(self.requires.iter()) {
            if !is_valid_capability(capability) {
                return Err(PluginError::InvalidManifest {
                    dir: dir.to_path_buf(),
                    reason: format!("некорректная capability: {capability}"),
                });
            }
        }
        for function in &self.host_functions {
            if !crate::plugin::contract::is_known_host_function(function) {
                return Err(PluginError::InvalidManifest {
                    dir: dir.to_path_buf(),
                    reason: format!("неизвестное право (host-функция): {function}"),
                });
            }
        }
        Ok(())
    }

    fn validate_format(&self, dir: &Path) -> Result<(), PluginError> {
        if self.formats.iter().all(|format| format.trim().is_empty()) {
            return Err(PluginError::InvalidManifest {
                dir: dir.to_path_buf(),
                reason: "плагин формата не объявил ни одного формата".to_string(),
            });
        }
        if self.formats.iter().any(|format| format.trim().is_empty()) {
            return Err(PluginError::InvalidManifest {
                dir: dir.to_path_buf(),
                reason: "формат плагина не может быть пустым".to_string(),
            });
        }
        let viewer = self
            .viewer
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .ok_or_else(|| PluginError::InvalidManifest {
                dir: dir.to_path_buf(),
                reason: "плагин формата не указал модуль рисования".to_string(),
            })?;
        if !is_safe_relative_path(viewer) {
            return Err(PluginError::InvalidManifest {
                dir: dir.to_path_buf(),
                reason: format!("некорректный путь модуля рисования: {viewer}"),
            });
        }
        if !self.module.trim().is_empty() && self.export.trim().is_empty() {
            return Err(PluginError::InvalidManifest {
                dir: dir.to_path_buf(),
                reason: "у WASM-модуля плагина формата не указана экспортируемая функция"
                    .to_string(),
            });
        }
        Ok(())
    }
}

pub fn is_safe_relative_path(value: &str) -> bool {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return false;
    }
    let path = std::path::Path::new(trimmed);
    !path.is_absolute()
        && !path
            .components()
            .any(|component| !matches!(component, std::path::Component::Normal(_)))
}

fn is_valid_capability(value: &str) -> bool {
    let Some((name, version)) = value.rsplit_once('@') else {
        return false;
    };
    !name.trim().is_empty() && version.parse::<u32>().is_ok()
}

#[cfg(test)]
#[path = "plugin_manifest_tests.rs"]
mod tests;
