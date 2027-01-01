use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::{Deserialize, Serialize};

use crate::documents::{self, PROJECTS};

const PROJECTS_FILE_NAME: &str = "projects.json";

const LEGACY_PROJECTS_FILE_NAME: &str = "workspaces.json";

const LEGACY_PROJECT_FILE_NAME: &str = "workspace.json";

const DEFAULT_PROJECT_ID: &str = "default";

const DEFAULT_PROJECT_NAME: &str = "Проект";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ProjectTab {
    pub id: String,
    #[serde(default, alias = "book_id")]
    pub path: String,
    pub title: String,
    #[serde(default)]
    pub format: String,
    #[serde(default = "default_zoom")]
    pub zoom: u32,
    #[serde(default)]
    pub position: f64,
    #[serde(default)]
    pub mode: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
}

pub const LAYOUTS: [&str; 3] = ["single", "columns", "rows"];

pub const DEFAULT_LAYOUT: &str = "single";

fn normalize_layout(layout: &str) -> String {
    if LAYOUTS.contains(&layout) {
        layout.to_string()
    } else {
        DEFAULT_LAYOUT.to_string()
    }
}

fn deserialize_layout<'de, D>(deserializer: D) -> Result<String, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let value = Option::<String>::deserialize(deserializer)?;
    Ok(normalize_layout(value.as_deref().unwrap_or_default()))
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ProjectRecord {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub created_at_millis: u64,
    #[serde(default)]
    pub opened_at_millis: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(
        default = "default_layout",
        deserialize_with = "deserialize_layout",
        skip_serializing_if = "is_default_layout"
    )]
    pub layout: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pane_tab_ids: Vec<String>,
    #[serde(default)]
    pub tabs: Vec<ProjectTab>,
    #[serde(default)]
    pub active_tab_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
pub struct ProjectsFile {
    #[serde(default)]
    pub projects: Vec<ProjectRecord>,
    #[serde(default)]
    pub active_project_id: Option<String>,
    #[serde(default)]
    pub note_set_projects: BTreeMap<String, Vec<String>>,
}

#[derive(Debug, Default, Deserialize)]
struct LegacyProjectState {
    #[serde(default)]
    tabs: Vec<ProjectTab>,
    #[serde(default)]
    active_tab_id: Option<String>,
}

fn default_layout() -> String {
    DEFAULT_LAYOUT.to_string()
}

fn is_default_layout(layout: &str) -> bool {
    layout == DEFAULT_LAYOUT
}

fn default_zoom() -> u32 {
    100
}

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

pub fn save(root: &Path, file: &ProjectsFile) -> Result<(), String> {
    documents::write(&projects_path(root), &PROJECTS, file)
}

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

fn legacy_modified_millis(path: &Path) -> u64 {
    std::fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .ok()
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

fn projects_path(root: &Path) -> PathBuf {
    root.join(PROJECTS_FILE_NAME)
}

fn legacy_projects_path(root: &Path) -> PathBuf {
    root.join(LEGACY_PROJECTS_FILE_NAME)
}

fn legacy_project_path(root: &Path) -> PathBuf {
    root.join(LEGACY_PROJECT_FILE_NAME)
}

#[cfg(test)]
#[path = "project_state_tests.rs"]
mod tests;
