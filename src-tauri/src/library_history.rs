use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::documents::{self, LIBRARY_HISTORY};
use crate::plugin::SourceProvider;

const HISTORY_FILE_NAME: &str = "library-history.json";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct LibraryAppearance {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
}

impl LibraryAppearance {
    pub fn is_empty(&self) -> bool {
        self.name.is_none()
            && self.description.is_none()
            && self.icon.is_none()
            && self.color.is_none()
    }

    fn cleaned(self) -> Self {
        Self {
            name: optional_text(self.name),
            description: optional_text(self.description),
            icon: optional_text(self.icon),
            color: optional_text(self.color),
        }
    }
}

fn optional_text(value: Option<String>) -> Option<String> {
    value
        .map(|text| text.trim().to_string())
        .filter(|text| !text.is_empty())
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HistoryRecord {
    pub path: String,
    pub provider: String,
    pub added_at_millis: u64,
    #[serde(flatten)]
    pub appearance: LibraryAppearance,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct HistoryFile {
    #[serde(default)]
    entries: Vec<HistoryRecord>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct HistoryEntry {
    pub path: String,
    pub provider: String,
    pub provider_name: String,
    pub added_at_millis: u64,
    pub available: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub book_count: Option<u64>,
    #[serde(flatten)]
    pub appearance: LibraryAppearance,
}

pub fn index_book_count(root: &Path, provider: &str, library_path: &str) -> Option<u64> {
    let identity = crate::library_identity::identify(Path::new(library_path));
    let database = root
        .join(provider)
        .join(identity.key())
        .join("index.sqlite");
    if !database.is_file() {
        return None;
    }
    let connection = rusqlite::Connection::open_with_flags(
        &database,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
    )
    .ok()?;
    let count: i64 = connection
        .query_row("SELECT COUNT(*) FROM books", [], |row| row.get(0))
        .ok()?;
    u64::try_from(count).ok()
}

pub fn list(
    root: &Path,
    available: &[SourceProvider],
    disabled: &[String],
) -> Result<Vec<HistoryEntry>, String> {
    let file = load(root)?;
    Ok(file
        .entries
        .into_iter()
        .filter_map(|record| {
            let provider = available.iter().find(|item| item.id == record.provider)?;
            if disabled.iter().any(|id| id == &record.provider) {
                return None;
            }
            let book_count = index_book_count(root, &record.provider, &record.path);
            Some(HistoryEntry {
                available: Path::new(&record.path).is_dir(),
                path: record.path,
                provider: record.provider,
                provider_name: provider.name.clone(),
                added_at_millis: record.added_at_millis,
                book_count,
                appearance: record.appearance,
            })
        })
        .collect())
}

pub fn remember(root: &Path, path: &str, provider: &str) -> Result<(), String> {
    let mut file = load(root)?;
    let appearance = file
        .entries
        .iter()
        .find(|record| record.path == path)
        .map(|record| record.appearance.clone())
        .unwrap_or_default();
    file.entries.retain(|record| record.path != path);
    file.entries.insert(
        0,
        HistoryRecord {
            path: path.to_string(),
            provider: provider.to_string(),
            added_at_millis: now_millis(),
            appearance,
        },
    );
    save(root, &file)
}

pub fn set_appearance(
    root: &Path,
    path: &str,
    appearance: LibraryAppearance,
) -> Result<bool, String> {
    let mut file = load(root)?;
    let Some(record) = file.entries.iter_mut().find(|record| record.path == path) else {
        return Ok(false);
    };
    record.appearance = appearance.cleaned();
    save(root, &file)?;
    Ok(true)
}

pub fn forget(root: &Path, path: &str) -> Result<(), String> {
    let mut file = load(root)?;
    file.entries.retain(|record| record.path != path);
    save(root, &file)
}

fn history_path(root: &Path) -> PathBuf {
    root.join(HISTORY_FILE_NAME)
}

fn load(root: &Path) -> Result<HistoryFile, String> {
    documents::read_or_default(&history_path(root), &LIBRARY_HISTORY)
}

fn save(root: &Path, file: &HistoryFile) -> Result<(), String> {
    documents::write(&history_path(root), &LIBRARY_HISTORY, file)
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

#[cfg(test)]
#[path = "library_history_tests.rs"]
mod tests;
