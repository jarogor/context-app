#![cfg(target_arch = "wasm32")]

use extism_pdk::host_fn;

use crate::host::Host;

#[host_fn]
extern "ExtismHost" {
    fn state_read(key: String) -> String;
    fn state_write(key: String, value: String) -> String;
    fn emit_event(name: String, payload: String) -> String;
    fn now_millis() -> String;
}

pub struct HostEnv;

impl Host for HostEnv {
    fn state_read(&self, key: &str) -> Result<Option<String>, String> {
        let value = unsafe { state_read(key.to_string()).map_err(|error| error.to_string())? };
        if value.is_empty() {
            Ok(None)
        } else {
            Ok(Some(value))
        }
    }

    fn state_write(&self, key: &str, value: &str) -> Result<(), String> {
        unsafe { state_write(key.to_string(), value.to_string()) }
            .map(|_| ())
            .map_err(|error| error.to_string())
    }

    fn emit_event(&self, name: &str, payload: &str) -> Result<(), String> {
        unsafe { emit_event(name.to_string(), payload.to_string()) }
            .map(|_| ())
            .map_err(|error| error.to_string())
    }

    fn now_millis(&self) -> i64 {
        unsafe { now_millis() }
            .ok()
            .and_then(|value| value.parse::<i64>().ok())
            .unwrap_or_default()
    }
}
