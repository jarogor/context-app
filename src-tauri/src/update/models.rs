use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UpdateSource {
    pub kind: String,
    pub location: String,
}

impl UpdateSource {
    pub fn validate(&self) -> Result<(), String> {
        if !matches!(self.kind.as_str(), "file" | "network") {
            return Err(format!(
                "неизвестный вид источника обновлений: {}",
                self.kind
            ));
        }
        if self.location.trim().is_empty() {
            return Err("расположение источника обновлений не указано".to_string());
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UpdateConfig {
    #[serde(default)]
    pub source: Option<UpdateSource>,
    #[serde(default = "default_check_on_startup")]
    pub check_on_startup: bool,
    #[serde(default)]
    pub skipped_version: Option<String>,
}

impl Default for UpdateConfig {
    fn default() -> Self {
        Self {
            source: None,
            check_on_startup: default_check_on_startup(),
            skipped_version: None,
        }
    }
}

impl UpdateConfig {
    pub fn with_source(source: Option<UpdateSource>) -> Self {
        Self {
            source,
            check_on_startup: default_check_on_startup(),
            skipped_version: None,
        }
    }
}

fn default_check_on_startup() -> bool {
    true
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct UpdateIndex {
    #[serde(default)]
    pub contract_version: u32,
    #[serde(default)]
    pub core: Option<CoreRelease>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CoreRelease {
    pub version: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub platforms: BTreeMap<String, ReleaseArtifact>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReleaseArtifact {
    #[serde(default)]
    pub mode: ReleaseMode,
    pub location: String,
    #[serde(default)]
    pub sha256: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReleaseMode {
    #[default]
    Portable,
    Appimage,
    Installer,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AvailableCore {
    pub current_version: String,
    pub version: String,
    pub notes: String,
    pub mode: ReleaseMode,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct UpdateCheck {
    pub source: Option<UpdateSource>,
    pub core: Option<AvailableCore>,
    pub checked_at_millis: i64,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ApplyOutcome {
    pub version: String,
    pub restart_required: bool,
    pub log_path: String,
}
