use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::documents::{self, UPDATES};

use super::models::{UpdateCheck, UpdateConfig};

const FILE_NAME: &str = "updates.json";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PersistedUpdate {
    #[serde(default)]
    pub config: UpdateConfig,
    #[serde(default)]
    pub last_check: Option<UpdateCheck>,
}

impl PersistedUpdate {
    pub fn with_source(source: Option<super::models::UpdateSource>) -> Self {
        Self {
            config: UpdateConfig::with_source(source),
            last_check: None,
        }
    }
}

pub fn load(root: &Path) -> Result<PersistedUpdate, String> {
    documents::read_or_default::<PersistedUpdate>(&file_path(root), &UPDATES)
}

pub fn load_or_default(
    root: &Path,
    default_source: Option<super::models::UpdateSource>,
) -> Result<PersistedUpdate, String> {
    let path = file_path(root);
    let mut state = if path.is_file() {
        load(root)?
    } else {
        PersistedUpdate::default()
    };
    if state.config.source.is_none() {
        state.config.source = default_source;
    }
    Ok(state)
}

pub fn save(root: &Path, state: &PersistedUpdate) -> Result<(), String> {
    documents::write(&file_path(root), &UPDATES, state)
}

pub fn save_config(root: &Path, config: &UpdateConfig) -> Result<PersistedUpdate, String> {
    let mut state = load_or_default(root, super::default_source())?;
    state.config = config.clone();
    save(root, &state)?;
    Ok(state)
}

pub fn record_check(root: &Path, check: &UpdateCheck) -> Result<PersistedUpdate, String> {
    let mut state = load_or_default(root, super::default_source())?;
    state.last_check = Some(check.clone());
    save(root, &state)?;
    Ok(state)
}

pub fn skip_version(root: &Path, version: &str) -> Result<PersistedUpdate, String> {
    let mut state = load_or_default(root, super::default_source())?;
    state.config.skipped_version = Some(version.to_string());
    save(root, &state)?;
    Ok(state)
}

pub fn file_path(root: &Path) -> PathBuf {
    root.join(FILE_NAME)
}

#[cfg(test)]
#[path = "state_tests.rs"]
mod tests;
