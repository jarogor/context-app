use std::sync::OnceLock;

use tauri::{AppHandle, Emitter};

static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();

pub fn set_app_handle(app: AppHandle) {
    let _ = APP_HANDLE.set(app);
}

pub fn emit(name: &str, payload: serde_json::Value) {
    if let Some(app) = APP_HANDLE.get() {
        let _ = app.emit(name, payload);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn emit_without_app_handle_is_safe() {
        emit("test:event", serde_json::json!({ "value": 1 }));
    }
}
