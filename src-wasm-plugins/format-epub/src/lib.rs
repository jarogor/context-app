pub mod epub;

#[cfg(target_arch = "wasm32")]
mod wasm;

use serde_json::json;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct Chapter {
    pub title: Option<String>,
    pub html: String,
}

pub fn handle(action: &str, path: &str, bytes: &[u8]) -> Result<String, String> {
    match action {
        "content" => content(path, bytes),
        other => Err(format!("неизвестное действие плагина формата: {other}")),
    }
}

fn content(path: &str, bytes: &[u8]) -> Result<String, String> {
    let format = std::path::Path::new(path)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    if format != "epub" {
        return Err(format!("плагин EPUB не читает формат: {format}"));
    }
    let metadata = epub::extract(bytes)?;
    let chapters: Vec<Chapter> = epub::read_epub_chapters(bytes)
        .map_err(|error| error.to_string())?
        .into_iter()
        .map(|chapter| Chapter {
            title: chapter.title,
            html: chapter.html,
        })
        .collect();
    if chapters.is_empty() {
        return Err("в EPUB нет читаемых глав".to_string());
    }
    serde_json::to_string(&json!({
        "title": metadata.title.unwrap_or_default(),
        "authors": metadata.authors,
        "chapters": chapters,
    }))
    .map_err(|error| error.to_string())
}
