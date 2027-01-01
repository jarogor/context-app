use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::documents::{self, DISABLED_PLUGINS};

const FILE_NAME: &str = "disabled-plugins.json";

#[derive(Debug, Default, Serialize, Deserialize)]
struct ActivationFile {
    #[serde(default)]
    disabled: Vec<String>,
}

pub fn load(root: &Path) -> Result<Vec<String>, String> {
    documents::read_or_default::<ActivationFile>(&file_path(root), &DISABLED_PLUGINS)
        .map(|file| file.disabled)
}

pub fn is_disabled(root: &Path, id: &str) -> Result<bool, String> {
    Ok(load(root)?.iter().any(|current| current == id))
}

pub fn set_enabled(root: &Path, id: &str, enabled: bool) -> Result<(), String> {
    let mut disabled = load(root)?;
    disabled.retain(|current| current != id);
    if !enabled {
        disabled.push(id.to_string());
    }
    disabled.sort();
    disabled.dedup();
    save(root, &disabled)
}

pub fn save(root: &Path, disabled: &[String]) -> Result<(), String> {
    let file = ActivationFile {
        disabled: disabled.to_vec(),
    };
    documents::write(&file_path(root), &DISABLED_PLUGINS, &file)
}

fn file_path(root: &Path) -> PathBuf {
    root.join(FILE_NAME)
}

#[cfg(test)]
#[path = "activation_tests.rs"]
mod tests;
