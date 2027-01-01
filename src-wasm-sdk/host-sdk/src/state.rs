use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::host::Host;

pub fn load<T: DeserializeOwned + Default>(host: &impl Host, key: &str) -> Result<T, String> {
    let Some(value) = host.state_read(key)? else {
        return Ok(T::default());
    };
    serde_json::from_str(&value).map_err(|error| error.to_string())
}

pub fn save<T: Serialize>(host: &impl Host, key: &str, value: &T) -> Result<(), String> {
    let serialized = serde_json::to_string(value).map_err(|error| error.to_string())?;
    host.state_write(key, &serialized)
}
