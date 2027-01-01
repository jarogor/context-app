use serde::Deserialize;

#[derive(Deserialize)]
pub struct Request {
    pub action: String,
    #[serde(default)]
    pub payload: serde_json::Value,
}
