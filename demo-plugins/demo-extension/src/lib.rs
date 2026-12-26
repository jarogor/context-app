//! Демонстрационный extension-плагин для проверки обновлений.
//!
//! Не входит в поставку приложения: хранится отдельно в `demo-plugins/` и
//! собирается только тестовым скриптом. Отвечает на любое действие именем
//! плагина, чтобы проверка убедилась, что установленный модуль загружается.

use extism_pdk::{host_fn, plugin_fn, FnResult};
use serde_json::json;

/// Техническое сообщение в журнал диагностики.
#[host_fn]
extern "ExtismHost" {
    fn log(severity: String, message: String, details: String);
}

/// Точка расширения: подтверждение загрузки демо-плагина.
#[plugin_fn]
pub fn invoke(input: String) -> FnResult<String> {
    let request: serde_json::Value = serde_json::from_str(&input).unwrap_or_default();
    let action = request
        .get("action")
        .and_then(|value| value.as_str())
        .unwrap_or("ping");
    let response = json!({
        "name": "demo-extension",
        "action": action,
        "ok": true,
    })
    .to_string();
    unsafe { log("info".to_string(), response.clone(), "{}".to_string())? };
    Ok(response)
}
