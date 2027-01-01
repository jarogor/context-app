use serde::{Deserialize, Serialize};

pub const DEFAULT_NOTE_COLOR: &str = "yellow";

pub const NOTE_COLORS: [&str; 5] = ["yellow", "green", "blue", "red", "purple"];

pub fn normalize_color(value: &str) -> String {
    let value = value.trim();
    if NOTE_COLORS.contains(&value) {
        value.to_string()
    } else {
        DEFAULT_NOTE_COLOR.to_string()
    }
}

fn default_color() -> String {
    DEFAULT_NOTE_COLOR.to_string()
}

pub const DEFAULT_NOTE_TYPE: &str = "quote";

pub const NOTE_TYPES: [&str; 3] = ["quote", "text", "shape"];

pub fn normalize_type(value: &str) -> String {
    let value = value.trim();
    if NOTE_TYPES.contains(&value) {
        value.to_string()
    } else {
        DEFAULT_NOTE_TYPE.to_string()
    }
}

fn default_type() -> String {
    DEFAULT_NOTE_TYPE.to_string()
}

pub const DEFAULT_SHAPE: &str = "line";

pub const SHAPE_KINDS: [&str; 3] = ["line", "rectangle", "ellipse"];

pub fn normalize_shape(value: &str) -> String {
    let value = value.trim();
    if SHAPE_KINDS.contains(&value) {
        value.to_string()
    } else {
        DEFAULT_SHAPE.to_string()
    }
}

fn default_shape() -> String {
    DEFAULT_SHAPE.to_string()
}

pub const DOCUMENT_FORMAT: &str = "context.notes-set";

pub const DOCUMENT_VERSION: u32 = 1;

pub const DOCUMENT_EXTENSION: &str = ".notes.json";

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct BookRef {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub title: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct PortableSet {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub created_at_millis: i64,
    #[serde(default)]
    pub notes: Vec<Note>,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct PortableDocument {
    pub book: BookRef,
    pub set: PortableSet,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    #[serde(rename = "type", default = "default_type")]
    pub note_type: String,
    #[serde(default)]
    pub anchor: String,
    #[serde(default)]
    pub quote: String,
    #[serde(default)]
    pub chapter: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub comment: String,
    #[serde(default = "default_color")]
    pub color: String,
    #[serde(default)]
    pub percent: Option<f64>,
    #[serde(default)]
    pub page: Option<u32>,
    #[serde(default)]
    pub text: String,
    #[serde(default = "default_shape")]
    pub shape: String,
    #[serde(default)]
    pub geometry: String,
    #[serde(default)]
    pub created_at_millis: i64,
    #[serde(default)]
    pub updated_at_millis: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NoteSet {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub book_key: String,
    #[serde(default)]
    pub book_title: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub created_at_millis: i64,
    #[serde(default)]
    pub notes: Vec<Note>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct NoteInput {
    #[serde(rename = "type", default)]
    pub note_type: Option<String>,
    #[serde(default)]
    pub anchor: String,
    #[serde(default)]
    pub quote: String,
    #[serde(default)]
    pub chapter: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub comment: String,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub percent: Option<f64>,
    #[serde(default)]
    pub page: Option<u32>,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub shape: Option<String>,
    #[serde(default)]
    pub geometry: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct NotePatch {
    #[serde(rename = "type", default)]
    pub note_type: Option<String>,
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub quote: Option<String>,
    #[serde(default)]
    pub anchor: Option<String>,
    #[serde(default)]
    pub chapter: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub comment: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub percent: Option<f64>,
    #[serde(default)]
    pub page: Option<u32>,
    #[serde(default)]
    pub shape: Option<String>,
    #[serde(default)]
    pub geometry: Option<String>,
}

#[cfg(test)]
#[path = "models_tests.rs"]
mod tests;
