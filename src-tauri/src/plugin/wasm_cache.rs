use std::path::{Path, PathBuf};

use super::{get_bus, Severity};

pub const WASM_CACHE_DIR_NAME: &str = "wasm-cache";

const CACHE_CONFIG_FILE_NAME: &str = "wasm-cache.toml";

pub(crate) fn prepare(app_state_root: &Path) -> Option<PathBuf> {
    match write_config(app_state_root) {
        Ok(path) => {
            let cache_dir = app_state_root.join(WASM_CACHE_DIR_NAME);
            prune(&cache_dir);
            Some(path)
        }
        Err(error) => {
            get_bus().publish(
                Severity::Warn,
                format!("Постоянный кэш компиляции WASM недоступен: {error}"),
                "core",
                serde_json::json!({}),
            );
            None
        }
    }
}

pub(crate) fn prune(cache_dir: &Path) {
    if let Err(error) = prune_inner(cache_dir) {
        get_bus().publish(
            Severity::Debug,
            format!("Очистка кэша компиляции WASM пропущена: {error}"),
            "core",
            serde_json::json!({}),
        );
    }
}

fn prune_inner(cache_dir: &Path) -> std::io::Result<()> {
    let modules_dir = cache_dir.join("modules");
    if !modules_dir.is_dir() {
        return Ok(());
    }
    let compiler_dirs = compiler_dirs(&modules_dir)?;
    let keep = compiler_dirs
        .iter()
        .max_by_key(|dir| dir.modified)
        .map(|dir| dir.path.clone());
    let fresh = match &keep {
        Some(path) => module_names(path),
        None => std::collections::HashSet::new(),
    };
    for dir in &compiler_dirs {
        if Some(&dir.path) == keep.as_ref() {
            continue;
        }
        let _ = std::fs::remove_dir_all(&dir.path);
    }
    for entry in std::fs::read_dir(&modules_dir)? {
        let entry = entry?;
        if entry.metadata()?.is_dir() {
            continue;
        }
        let path = entry.path();
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_file(path.with_extension("stats"));
    }
    let _ = fresh;
    Ok(())
}

struct CompilerDir {
    path: PathBuf,
    modified: std::time::SystemTime,
}

fn compiler_dirs(modules_dir: &Path) -> std::io::Result<Vec<CompilerDir>> {
    let mut dirs = Vec::new();
    for entry in std::fs::read_dir(modules_dir)? {
        let entry = entry?;
        if !entry.metadata()?.is_dir() {
            continue;
        }
        let path = entry.path();
        dirs.push(CompilerDir {
            modified: newest_mtime(&path),
            path,
        });
    }
    Ok(dirs)
}

fn newest_mtime(dir: &Path) -> std::time::SystemTime {
    let mut newest = std::time::UNIX_EPOCH;
    let Ok(entries) = std::fs::read_dir(dir) else {
        return newest;
    };
    for entry in entries.flatten() {
        if let Ok(metadata) = entry.metadata() {
            if let Ok(time) = metadata.modified() {
                newest = newest.max(time);
            }
        }
    }
    newest
}

fn module_names(dir: &Path) -> std::collections::HashSet<String> {
    let mut names = std::collections::HashSet::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return names;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|value| value.to_str()) == Some("stats") {
            continue;
        }
        if let Some(name) = path.file_name().and_then(|value| value.to_str()) {
            names.insert(name.to_string());
        }
    }
    names
}

fn write_config(app_state_root: &Path) -> std::io::Result<PathBuf> {
    let cache_dir = app_state_root.join(WASM_CACHE_DIR_NAME);
    std::fs::create_dir_all(&cache_dir)?;
    let cache_dir = cache_dir.canonicalize()?;
    let config_path = app_state_root.join(CACHE_CONFIG_FILE_NAME);
    let contents = format!("[cache]\ndirectory = {}\n", toml_string(&cache_dir));
    std::fs::write(&config_path, contents)?;
    Ok(config_path)
}

fn toml_string(path: &Path) -> String {
    let mut escaped = String::with_capacity(path.as_os_str().len() + 2);
    escaped.push('"');
    for character in path.to_string_lossy().chars() {
        match character {
            '"' => escaped.push_str("\\\""),
            '\\' => escaped.push_str("\\\\"),
            other => escaped.push(other),
        }
    }
    escaped.push('"');
    escaped
}

#[cfg(test)]
#[path = "wasm_cache_tests.rs"]
mod tests;
