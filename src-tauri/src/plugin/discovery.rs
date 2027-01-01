use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::plugin::contract::MANIFEST_FILE_NAME;
use crate::plugin::PluginKind;
use crate::plugin::PluginManifest;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SourceProvider {
    pub id: String,
    pub name: String,
}

pub fn discover_source_plugins(directories: &[PathBuf]) -> Vec<SourceProvider> {
    let mut providers: Vec<SourceProvider> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    for directory in directories {
        let Ok(entries) = std::fs::read_dir(directory) else {
            continue;
        };
        for entry in entries.flatten() {
            if !entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false) {
                continue;
            }
            let manifest_path = entry.path().join(MANIFEST_FILE_NAME);
            let Ok(manifest) = PluginManifest::load(&manifest_path) else {
                continue;
            };
            if manifest.kind != PluginKind::Books || !seen.insert(manifest.id.clone()) {
                continue;
            }
            providers.push(SourceProvider {
                id: manifest.id,
                name: manifest.name,
            });
        }
    }
    providers.sort_by(|left, right| left.id.cmp(&right.id));
    providers
}

#[derive(Debug, Clone, Serialize)]
pub struct PluginEntry {
    pub id: String,
    pub name: String,
    pub version: String,
    pub level: String,
    pub kind: String,
    pub description: String,
    pub enabled: bool,
    pub removable: bool,
    pub sample: bool,
}

pub fn list_disableable(
    directories: &[PathBuf],
    user_root: Option<&Path>,
    disabled: &[String],
) -> Vec<PluginEntry> {
    let mut entries: Vec<PluginEntry> = Vec::new();
    let mut index_by_id: HashMap<String, usize> = HashMap::new();
    let disabled: HashSet<&str> = disabled.iter().map(String::as_str).collect();
    for directory in directories {
        let Ok(dir_entries) = std::fs::read_dir(directory) else {
            continue;
        };
        for entry in dir_entries.flatten() {
            if !entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false) {
                continue;
            }
            let plugin_dir = entry.path();
            let Ok(manifest) = PluginManifest::load(&plugin_dir.join(MANIFEST_FILE_NAME)) else {
                continue;
            };
            if manifest.level.is_framework() {
                continue;
            }
            if let Some(&index) = index_by_id.get(&manifest.id) {
                if manifest.sample {
                    entries[index].sample = true;
                }
                continue;
            }
            let removable = user_root
                .map(|root| plugin_dir.starts_with(root))
                .unwrap_or(false);
            index_by_id.insert(manifest.id.clone(), entries.len());
            entries.push(PluginEntry {
                id: manifest.id.clone(),
                name: manifest.name.clone(),
                version: manifest.version_or_zero(),
                level: manifest.level.to_string(),
                kind: manifest.kind.to_string(),
                description: manifest.description.clone(),
                enabled: !disabled.contains(manifest.id.as_str()),
                removable,
                sample: manifest.sample,
            });
        }
    }
    entries.sort_by(|left, right| left.name.cmp(&right.name));
    entries
}

pub fn list_installed(directories: &[PathBuf], disabled: &[String]) -> Vec<PluginEntry> {
    let mut entries: Vec<PluginEntry> = Vec::new();
    let mut index_by_id: HashMap<String, usize> = HashMap::new();
    let disabled: HashSet<&str> = disabled.iter().map(String::as_str).collect();
    for directory in directories {
        let Ok(dir_entries) = std::fs::read_dir(directory) else {
            continue;
        };
        for entry in dir_entries.flatten() {
            if !entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false) {
                continue;
            }
            let plugin_dir = entry.path();
            let Ok(manifest) = PluginManifest::load(&plugin_dir.join(MANIFEST_FILE_NAME)) else {
                continue;
            };
            if let Some(&index) = index_by_id.get(&manifest.id) {
                if manifest.sample {
                    entries[index].sample = true;
                }
                continue;
            }
            index_by_id.insert(manifest.id.clone(), entries.len());
            entries.push(PluginEntry {
                id: manifest.id.clone(),
                name: manifest.name.clone(),
                version: manifest.version_or_zero(),
                level: manifest.level.to_string(),
                kind: manifest.kind.to_string(),
                description: manifest.description.clone(),
                enabled: !disabled.contains(manifest.id.as_str()),
                removable: false,
                sample: manifest.sample,
            });
        }
    }
    entries.sort_by(|left, right| left.name.cmp(&right.name));
    entries
}

pub fn is_disableable(directories: &[PathBuf], id: &str) -> bool {
    for directory in directories {
        let Ok(dir_entries) = std::fs::read_dir(directory) else {
            continue;
        };
        for entry in dir_entries.flatten() {
            if !entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false) {
                continue;
            }
            let Ok(manifest) = PluginManifest::load(&entry.path().join(MANIFEST_FILE_NAME)) else {
                continue;
            };
            if !manifest.level.is_framework() && manifest.id == id {
                return true;
            }
        }
    }
    false
}

#[cfg(test)]
#[path = "discovery_tests.rs"]
mod tests;
