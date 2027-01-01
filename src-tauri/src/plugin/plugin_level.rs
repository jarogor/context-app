use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PluginLevel {
    Framework,
    Application,
}

impl Default for PluginLevel {
    fn default() -> Self {
        Self::Application
    }
}

impl PluginLevel {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Framework => "framework",
            Self::Application => "application",
        }
    }

    pub fn is_framework(&self) -> bool {
        matches!(self, Self::Framework)
    }
}

impl std::fmt::Display for PluginLevel {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}
