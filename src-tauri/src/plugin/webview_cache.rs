use std::path::Path;
use std::time::{Duration, SystemTime};

use super::{get_bus, Severity};

const MAX_AGE_DAYS: u64 = 7;

const CACHE_DIR_NAMES: &[&str] = &[
    "WebKitCache",
    "Cache",
    "CacheStorage",
    "NetworkCache",
    "CodeCache",
    "GPUCache",
    "blob_storage",
];

pub(crate) fn prune(webview_root: &Path) {
    if let Err(error) = prune_inner(webview_root, SystemTime::now()) {
        get_bus().publish(
            Severity::Debug,
            format!("Очистка кэша webview пропущена: {error}"),
            "core",
            serde_json::json!({}),
        );
    }
}

fn prune_inner(webview_root: &Path, now: SystemTime) -> std::io::Result<()> {
    if !webview_root.is_dir() {
        return Ok(());
    }
    let Some(threshold) = now.checked_sub(Duration::from_secs(MAX_AGE_DAYS * 86_400)) else {
        return Ok(());
    };
    for entry in std::fs::read_dir(webview_root)? {
        let entry = entry?;
        if !entry.metadata()?.is_dir() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if !CACHE_DIR_NAMES.iter().any(|known| name == *known) {
            continue;
        }
        remove_older_than(&entry.path(), threshold)?;
    }
    Ok(())
}

fn remove_older_than(dir: &Path, threshold: SystemTime) -> std::io::Result<()> {
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(_) => return Ok(()),
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(metadata) = entry.metadata() else {
            continue;
        };
        if metadata.is_dir() {
            remove_older_than(&path, threshold)?;
            let empty = std::fs::read_dir(&path)
                .map(|mut items| items.next().is_none())
                .unwrap_or(false);
            if empty {
                let _ = std::fs::remove_dir(&path);
            }
            continue;
        }
        let modified = metadata.modified().unwrap_or(SystemTime::UNIX_EPOCH);
        if modified < threshold {
            let _ = std::fs::remove_file(&path);
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "webview_cache_tests.rs"]
mod tests;
