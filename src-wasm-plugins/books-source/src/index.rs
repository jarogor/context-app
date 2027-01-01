use std::collections::{HashMap, HashSet};

use serde::Deserialize;

use source_index::index::{
    delete_book, delete_cover, emit_progress, ensure_schema, load_books, load_covered_ids,
    load_covers as load_cover_rows, progress_stride, read_revision, store_cover, upsert_book,
    write_revision, BookRecord, CATALOG_MIGRATIONS,
};
use source_protocol::fs::Fs;
use source_protocol::models::{ExternalBook, SourceCatalog, SOURCE_PROTOCOL_VERSION};

use super::models::FileListing;
use super::scanner;

const LEGACY_STATE_KEY: &str = "library-state.json";

#[derive(Deserialize)]
struct ChangeRow {
    id: String,
    size: Option<i64>,
    mtime_ms: Option<i64>,
}

fn log_step(_fs: &impl Fs, message: &str, details: serde_json::Value) {
    #[cfg(target_arch = "wasm32")]
    source_protocol::host::emit_log("debug", message, details);
    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = (message, details);
    }
}

pub(crate) fn sync(fs: &impl Fs) -> Result<SourceCatalog, String> {
    ensure_schema(fs, CATALOG_MIGRATIONS, LEGACY_STATE_KEY)
        .map_err(|error| format!("схема индекса: {error}"))?;
    let existing = load_rows(fs).map_err(|error| format!("текущий индекс: {error}"))?;
    let listing = scanner::list_files(fs).map_err(|error| format!("обход директории: {error}"))?;
    log_step(
        fs,
        "Каталог прочитан",
        serde_json::json!({
            "files": listing.len(),
            "indexed": existing.len(),
        }),
    );
    let mut present = HashSet::new();
    let mut pending: Vec<&FileListing> = Vec::new();
    for file in &listing {
        present.insert(file.path.clone());
        let matches = file.size.is_some()
            && file.mtime_ms.is_some()
            && existing.get(&file.path).is_some_and(|row| {
                row.size == file.size.map(|value| value as i64) && row.mtime_ms == file.mtime_ms
            });
        if !matches {
            pending.push(file);
        }
    }
    let mut changed = !pending.is_empty();
    for id in existing.keys() {
        if !present.contains(id) {
            delete_book(fs, id)?;
            delete_cover(fs, id)?;
            changed = true;
        }
    }
    let total = pending.len();
    log_step(
        fs,
        "Файлы к разбору",
        serde_json::json!({ "pending": total, "removed": listing.len() - present.len() }),
    );
    emit_progress(fs, 0, total);
    let stride = progress_stride(total);
    for (index, file) in pending.iter().enumerate() {
        let (book, cover) = scanner::read_book(fs, &file.path, file.size);
        log_step(
            fs,
            "Разбор книги",
            serde_json::json!({
                "path": file.path,
                "format": file.format,
                "title": book.title,
                "authors": book.authors.len(),
                "cover": cover.is_some(),
            }),
        );
        if let Err(error) = write_book(
            fs,
            &book,
            file.size.map(|value| value as i64),
            file.mtime_ms,
        ) {
            log_step(
                fs,
                "Книга пропущена",
                serde_json::json!({ "path": file.path, "error": error }),
            );
            continue;
        }
        if let Err(error) = store_cover(fs, &book.id, cover.as_ref(), file.mtime_ms) {
            log_step(
                fs,
                "Обложка пропущена",
                serde_json::json!({ "path": file.path, "error": error }),
            );
        }
        let done = index + 1;
        if done % stride == 0 || done == total {
            emit_progress(fs, done, total);
        }
    }
    let mut revision = read_revision(fs)?;
    if changed || revision == 0 {
        revision += 1;
        write_revision(fs, revision)?;
    }
    Ok(SourceCatalog {
        protocol_version: SOURCE_PROTOCOL_VERSION,
        revision: revision.max(0) as u64,
        books: catalog_books(fs)?,
    })
}

