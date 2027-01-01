use extism_pdk::{plugin_fn, FnResult};
use host_sdk::wasm::HostEnv;

#[plugin_fn]
pub fn invoke(input: String) -> FnResult<String> {
    let output = crate::handle(&HostEnv, &input).map_err(extism_pdk::Error::msg)?;
    Ok(output)
}
