//! Подборки книг: чтение, создание, правка и удаление.

use std::sync::Mutex;

use serde_json::{json, Value};
use tauri::State;

use crate::collections::{self, Collection, Collections};
use crate::plugin::AppState;

/// Чтение всех подборок.
#[tauri::command]
pub async fn collections_list(state: State<'_, Mutex<AppState>>) -> Result<Value, String> {
    let root = app_state_root(&state)?;
    let store = Collections::load(&root);
    Ok(json!({ "collections": store.collections }))
}

/// Создание подборки с указанным именем; возвращает её.
#[tauri::command]
pub async fn collections_create(
    state: State<'_, Mutex<AppState>>,
    name: String,
) -> Result<Value, String> {
    let root = app_state_root(&state)?;
    let mut store = Collections::load(&root);
    let collection = Collection {
        id: collections::new_collection_id(),
        name: name.trim().to_string(),
        created_at_millis: now_millis(),
        books: Vec::new(),
    };
    store.collections.push(collection.clone());
    store.save(&root)?;
    emit_changed();
    Ok(json!({ "collection": collection }))
}

/// Переименование подборки; пустое имя отклоняется.
#[tauri::command]
pub async fn collections_rename(
    state: State<'_, Mutex<AppState>>,
    id: String,
    name: String,
) -> Result<Value, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("имя подборки не может быть пустым".to_string());
    }
    let root = app_state_root(&state)?;
    let mut store = Collections::load(&root);
    let Some(collection) = store.collections.iter_mut().find(|item| item.id == id) else {
        return Err("подборка не найдена".to_string());
    };
    collection.name = trimmed.to_string();
    store.save(&root)?;
    emit_changed();
    Ok(json!({ "ok": true }))
}

/// Удаление подборки.
#[tauri::command]
pub async fn collections_remove(
    state: State<'_, Mutex<AppState>>,
    id: String,
) -> Result<Value, String> {
    let root = app_state_root(&state)?;
    let mut store = Collections::load(&root);
    store.collections.retain(|item| item.id != id);
    store.save(&root)?;
    emit_changed();
    Ok(json!({ "ok": true }))
}

/// Добавление книги в подборку.
///
/// Повторное добавление той же книги ничего не меняет: подборка — множество
/// книг, а не список повторов.
#[tauri::command]
pub async fn collections_add_book(
    state: State<'_, Mutex<AppState>>,
    id: String,
    path: String,
) -> Result<Value, String> {
    let root = app_state_root(&state)?;
    let mut store = Collections::load(&root);
    let Some(collection) = store.collections.iter_mut().find(|item| item.id == id) else {
        return Err("подборка не найдена".to_string());
    };
    if !collection.books.iter().any(|item| item == &path) {
        collection.books.push(path);
        store.save(&root)?;
        emit_changed();
    }
    Ok(json!({ "ok": true }))
}

/// Удаление книги из подборки.
#[tauri::command]
pub async fn collections_remove_book(
    state: State<'_, Mutex<AppState>>,
    id: String,
    path: String,
) -> Result<Value, String> {
    let root = app_state_root(&state)?;
    let mut store = Collections::load(&root);
    let Some(collection) = store.collections.iter_mut().find(|item| item.id == id) else {
        return Err("подборка не найдена".to_string());
    };
    collection.books.retain(|item| item != &path);
    store.save(&root)?;
    emit_changed();
    Ok(json!({ "ok": true }))
}

/// Сообщение другим областям об изменении подборок.
fn emit_changed() {
    crate::plugin::relay::emit("collections-changed", json!({}));
}

/// Текущее время Unix в миллисекундах.
fn now_millis() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

/// Корень служебного каталога приложения.
fn app_state_root(state: &State<'_, Mutex<AppState>>) -> Result<std::path::PathBuf, String> {
    let state = crate::commands::lock_state(state.inner())?;
    Ok(state.app_state_root.clone())
}
