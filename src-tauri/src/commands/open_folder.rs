#[tauri::command]
pub fn open_folder(path: String) -> Result<(), String> {
    let folder = std::path::Path::new(&path);
    if !folder.is_dir() {
        return Err("папка недоступна".to_string());
    }
    open::that(folder).map_err(|_| "не удалось открыть папку".to_string())
}
