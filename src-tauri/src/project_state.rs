//! Реестр проектов.
//!
//! Хранит список проектов и активный проект в служебном каталоге
//! приложения. Ядро не интерпретирует содержимое вкладок: книгу, позицию и
//! масштаб ведёт оболочка, а здесь сохраняется непрозрачный для ядра снимок.
//! Прежнее одиночное состояние (`workspace.json`) переносится в проект по
//! умолчанию при первом чтении реестра.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::{Deserialize, Serialize};

use crate::documents::{self, PROJECTS};

/// Имя файла реестра проектов в служебном каталоге.
const PROJECTS_FILE_NAME: &str = "projects.json";

/// Имя файла реестра до переименования «рабочего места» в «проект».
const LEGACY_PROJECTS_FILE_NAME: &str = "workspaces.json";

/// Имя прежнего файла одиночного состояния для переноса (до переименования).
const LEGACY_PROJECT_FILE_NAME: &str = "workspace.json";

/// Идентификатор проекта по умолчанию при переносе прежнего состояния.
const DEFAULT_PROJECT_ID: &str = "default";

/// Имя проекта по умолчанию при переносе прежнего состояния.
const DEFAULT_PROJECT_NAME: &str = "Проект";

/// Вкладка проекта.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ProjectTab {
    /// Идентификатор экземпляра вкладки.
    pub id: String,
    /// Путь к файлу книги (вложение вкладки).
    #[serde(default, alias = "book_id")]
    pub path: String,
    /// Название книги для отображения.
    pub title: String,
    /// Формат книги.
    #[serde(default)]
    pub format: String,
    /// Масштаб чтения в процентах.
    #[serde(default = "default_zoom")]
    pub zoom: u32,
    /// Позиция чтения в процентах.
    #[serde(default)]
    pub position: f64,
    /// Режим чтения вкладки.
    #[serde(default)]
    pub mode: String,
    /// Пользовательское имя вкладки; отсутствует, если не задано.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// Пользовательское описание вкладки; отсутствует, если не задано.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    /// Иконка оформления вкладки; отсутствует, если не задана.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    /// Цвет оформления вкладки; отсутствует, если не задан.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
}

/// Раскладка областей чтения проекта.
///
/// Одна ось на проект: области стоят рядом или друг под другом. Смешанных
/// раскладок нет — направление задаётся кнопкой на вкладке и совпадает у всех
/// областей. Предел числа областей живёт в настройках приложения.
pub const LAYOUTS: [&str; 3] = ["single", "columns", "rows"];

/// Раскладка по умолчанию — одна область чтения.
pub const DEFAULT_LAYOUT: &str = "single";

/// Приведение раскладки к допустимой при чтении.
///
/// Неизвестное значение читается как одна область: старый или испорченный файл
/// не должен ломать проект.
fn normalize_layout(layout: &str) -> String {
    if LAYOUTS.contains(&layout) {
        layout.to_string()
    } else {
        DEFAULT_LAYOUT.to_string()
    }
}

/// Чтение раскладки с нормализацией: пустое и неизвестное значение — обычное
/// чтение одной областью.
fn deserialize_layout<'de, D>(deserializer: D) -> Result<String, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let value = Option::<String>::deserialize(deserializer)?;
    Ok(normalize_layout(value.as_deref().unwrap_or_default()))
}

/// Проект: именованная композиция вкладок.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ProjectRecord {
    /// Идентификатор проекта.
    pub id: String,
    /// Человекочитаемое имя проекта.
    pub name: String,
    /// Время создания (Unix, мс).
    #[serde(default)]
    pub created_at_millis: u64,
    /// Время последнего открытия проекта (Unix, мс); 0 — не открывали.
    #[serde(default)]
    pub opened_at_millis: u64,
    /// Пользовательское описание проекта; отсутствует, если не задано.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    /// Иконка оформления проекта; отсутствует, если не задана.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    /// Цвет оформления проекта; отсутствует, если не задан.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    /// Раскладка областей чтения; отсутствует — одна область.
    #[serde(
        default = "default_layout",
        deserialize_with = "deserialize_layout",
        skip_serializing_if = "is_default_layout"
    )]
    pub layout: String,
    /// Вкладки, показанные областями, в порядке показа.
    ///
    /// Отсутствие поля — порядок вкладок проекта. Список имеет смысл только у
    /// разделённой раскладки: у одной области делить нечего.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pane_tab_ids: Vec<String>,
    /// Вкладки проекта в порядке отображения.
    #[serde(default)]
    pub tabs: Vec<ProjectTab>,
    /// Идентификатор активной вкладки.
    #[serde(default)]
    pub active_tab_id: Option<String>,
}

/// Реестр проектов.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub struct ProjectsFile {
    /// Проекты в порядке отображения.
    #[serde(default)]
    pub projects: Vec<ProjectRecord>,
    /// Идентификатор активного проекта.
    #[serde(default)]
    pub active_project_id: Option<String>,
    /// Где открывали наборы заметок: набор → проекты (свежие первыми).
    #[serde(default)]
    pub note_set_projects: BTreeMap<String, Vec<String>>,
}

/// Прежнее одиночное состояние проекта для переноса.
#[derive(Debug, Default, Deserialize)]
struct LegacyProjectState {
    /// Вкладки прежнего проекта.
    #[serde(default)]
    tabs: Vec<ProjectTab>,
    /// Идентификатор активной вкладки прежнего проекта.
    #[serde(default)]
    active_tab_id: Option<String>,
}

