pub mod fb2;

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
    if format != "fb2" {
        return Err(format!("плагин FB2 не читает формат: {format}"));
    }
    let metadata = fb2::extract(bytes);
    let chapters = fb2::chapters(bytes)?;
    if chapters.is_empty() {
        return Err("в FB2 нет читаемых глав".to_string());
    }
    serde_json::to_string(&json!({
        "title": metadata.title,
        "authors": metadata.authors,
        "chapters": chapters,
    }))
    .map_err(|error| error.to_string())
}
