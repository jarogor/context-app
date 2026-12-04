//! Подборки книг: именованные наборы, собранные пользователем.
//!
//! Подборка принадлежит приложению, а не источнику: она переживает пересборку
//! индекса и смену библиотеки. Книги адресуются абсолютным путём файла — тем же,
//! что у вкладок и заметок, поэтому подборку можно открыть в любом проекте.
//!
//! Хранение — отдельный документ `collections.json`: подборки не меняются при
//! редактировании свойств книги, и держать их в одном файле с правками значило
//! бы пересобирать весь список при каждом перетаскивании книги.

use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::documents::{self, COLLECTIONS};

/// Имя файла подборок в служебном каталоге приложения.
const FILE_NAME: &str = "collections.json";

/// Подборка книг.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Collection {
    /// Идентификатор подборки.
    pub id: String,
    /// Название подборки.
    pub name: String,
    /// Когда подборка создана (Unix, мс).
    pub created_at_millis: u64,
    /// Абсолютные пути книг в порядке добавления.
    pub books: Vec<String>,
}

/// Содержимое файла подборок.
#[derive(Debug, Default, Serialize, Deserialize)]
struct CollectionsFile {
    /// Подборки в порядке создания.
    #[serde(default)]
    collections: Vec<Collection>,
}

/// Подборки приложения: чтение, запись и правка.
#[derive(Debug, Default)]
pub struct Collections {
    /// Подборки в порядке создания.
    pub collections: Vec<Collection>,
}

impl Collections {
    /// Загрузка подборок; отсутствующий или битый файл — пустой список.
    pub fn load(root: &Path) -> Self {
        let file: CollectionsFile =
            documents::read_or_default(&path(root), &COLLECTIONS).unwrap_or_default();
        Self {
            collections: file.collections,
        }
    }

    /// Запись подборок с проверкой схемы.
    pub fn save(&self, root: &Path) -> Result<(), String> {
        let file = CollectionsFile {
            collections: self.collections.clone(),
        };
        documents::write(&path(root), &COLLECTIONS, &file)
    }
}

/// Путь файла подборок.
fn path(root: &Path) -> PathBuf {
    root.join(FILE_NAME)
}

/// Счётчик для уникальности идентификаторов в пределах сеанса.
static SEQUENCE: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Новый идентификатор подборки.
///
/// Время в миллисекундах не уникально: две подборки, созданные подряд, получают
/// одно и то же значение. Счётчик разводит их в пределах сеанса.
pub fn new_collection_id() -> String {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default();
    let sequence = SEQUENCE.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    format!("collection-{millis}-{sequence}")
}

#[cfg(test)]
#[path = "collections_tests.rs"]
mod tests;