/// Значение раскладки по умолчанию для десериализации.
fn default_layout() -> String {
    DEFAULT_LAYOUT.to_string()
}

/// Раскладка не записывается, когда она обычная: файл не шумит полем.
fn is_default_layout(layout: &str) -> bool {
    layout == DEFAULT_LAYOUT
}

/// Значение масштаба по умолчанию.
fn default_zoom() -> u32 {
    100
}

/// Загрузка реестра проектов.
///
/// Порядок чтения: реестр `projects.json`; затем реестр прежнего имени
/// `workspaces.json` (переименование термина); затем перенос прежнего
/// `workspace.json` в проект по умолчанию; иначе — пустой реестр.
pub fn load(root: &Path) -> Result<ProjectsFile, String> {
    match documents::read::<ProjectsFile>(&projects_path(root), &PROJECTS) {
        Ok(Some(file)) => Ok(file),
        Ok(None) => match migrate_previous_name(root) {
            Ok(Some(file)) => Ok(file),
            Ok(None) => Ok(migrate_legacy(root)),
            Err(error) => Err(error),
        },
        Err(error) => Err(error.to_string()),
    }
}

/// Перенос реестра из файла прежнего имени `workspaces.json`.
///
/// Менялись имена файла, метки и полей («рабочее место» → «проект»), а форма
/// осталась прежней. Файл читается в памяти и отдаётся текущей модели; на диск
/// он попадёт уже под новым именем при следующем сохранении.
fn migrate_previous_name(root: &Path) -> Result<Option<ProjectsFile>, String> {
    let text = match std::fs::read_to_string(legacy_projects_path(root)) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("реестр прежнего имени не читается: {error}")),
    };
    let value: serde_json::Value = serde_json::from_str(&text)
        .map_err(|error| format!("реестр прежнего имени не разбирается: {error}"))?;
    let mut object = value
        .as_object()
        .cloned()
        .ok_or_else(|| "реестр прежнего имени должен быть объектом JSON".to_string())?;
    for (from, to) in [
        ("workspaces", "projects"),
        ("active_workspace_id", "active_project_id"),
        ("note_set_workspaces", "note_set_projects"),
    ] {
        if let Some(field) = object.remove(from) {
            object.insert(to.to_string(), field);
        }
    }
    object.insert(
        "format".to_string(),
        serde_json::Value::String(PROJECTS.format.to_string()),
    );
    serde_json::from_value::<ProjectsFile>(serde_json::Value::Object(object))
        .map(Some)
        .map_err(|error| format!("реестр прежнего имени не соответствует модели: {error}"))
}

/// Сохранение реестра проектов атомарной записью.
pub fn save(root: &Path, file: &ProjectsFile) -> Result<(), String> {
    documents::write(&projects_path(root), &PROJECTS, file)
}

/// Перенос прежнего одиночного состояния в проект по умолчанию.
///
/// Чтение идемпотентно: пока реестр не сохранён, каждый вызов даёт то же
/// детерминированное проект, а прежний файл не изменяется и не удаляется.
fn migrate_legacy(root: &Path) -> ProjectsFile {
    let legacy_path = legacy_project_path(root);
    let legacy: LegacyProjectState = match std::fs::read_to_string(&legacy_path) {
        Ok(value) => serde_json::from_str(&value).unwrap_or_default(),
        Err(_) => LegacyProjectState::default(),
    };
    if legacy.tabs.is_empty() {
        return ProjectsFile::default();
    }
    ProjectsFile {
        projects: vec![ProjectRecord {
            id: DEFAULT_PROJECT_ID.to_string(),
            name: DEFAULT_PROJECT_NAME.to_string(),
            // Время берётся из mtime прежнего файла, а не из текущего момента:
            // иначе повторное чтение до сохранения давало бы новое время и
            // миграция переставала быть идемпотентной.
            created_at_millis: legacy_modified_millis(&legacy_path),
            opened_at_millis: legacy_modified_millis(&legacy_path),
            description: None,
            icon: None,
            color: None,
            layout: DEFAULT_LAYOUT.to_string(),
            pane_tab_ids: Vec::new(),
            tabs: legacy.tabs,
            active_tab_id: legacy.active_tab_id,
        }],
        active_project_id: Some(DEFAULT_PROJECT_ID.to_string()),
        note_set_projects: BTreeMap::new(),
    }
}

/// Время изменения прежнего файла одиночного состояния (Unix, мс).
fn legacy_modified_millis(path: &Path) -> u64 {
    std::fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .ok()
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

/// Путь файла реестра в служебном каталоге состояния.
fn projects_path(root: &Path) -> PathBuf {
    root.join(PROJECTS_FILE_NAME)
}

/// Путь файла реестра прежнего имени (до переименования термина).
fn legacy_projects_path(root: &Path) -> PathBuf {
    root.join(LEGACY_PROJECTS_FILE_NAME)
}

/// Путь прежнего файла одиночного состояния.
fn legacy_project_path(root: &Path) -> PathBuf {
    root.join(LEGACY_PROJECT_FILE_NAME)
}

#[cfg(test)]
#[path = "project_state_tests.rs"]
mod tests;
