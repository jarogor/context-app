use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

use crate::models::{normalize_color, normalize_shape, normalize_type, Note, NoteSet};

#[cfg(test)]
use crate::models::{NoteInput, NotePatch};

mod operations;

pub(crate) const STATE_FORMAT: &str = "context.notes-state";

pub(crate) const STATE_VERSION: u32 = 1;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NotesState {
    #[serde(default)]
    format: String,
    #[serde(default)]
    version: u32,
    #[serde(default)]
    sets: Vec<NoteSet>,
    #[serde(default)]
    active: BTreeMap<String, String>,
    #[serde(skip)]
    normalized: bool,
}

impl NotesState {
    pub fn new() -> Self {
        Self {
            format: STATE_FORMAT.to_string(),
            version: STATE_VERSION,
            sets: Vec::new(),
            active: BTreeMap::new(),
            normalized: false,
        }
    }

    pub fn normalized(mut self) -> Self {
        if self.normalized {
            return self;
        }
        self.format = STATE_FORMAT.to_string();
        if self.version == 0 {
            self.version = STATE_VERSION;
        }
        self.sets = self.sets.into_iter().filter_map(normalize_set).collect();
        let existing: BTreeMap<&str, &str> = self
            .sets
            .iter()
            .map(|set| (set.id.as_str(), set.book_key.as_str()))
            .collect();
        self.active = self
            .active
            .into_iter()
            .filter_map(|(book_key, set_id)| {
                let book_key = book_key.trim().to_string();
                let set_id = set_id.trim().to_string();
                if book_key.is_empty() || set_id.is_empty() {
                    return None;
                }
                let matches = existing
                    .get(set_id.as_str())
                    .is_some_and(|owner| *owner == book_key);
                matches.then_some((book_key, set_id))
            })
            .collect();
        self.normalized = true;
        self
    }

    #[cfg(test)]
    pub(crate) fn sets(&self) -> &[NoteSet] {
        &self.sets
    }

    #[cfg(test)]
    pub(crate) fn version(&self) -> u32 {
        self.version
    }

    pub fn list_for_book(&self, book_key: &str) -> Vec<serde_json::Value> {
        self.sets
            .iter()
            .filter(|set| set.book_key == book_key)
            .map(|set| {
                serde_json::json!({
                    "id": set.id,
                    "book_key": set.book_key,
                    "book_title": set.book_title,
                    "name": set.name,
                    "created_at_millis": set.created_at_millis,
                    "note_count": set.notes.len(),
                })
            })
            .collect()
    }

    pub fn list_all(&self) -> &[NoteSet] {
        &self.sets
    }

    pub fn active_for_book(&self, book_key: &str) -> Option<&str> {
        self.active.get(book_key).map(String::as_str)
    }

    pub fn set_active(&mut self, book_key: &str, set_id: &str) -> Result<(), String> {
        let belongs = self
            .sets
            .iter()
            .any(|set| set.id == set_id && set.book_key == book_key);
        if !belongs {
            return Err(format!("набор {set_id} не принадлежит книге {book_key}"));
        }
        self.active.insert(book_key.to_string(), set_id.to_string());
        Ok(())
    }

    pub fn find(&self, set_id: &str) -> Option<&NoteSet> {
        self.sets.iter().find(|set| set.id == set_id)
    }
}

fn normalize_set(set: NoteSet) -> Option<NoteSet> {
    let id = set.id.trim().to_string();
    if id.is_empty() {
        return None;
    }
    let notes = set.notes.into_iter().filter_map(normalize_note).collect();
    Some(NoteSet {
        id,
        book_key: set.book_key.trim().to_string(),
        book_title: set.book_title.trim().to_string(),
        name: set.name.trim().to_string(),
        created_at_millis: set.created_at_millis.max(0),
        notes,
    })
}

fn normalize_note(note: Note) -> Option<Note> {
    let id = note.id.trim().to_string();
    if id.is_empty() {
        return None;
    }
    Some(Note {
        id,
        note_type: normalize_type(&note.note_type),
        anchor: note.anchor,
        quote: note.quote,
        chapter: note.chapter,
        title: note.title,
        comment: note.comment,
        color: normalize_color(&note.color),
        percent: note.percent.filter(|value| value.is_finite()),
        page: note.page,
        text: note.text,
        shape: normalize_shape(&note.shape),
        geometry: note.geometry,
        created_at_millis: note.created_at_millis.max(0),
        updated_at_millis: note.updated_at_millis.max(0),
    })
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
