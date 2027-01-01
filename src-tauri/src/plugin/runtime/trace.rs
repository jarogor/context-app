use crate::plugin::{get_bus, PluginError, Severity};

const TRACE_FIELD_LIMIT: usize = 2048;

pub(super) fn trace_call(
    name: &str,
    operation: &str,
    request: &str,
    result: &Result<String, PluginError>,
    elapsed: std::time::Duration,
) {
    if Severity::Trace.allows(crate::plugin::bus::log_level()) {
        let mut details = serde_json::json!({
            "plugin": name,
            "operation": operation,
            "duration_ms": elapsed.as_millis() as u64,
            "ok": result.is_ok(),
            "request": truncate(request, TRACE_FIELD_LIMIT),
        });
        match result {
            Ok(response) => {
                details["response"] =
                    serde_json::Value::String(truncate(response, TRACE_FIELD_LIMIT));
            }
            Err(error) => {
                details["error"] = serde_json::Value::String(error.to_string());
            }
        }
        get_bus().publish(
            Severity::Trace,
            format!("Вызов {operation}: {name}"),
            "core",
            details,
        );
    }
    if let Err(error) = result {
        get_bus().publish(
            Severity::Error,
            format!("Вызов {operation} завершился ошибкой: {name}"),
            "core",
            serde_json::json!({
                "plugin": name,
                "operation": operation,
                "error": error.to_string(),
            }),
        );
    }
}

fn truncate(value: &str, limit: usize) -> String {
    if value.len() <= limit {
        return value.to_string();
    }
    let mut end = limit;
    while end > 0 && !value.is_char_boundary(end) {
        end -= 1;
    }
    format!("{}…", &value[..end])
}
