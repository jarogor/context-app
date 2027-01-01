use crate::plugin::{diagnostics, Severity};

#[tauri::command]
pub async fn app_log(
    severity: String,
    message: String,
    source: String,
    details: Option<serde_json::Value>,
) -> Result<(), String> {
    let severity = Severity::parse(&severity).unwrap_or_default();
    let details = details.unwrap_or_else(|| serde_json::json!({}));
    diagnostics::record(severity, &message, &source, &details);
    Ok(())
}
