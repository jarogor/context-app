use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Installed {
    pub id: String,
    pub name: String,
    pub version: String,
    pub kind: String,
    pub contract_version: u32,
    pub description: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Store {
    pub id: String,
    pub kind: String,
    pub title: String,
    #[serde(default)]
    pub location: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Package {
    pub name: String,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub id: String,
    pub location: String,
    #[serde(default)]
    pub sha256: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PluginEntry {
    pub id: String,
    pub name: String,
    pub version: String,
    pub kind: String,
    pub description: String,
    pub enabled: bool,
    pub removable: bool,
    #[serde(default)]
    pub sample: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct StoreIndex {
    #[serde(default)]
    pub packages: Vec<Package>,
}

pub const STATE_FORMAT: &str = "context.plugin-store-state";

pub const STATE_VERSION: u32 = 1;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct StoreState {
    #[serde(default)]
    pub format: String,
    #[serde(default)]
    pub version: u32,
    #[serde(default)]
    pub stores: Vec<Store>,
}

impl StoreState {
    pub fn marked(mut self) -> Self {
        self.format = STATE_FORMAT.to_string();
        if self.version == 0 {
            self.version = STATE_VERSION;
        }
        self
    }
}
