use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::atomic_file;
use crate::documents::{self, READER_CACHE};

const CACHE_DIR_NAME: &str = "reader-cache";
const META_FILE_NAME: &str = "meta.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CachedThumb {
    pub page: u32,
    pub file: String,
    #[serde(default)]
    pub width: u32,
    #[serde(default)]
    pub height: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ReaderCacheMeta {
    #[serde(default)]
    pub path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mtime_ms: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub properties: Option<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub annotations: Option<serde_json::Value>,
    #[serde(default)]
    pub thumbs: BTreeMap<u32, CachedThumb>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ThumbInput {
    pub page: u32,
    #[serde(rename = "dataUrl", default)]
    pub data_url: String,
    #[serde(default)]
    pub width: u32,
    #[serde(default)]
    pub height: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ReaderCacheEntry {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub properties: Option<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub annotations: Option<serde_json::Value>,
    #[serde(default)]
    pub thumbs: BTreeMap<u32, String>,
}

impl ReaderCacheEntry {
    pub fn is_empty(&self) -> bool {
        self.properties.is_none() && self.annotations.is_none() && self.thumbs.is_empty()
    }
}

pub fn book_dir(root: &Path, path: &str) -> PathBuf {
    let mut hasher = Sha256::new();
    hasher.update(path.as_bytes());
    let digest = hasher.finalize();
    let mut name = String::with_capacity(digest.len() * 2);
    for byte in digest {
        name.push_str(&format!("{byte:02x}"));
    }
    root.join(CACHE_DIR_NAME).join(name)
}

pub fn read_meta(root: &Path, path: &str) -> Option<ReaderCacheMeta> {
    let file = book_dir(root, path).join(META_FILE_NAME);
    let meta: ReaderCacheMeta = documents::read(&file, &READER_CACHE).ok()??;
    if meta.size.is_none() || meta.mtime_ms.is_none() {
        return None;
    }
    Some(meta)
}

pub fn is_fresh(meta: &ReaderCacheMeta, size: Option<u64>, mtime_ms: Option<i64>) -> bool {
    let (Some(size), Some(mtime_ms)) = (size, mtime_ms) else {
        return false;
    };
    meta.size == Some(size) && meta.mtime_ms == Some(mtime_ms)
}

pub fn read_entry(root: &Path, path: &str, meta: &ReaderCacheMeta) -> ReaderCacheEntry {
    let dir = book_dir(root, path);
    let mut thumbs = BTreeMap::new();
    for (page, thumb) in &meta.thumbs {
        let file = dir.join(&thumb.file);
        let Ok(bytes) = std::fs::read(&file) else {
            continue;
        };
        let Some(data_url) = data_url_of(&bytes) else {
            continue;
        };
        thumbs.insert(*page, data_url);
    }
    ReaderCacheEntry {
        properties: meta.properties.clone(),
        annotations: meta.annotations.clone(),
        thumbs,
    }
}

fn data_url_of(bytes: &[u8]) -> Option<String> {
    let mime = if bytes.starts_with(&[0xFF, 0xD8]) {
        "image/jpeg"
    } else if bytes.starts_with(b"\x89PNG") {
        "image/png"
    } else {
        return None;
    };
    let encoded = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, bytes);
    Some(format!("data:{mime};base64,{encoded}"))
}

pub fn parse_data_url(value: &str) -> Option<(String, Vec<u8>)> {
    let rest = value.strip_prefix("data:")?;
    let (header, payload) = rest.split_once(',')?;
    if !header.ends_with(";base64") {
        return None;
    }
    let mime = header.trim_end_matches(";base64").to_string();
    if !mime.starts_with("image/") {
        return None;
    }
    let bytes = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, payload).ok()?;
    Some((mime, bytes))
}

fn extension_of(mime: &str) -> &'static str {
    if mime == "image/png" {
        "png"
    } else {
        "jpg"
    }
}

pub fn save(
    root: &Path,
    path: &str,
    size: Option<u64>,
    mtime_ms: Option<i64>,
    properties: Option<serde_json::Value>,
    annotations: Option<serde_json::Value>,
    thumbs: &[ThumbInput],
) -> Result<(), String> {
    if size.is_none() || mtime_ms.is_none() {
        return Err("нет метаданных файла книги".to_string());
    }
    let dir = book_dir(root, path);
    let previous = read_meta(root, path);
    let fresh = previous
        .as_ref()
        .is_some_and(|meta| is_fresh(meta, size, mtime_ms));
    let mut meta = if fresh {
        previous.unwrap_or_default()
    } else {
        ReaderCacheMeta::default()
    };
    meta.path = path.to_string();
    meta.size = size;
    meta.mtime_ms = mtime_ms;
    if properties.is_some() {
        meta.properties = properties;
    }
    if annotations.is_some() {
        meta.annotations = annotations;
    }
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    for thumb in thumbs {
        let Some((mime, bytes)) = parse_data_url(&thumb.data_url) else {
            continue;
        };
        let file = format!("t-{}.{}", thumb.page, extension_of(&mime));
        atomic_file::atomic_write(&dir.join(&file), &bytes).map_err(|error| error.to_string())?;
        meta.thumbs.insert(
            thumb.page,
            CachedThumb {
                page: thumb.page,
                file,
                width: thumb.width,
                height: thumb.height,
            },
        );
    }
    documents::write(&dir.join(META_FILE_NAME), &READER_CACHE, &meta)
}

pub fn forget(root: &Path, path: &str) -> Result<(), String> {
    let dir = book_dir(root, path);
    match std::fs::remove_dir_all(&dir) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

#[cfg(test)]
#[path = "reader_cache_tests.rs"]
mod tests;
