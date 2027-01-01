use extism::{CurrentPlugin, UserData, Val};

use crate::plugin::{get_bus, Severity};

use super::super::host_state::HostState;

pub(super) fn host_log(
    plugin: &mut CurrentPlugin,
    args: &[Val],
    _returns: &mut [Val],
    _user_data: UserData<HostState>,
) -> Result<(), extism::Error> {
    let severity_raw: String = plugin.memory_get_val(&args[0])?;
    let message: String = plugin.memory_get_val(&args[1])?;
    let details: String = plugin.memory_get_val(&args[2])?;
    let severity = Severity::parse(&severity_raw).unwrap_or_default();
    get_bus().publish(severity, message, "plugin", parse_details(&details));
    Ok(())
}

pub(super) fn host_notify(
    plugin: &mut CurrentPlugin,
    args: &[Val],
    returns: &mut [Val],
    _user_data: UserData<HostState>,
) -> Result<(), extism::Error> {
    let _level: String = plugin.memory_get_val(&args[0])?;
    let severity_raw: String = plugin.memory_get_val(&args[1])?;
    let message: String = plugin.memory_get_val(&args[2])?;
    let details: String = plugin.memory_get_val(&args[3])?;
    let severity = Severity::parse(&severity_raw).unwrap_or_default();
    get_bus().publish(severity, message, "plugin", parse_details(&details));
    plugin
        .memory_set_val(&mut returns[0], "ok")
        .map_err(|err| extism::Error::msg(err.to_string()))
}

fn parse_details(details: &str) -> serde_json::Value {
    serde_json::from_str(details).unwrap_or_else(|_| {
        serde_json::json!({
            "raw": details,
        })
    })
}

pub(super) fn host_emit_event(
    plugin: &mut CurrentPlugin,
    args: &[Val],
    returns: &mut [Val],
    _user_data: UserData<HostState>,
) -> Result<(), extism::Error> {
    let name: String = plugin.memory_get_val(&args[0])?;
    let payload: String = plugin.memory_get_val(&args[1])?;
    let payload = serde_json::from_str(&payload).unwrap_or(serde_json::Value::String(payload));
    crate::plugin::relay::emit(&name, payload);
    plugin
        .memory_set_val(&mut returns[0], "ok")
        .map_err(|err| extism::Error::msg(err.to_string()))
}

pub(super) fn host_now_millis(
    plugin: &mut CurrentPlugin,
    _args: &[Val],
    returns: &mut [Val],
    _user_data: UserData<HostState>,
) -> Result<(), extism::Error> {
    let millis = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or_default();
    plugin
        .memory_set_val(&mut returns[0], millis.to_string())
        .map_err(|err| extism::Error::msg(err.to_string()))
}
