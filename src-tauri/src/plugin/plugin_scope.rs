use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PluginScope {
    Application,
    Session,
    Book,
}

impl Default for PluginScope {
    fn default() -> Self {
        Self::Session
    }
}

impl PluginScope {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Application => "application",
            Self::Session => "session",
            Self::Book => "book",
        }
    }
}

impl std::fmt::Display for PluginScope {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}