pub(crate) fn load_catalog(fs: &impl Fs) -> Result<SourceCatalog, String> {
    ensure_schema(fs, CATALOG_MIGRATIONS, LEGACY_STATE_KEY)?;
    let revision = read_revision(fs)?;
    Ok(SourceCatalog {
        protocol_version: SOURCE_PROTOCOL_VERSION,
        revision: revision.max(0) as u64,
        books: catalog_books(fs)?,
    })
}

pub(crate) fn write_catalog(fs: &impl Fs, books: &[ExternalBook]) -> Result<u64, String> {
    ensure_schema(fs, CATALOG_MIGRATIONS, LEGACY_STATE_KEY)?;
    fs.sql_execute("DELETE FROM books; DELETE FROM covers;", "[]")?;
    for book in books {
        write_book(fs, book, None, None)?;
    }
    let revision = read_revision(fs)?.saturating_add(1).max(1);
    write_revision(fs, revision)?;
    Ok(revision as u64)
}

pub(crate) fn load_cover(fs: &impl Fs, id: &str) -> Result<Option<(String, String)>, String> {
    ensure_schema(fs, CATALOG_MIGRATIONS, LEGACY_STATE_KEY)?;
    source_index::index::load_cover(fs, id)
}

fn load_rows(fs: &impl Fs) -> Result<HashMap<String, ChangeRow>, String> {
    let raw = fs.sql_query("SELECT id, size, mtime_ms FROM books", "[]")?;
    let rows: Vec<ChangeRow> = serde_json::from_str(&raw).map_err(|error| error.to_string())?;
    Ok(rows.into_iter().map(|row| (row.id.clone(), row)).collect())
}

fn catalog_books(fs: &impl Fs) -> Result<Vec<ExternalBook>, String> {
    let covered = load_covered_ids(fs)?;
    load_books(fs)?
        .into_iter()
        .map(|record| record_to_book(record, &covered))
        .collect()
}

pub(crate) fn covers(fs: &impl Fs, ids: &[String]) -> Result<serde_json::Value, String> {
    ensure_schema(fs, CATALOG_MIGRATIONS, LEGACY_STATE_KEY)?;
    let covers = load_cover_rows(fs, ids)?;
    let mut result = serde_json::Map::new();
    for id in ids {
        let value = match covers.get(id) {
            Some(cover) => serde_json::json!({ "data": cover.data, "format": cover.format }),
            None => serde_json::Value::Null,
        };
        result.insert(id.clone(), value);
    }
    Ok(serde_json::Value::Object(result))
}

fn record_to_book(
    record: BookRecord,
    covered: &std::collections::HashSet<String>,
) -> Result<ExternalBook, String> {
    let has_cover = Some(covered.contains(&record.id));
    Ok(ExternalBook {
        has_cover,
        id: record.id.clone(),
        title: record.title,
        authors: serde_json::from_str(&record.authors).unwrap_or_default(),
        tags: serde_json::from_str(&record.tags).unwrap_or_default(),
        files: serde_json::from_str(&record.files).unwrap_or_default(),
        language: record.language,
        published: record.published,
        publisher: record.publisher,
        description: record.description,
        identifier: record.identifier,
        size: record.size.map(|value| value as u64),
        added_at_ms: record.added_at_ms,
    })
}

fn write_book(
    fs: &impl Fs,
    book: &ExternalBook,
    size: Option<i64>,
    mtime_ms: Option<i64>,
) -> Result<(), String> {
    let record = BookRecord {
        id: book.id.clone(),
        title: book.title.clone(),
        authors: serde_json::to_string(&book.authors).map_err(|error| error.to_string())?,
        tags: serde_json::to_string(&book.tags).map_err(|error| error.to_string())?,
        files: serde_json::to_string(&book.files).map_err(|error| error.to_string())?,
        format: book
            .files
            .first()
            .map(|file| file.format.clone())
            .unwrap_or_default(),
        size: size.or(book.size.map(|value| value as i64)),
        mtime_ms,
        added_at_ms: book.added_at_ms.or_else(|| fs.now_millis()),
        language: book.language.clone(),
        published: book.published.clone(),
        publisher: book.publisher.clone(),
        description: book.description.clone(),
        identifier: book.identifier.clone(),
        signature: None,
    };
    upsert_book(fs, &record)
}

#[cfg(test)]
#[path = "index_tests.rs"]
mod tests;
