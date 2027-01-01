pub mod models;
pub mod portable;
pub mod store;

#[cfg(target_arch = "wasm32")]
mod wasm;

use serde_json::json;
use std::sync::atomic::{AtomicU32, Ordering};

use host_sdk::state;
use host_sdk::{Host, Request};

use crate::models::{NoteInput, NotePatch, NoteSet};
use crate::store::NotesState;

const STATE_KEY: &str = "notes.json";

const SET_ID_PREFIX: &str = "ns";

const NOTE_ID_PREFIX: &str = "note";

static SEQUENCE: AtomicU32 = AtomicU32::new(0);

pub fn handle(host: &impl Host, input: &str) -> Result<String, String> {
    let request = Request::parse(input)?;
    match request.action.as_str() {
        "list_sets" => list_sets(host, &request.payload),
        "list_all_sets" => list_all_sets(host, &request.payload),
        "get_set" => get_set(host, &request.payload),
        "create_set" => create_set(host, &request.payload),
        "rename_set" => rename_set(host, &request.payload),
        "delete_set" => delete_set(host, &request.payload),
        "set_active" => set_active(host, &request.payload),
        "add_note" => add_note(host, &request.payload),
        "update_note" => update_note(host, &request.payload),
        "delete_note" => delete_note(host, &request.payload),
        "export_set" => export_set(host, &request.payload),
        "inspect_import" => inspect_import(host, &request.payload),
        "import_set" => import_set(host, &request.payload),
        "bind_set" => bind_set(host, &request.payload),
        other => Err(format!("неизвестное действие плагина заметок: {other}")),
    }
}

fn list_sets(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let book_key = string_field(payload, "book_key");
    let state = load(host)?;
    let active = state.active_for_book(&book_key).map(str::to_string);
    Ok(json!({ "sets": state.list_for_book(&book_key), "active_set_id": active }).to_string())
}

fn list_all_sets(host: &impl Host, _payload: &serde_json::Value) -> Result<String, String> {
    let state = load(host)?;
    Ok(json!({ "sets": state.list_all() }).to_string())
}

fn get_set(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let set_id = set_id(payload);
    let state = load(host)?;
    let set = state
        .find(&set_id)
        .ok_or_else(|| format!("неизвестный набор заметок: {set_id}"))?
        .clone();
    Ok(set_response(&set))
}

fn create_set(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let book_key = string_field(payload, "book_key");
    let book_title = string_field(payload, "book_title");
    let name = string_field(payload, "name");
    let now = host.now_millis();
    let id = new_id(SET_ID_PREFIX, now);
    let mut state = load(host)?;
    let set = state.create_set(&book_key, &book_title, &name, &id, now)?;
    save(host, &state)?;
    emit_changed(host, &set.book_key, &set.id)?;
    Ok(set_response(&set))
}

fn rename_set(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let set_id = set_id(payload);
    let name = string_field(payload, "name");
    let mut state = load(host)?;
    let set = state.rename_set(&set_id, &name)?;
    save(host, &state)?;
    emit_changed(host, &set.book_key, &set.id)?;
    Ok(set_response(&set))
}

fn delete_set(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let set_id = set_id(payload);
    let mut state = load(host)?;
    let book_key = state
        .find(&set_id)
        .map(|set| set.book_key.clone())
        .ok_or_else(|| format!("неизвестный набор заметок: {set_id}"))?;
    state.delete_set(&set_id)?;
    save(host, &state)?;
    emit_changed(host, &book_key, &set_id)?;
    Ok(json!({ "ok": true }).to_string())
}

fn set_active(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let book_key = string_field(payload, "book_key");
    let set_id = set_id(payload);
    let mut state = load(host)?;
    state.set_active(&book_key, &set_id)?;
    save(host, &state)?;
    Ok(json!({ "ok": true }).to_string())
}

fn add_note(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let set_id = set_id(payload);
    let input: NoteInput = payload
        .get("note")
        .cloned()
        .map(serde_json::from_value)
        .transpose()
        .map_err(|error| format!("некорректная заметка: {error}"))?
        .unwrap_or_default();
    let now = host.now_millis();
    let note_id = new_id(NOTE_ID_PREFIX, now);
    let mut state = load(host)?;
    let note = state.add_note(&set_id, input, &note_id, now)?;
    save(host, &state)?;
    let set = current_set(&state, &set_id)?;
    emit_changed(host, &set.book_key, &set_id)?;
    Ok(json!({ "note": note, "set": set }).to_string())
}

