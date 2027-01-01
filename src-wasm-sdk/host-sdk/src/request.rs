use serde::Deserialize;

#[derive(Deserialize)]
pub struct Request {
    pub action: String,
    #[serde(default)]
    pub payload: serde_json::Value,
}

impl Request {
    pub fn parse(input: &str) -> Result<Self, String> {
        serde_json::from_str(input).map_err(|error| error.to_string())
    }
}
