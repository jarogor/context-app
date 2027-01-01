use tauri::WebviewWindow;

#[tauri::command]
pub async fn app_title_set(window: WebviewWindow, title: String) -> Result<(), String> {
    window.set_title(&title).map_err(|error| error.to_string())
}