fn update_note(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let set_id = set_id(payload);
    let note_id = string_field(payload, "note_id");
    let patch: NotePatch = payload
        .get("patch")
        .cloned()
        .map(serde_json::from_value)
        .transpose()
        .map_err(|error| format!("некорректное изменение заметки: {error}"))?
        .unwrap_or_default();
    let now = host.now_millis();
    let mut state = load(host)?;
    let note = state.update_note(&set_id, &note_id, patch, now)?;
    save(host, &state)?;
    let set = current_set(&state, &set_id)?;
    emit_changed(host, &set.book_key, &set_id)?;
    Ok(json!({ "note": note, "set": set }).to_string())
}

fn delete_note(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let set_id = set_id(payload);
    let note_id = string_field(payload, "note_id");
    let mut state = load(host)?;
    state.delete_note(&set_id, &note_id)?;
    save(host, &state)?;
    let set = current_set(&state, &set_id)?;
    emit_changed(host, &set.book_key, &set_id)?;
    Ok(json!({ "set": set }).to_string())
}

fn export_set(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let set_id = set_id(payload);
    let state = load(host)?;
    let set = state
        .find(&set_id)
        .ok_or_else(|| format!("неизвестный набор заметок: {set_id}"))?;
    let document = portable::document(set, &string_field(payload, "book_name"), host.now_millis())?;
    Ok(json!({
        "file_name": portable::export_file_name(&set.name),
        "document": document,
    })
    .to_string())
}

fn inspect_import(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let document = read_document(host, payload)?;
    Ok(json!({
        "set": {
            "name": document.set.name,
            "note_count": document.set.notes.len(),
        },
        "book": document.book,
    })
    .to_string())
}

fn import_set(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let document = read_document(host, payload)?;
    let book_key = string_field(payload, "book_key");
    let book_title = {
        let chosen = string_field(payload, "book_title");
        if !chosen.trim().is_empty() {
            chosen
        } else if !document.book.title.trim().is_empty() {
            document.book.title.clone()
        } else {
            document.book.name.clone()
        }
    };
    let now = host.now_millis();
    let set_id = new_id(SET_ID_PREFIX, now);
    let note_ids: Vec<String> = (0..document.set.notes.len())
        .map(|_| new_id(NOTE_ID_PREFIX, now))
        .collect();
    let mut state = load(host)?;
    let set = state.import_set(
        document.set,
        &book_key,
        &book_title,
        &set_id,
        &note_ids,
        now,
    )?;
    save(host, &state)?;
    emit_changed(host, &set.book_key, &set.id)?;
    Ok(json!({ "set": set }).to_string())
}

fn bind_set(host: &impl Host, payload: &serde_json::Value) -> Result<String, String> {
    let set_id = set_id(payload);
    let book_key = string_field(payload, "book_key");
    let book_title = string_field(payload, "book_title");
    let mut state = load(host)?;
    let set = state.bind_set(&set_id, &book_key, &book_title)?;
    save(host, &state)?;
    emit_changed(host, &set.book_key, &set.id)?;
    Ok(json!({ "set": set }).to_string())
}

fn read_document(
    host: &impl Host,
    payload: &serde_json::Value,
) -> Result<crate::models::PortableDocument, String> {
    let path = string_field(payload, "path");
    if path.trim().is_empty() {
        return Err("не указан файл импорта".to_string());
    }
    let bytes = host.import_read_bytes(path.trim())?;
    let text =
        String::from_utf8(bytes).map_err(|_| "файл набора заметок не читается".to_string())?;
    portable::parse_document(&text)
}

fn current_set(state: &NotesState, set_id: &str) -> Result<NoteSet, String> {
    state
        .find(set_id)
        .cloned()
        .ok_or_else(|| format!("неизвестный набор заметок: {set_id}"))
}

fn set_response(set: &NoteSet) -> String {
    json!({ "set": set }).to_string()
}

fn emit_changed(host: &impl Host, book_key: &str, set_id: &str) -> Result<(), String> {
    let payload = json!({ "book_key": book_key, "set_id": set_id }).to_string();
    host.emit_event("notes:changed", &payload)
}

fn new_id(prefix: &str, now_millis: i64) -> String {
    let sequence = SEQUENCE.fetch_add(1, Ordering::Relaxed);
    format!("{prefix}-{:x}-{:x}", now_millis.max(0) as u64, sequence)
}

fn set_id(payload: &serde_json::Value) -> String {
    string_field(payload, "set_id")
}

fn string_field(payload: &serde_json::Value, key: &str) -> String {
    payload
        .get(key)
        .and_then(|value| value.as_str())
        .unwrap_or_default()
        .to_string()
}

fn load(host: &impl Host) -> Result<NotesState, String> {
    Ok(state::load::<NotesState>(host, STATE_KEY)?.normalized())
}

fn save(host: &impl Host, state: &NotesState) -> Result<(), String> {
    state::save(host, STATE_KEY, state)
}

#[cfg(test)]
#[path = "lib_tests.rs"]
mod tests;
