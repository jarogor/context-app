use std::collections::HashSet;
use std::path::Path;

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AppPath {
    pub key: String,
    pub title: String,
    pub path: String,
    pub note: String,
    pub size_bytes: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub paths: Vec<AppPath>,
}

impl AppInfo {
    pub fn build(name: impl Into<String>, version: impl Into<String>, data_root: &Path) -> Self {
        let path_of = |path: &Path| path.to_string_lossy().into_owned();
        let diagnostics_path = data_root
            .join(crate::constants::APP_STATE_DIR_NAME)
            .join(crate::plugin::diagnostics::DIAGNOSTICS_FILE_NAME);
        let paths = vec![
            AppPath {
                key: "app_data".to_string(),
                title: "app.settings.data.title".to_string(),
                size_bytes: directory_size(data_root),
                path: path_of(data_root),
                note: "app.settings.data.note".to_string(),
            },
            AppPath {
                key: "diagnostics".to_string(),
                title: "app.settings.logs.title".to_string(),
                size_bytes: file_size(&diagnostics_path),
                path: path_of(&diagnostics_path),
                note: String::new(),
            },
        ];
        Self {
            name: name.into(),
            version: version.into(),
            paths,
        }
    }

    pub fn set_name(&mut self, name: impl Into<String>) {
        self.name = name.into();
    }
}

fn directory_size(path: &Path) -> Option<u64> {
    if !path.is_dir() {
        return None;
    }
    let mut total = 0u64;
    let mut seen: HashSet<(u64, u64)> = HashSet::new();
    let mut stack = vec![path.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let Ok(file_type) = entry.file_type() else {
                continue;
            };
            if file_type.is_dir() {
                stack.push(entry.path());
                continue;
            }
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            if !count_entry(&meta, &mut seen) {
                continue;
            }
            total = total.saturating_add(allocated_bytes(&meta));
        }
    }
    Some(total)
}

#[cfg(unix)]
fn count_entry(meta: &std::fs::Metadata, seen: &mut HashSet<(u64, u64)>) -> bool {
    use std::os::unix::fs::MetadataExt;
    seen.insert((meta.dev(), meta.ino()))
}

#[cfg(not(unix))]
fn count_entry(_meta: &std::fs::Metadata, _seen: &mut HashSet<(u64, u64)>) -> bool {
    true
}

#[cfg(unix)]
fn allocated_bytes(meta: &std::fs::Metadata) -> u64 {
    use std::os::unix::fs::MetadataExt;
    meta.blocks().saturating_mul(512)
}

#[cfg(not(unix))]
fn allocated_bytes(meta: &std::fs::Metadata) -> u64 {
    meta.len()
}

fn file_size(path: &Path) -> Option<u64> {
    std::fs::metadata(path).ok().map(|meta| meta.len())
}

#[cfg(test)]
#[path = "app_info_tests.rs"]
mod tests;
