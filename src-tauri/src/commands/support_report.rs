use std::sync::Mutex;

use tauri::State;
use tauri_plugin_dialog::DialogExt;

use crate::plugin::AppState;

#[derive(serde::Serialize, serde::Deserialize)]
pub struct SupportReport {
    pub file_name: String,
    pub content: String,
}

#[tauri::command]
pub async fn support_report(state: State<'_, Mutex<AppState>>) -> Result<SupportReport, String> {
    let mut state = crate::commands::lock_state(state.inner())?;
    Ok(state.support_report())
}

pub fn report_file_name() -> String {
    format!(
        "context-report-{}.txt",
        crate::plugin::diagnostics::file_stamp()
    )
}

#[tauri::command]
pub async fn support_report_save(
    app: tauri::AppHandle,
    report: SupportReport,
) -> Result<Option<String>, String> {
    let path = app
        .dialog()
        .file()
        .set_title("Сохранить отчёт")
        .set_file_name(&report.file_name)
        .add_filter("Текстовый файл", &["txt", "log"])
        .blocking_save_file();
    let Some(path) = path else {
        return Ok(None);
    };
    let path = path
        .into_path()
        .map_err(|error| format!("некорректный путь сохранения: {error}"))?;
    std::fs::write(&path, report.content)
        .map_err(|error| format!("не удалось записать отчёт: {error}"))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}
