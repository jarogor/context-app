use std::sync::Mutex;

use serde_json::Value;
use tauri::State;

use crate::plugin::contract::CAPABILITY_PLUGIN_STORE;
use crate::plugin::AppState;

#[tauri::command]
pub async fn invoke_base_plugin_operation(
    state: State<'_, Mutex<AppState>>,
    capability: String,
    operation: String,
    payload: Value,
) -> Result<Value, String> {
    let handle = {
        let mut state = crate::commands::lock_state(state.inner())?;
        state.app_host_handle()
    };
    let (capability_key, operation_key) = (capability.clone(), operation.clone());
    let response = tauri::async_runtime::spawn_blocking(move || {
        handle.with_ready(|host| {
            host.invoke_capability(&capability, &operation, payload)
                .map_err(|error| error.to_string())
        })
    })
    .await
    .map_err(|error| error.to_string())???;

    if capability_changes_activation(&capability_key, &operation_key) {
        let (disabled, session) = {
            let state = crate::commands::lock_state(state.inner())?;
            (state.disabled_plugins(), state.session.clone())
        };
        let locked = session.lock();
        if let Ok(mut guard) = locked {
            guard.set_disabled_plugins(disabled);
        }
    }

    serde_json::from_str(&response).map_err(|error| error.to_string())
}

fn capability_changes_activation(capability: &str, operation: &str) -> bool {
    capability == CAPABILITY_PLUGIN_STORE && operation == "set_enabled"
}

#[cfg(test)]
#[path = "base_plugin_operation_tests.rs"]
mod tests;
