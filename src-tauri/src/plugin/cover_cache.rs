use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::documents::{self, COVER_CACHE};

const COVER_CACHE_FILE_NAME: &str = "cover-cache.json";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CoverData {
    pub format: String,
    pub data: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CoverEntry {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mtime_ms: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cover: Option<CoverData>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct CoverCache {
    #[serde(default)]
    pub covers: BTreeMap<String, CoverEntry>,
}

impl CoverCache {
    pub fn load(root: &Path) -> Self {
        documents::read_or_default(&cover_cache_path(root), &COVER_CACHE).unwrap_or_default()
    }

    pub fn save(&self, root: &Path) -> Result<(), String> {
        documents::write(&cover_cache_path(root), &COVER_CACHE, self)
    }

    pub fn fresh(
        &self,
        path: &str,
        size: Option<u64>,
        mtime_ms: Option<i64>,
    ) -> Option<&CoverEntry> {
        let (Some(size), Some(mtime_ms)) = (size, mtime_ms) else {
            return None;
        };
        let entry = self.covers.get(path)?;
        if entry.size == Some(size) && entry.mtime_ms == Some(mtime_ms) {
            Some(entry)
        } else {
            None
        }
    }

    pub fn store(
        &mut self,
        path: &str,
        size: Option<u64>,
        mtime_ms: Option<i64>,
        cover: Option<CoverData>,
    ) {
        if size.is_none() || mtime_ms.is_none() {
            return;
        }
        self.covers.insert(
            path.to_string(),
            CoverEntry {
                size,
                mtime_ms,
                cover,
            },
        );
    }
}

fn cover_cache_path(root: &Path) -> PathBuf {
    root.join(COVER_CACHE_FILE_NAME)
}

#[cfg(test)]
#[path = "cover_cache_tests.rs"]
mod tests;
