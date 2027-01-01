use crate::models::{
    NoteSet, PortableDocument, PortableSet, DOCUMENT_EXTENSION, DOCUMENT_FORMAT, DOCUMENT_VERSION,
};

const FILE_NAME_LIMIT: usize = 60;

pub fn export_file_name(name: &str) -> String {
    let mut stem = String::new();
    let mut previous_dash = false;
    for symbol in name.trim().chars().take(FILE_NAME_LIMIT) {
        if symbol.is_alphanumeric() {
            stem.push(symbol);
            previous_dash = false;
        } else if !previous_dash && !stem.is_empty() {
            stem.push('-');
            previous_dash = true;
        }
    }
    let stem = stem.trim_matches('-');
    if stem.is_empty() {
        format!("notes{DOCUMENT_EXTENSION}")
    } else {
        format!("{stem}{DOCUMENT_EXTENSION}")
    }
}

pub fn document(set: &NoteSet, book_name: &str, exported_at_millis: i64) -> Result<String, String> {
    let value = serde_json::json!({
        "format": DOCUMENT_FORMAT,
        "version": DOCUMENT_VERSION,
        "exported_at_millis": exported_at_millis,
        "book": {
            "name": book_name.trim(),
            "title": set.book_title.trim(),
        },
        "set": {
            "name": set.name,
            "created_at_millis": set.created_at_millis,
            "notes": set.notes,
        },
    });
    serde_json::to_string_pretty(&value)
        .map_err(|error| format!("набор заметок не удалось выгрузить: {error}"))
}

pub fn parse_document(text: &str) -> Result<PortableDocument, String> {
    let text = text.trim_start_matches('\u{feff}').trim();
    if text.is_empty() {
        return Err("файл набора заметок пуст".to_string());
    }
    let value: serde_json::Value = serde_json::from_str(text)
        .map_err(|error| format!("файл набора заметок не читается: {error}"))?;
    if let Some(format) = value.get("format").and_then(serde_json::Value::as_str) {
        if format != DOCUMENT_FORMAT {
            return Err(format!("это не файл набора заметок: {format}"));
        }
    }
    if let Some(version) = value.get("version").and_then(serde_json::Value::as_u64) {
        if version > u64::from(DOCUMENT_VERSION) {
            return Err("файл набора заметок создан более новой версией приложения".to_string());
        }
    }
    let book = value
        .get("book")
        .cloned()
        .map(serde_json::from_value)
        .transpose()
        .map_err(|error| format!("описание книги в файле не читается: {error}"))?
        .unwrap_or_default();
    let set_value = value.get("set").cloned().unwrap_or_else(|| value.clone());
    let set: PortableSet = serde_json::from_value(set_value)
        .map_err(|error| format!("файл набора заметок не читается: {error}"))?;
    Ok(PortableDocument { book, set })
}

#[cfg(test)]
#[path = "portable_tests.rs"]
mod tests;
