use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::documents::{self, BOOK_PROPERTIES};

const FILE_NAME: &str = "book-properties.json";

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct BookPropertyEntry {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub authors: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub language: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub published: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub publisher: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub identifier: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at_millis: Option<i64>,
}

impl BookPropertyEntry {
    pub fn is_empty(&self) -> bool {
        self.title.is_none()
            && self.authors.is_empty()
            && self.language.is_none()
            && self.published.is_none()
            && self.publisher.is_none()
            && self.identifier.is_none()
            && self.description.is_none()
            && self.tags.is_empty()
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct BookProperties {
    #[serde(default)]
    pub books: BTreeMap<String, BookPropertyEntry>,
}

impl BookProperties {
    pub fn load(root: &Path) -> Self {
        documents::read_or_default(&file_path(root), &BOOK_PROPERTIES).unwrap_or_default()
    }

    pub fn save(&self, root: &Path) -> Result<(), String> {
        documents::write(&file_path(root), &BOOK_PROPERTIES, self)
    }

    pub fn entry(&self, path: &str) -> Option<&BookPropertyEntry> {
        self.books.get(path)
    }

    pub fn set(&mut self, path: &str, entry: BookPropertyEntry) {
        if entry.is_empty() {
            self.books.remove(path);
        } else {
            self.books.insert(path.to_string(), entry);
        }
    }
}

fn file_path(root: &Path) -> PathBuf {
    root.join(FILE_NAME)
}

#[cfg(test)]
#[path = "book_properties_tests.rs"]
mod tests;
