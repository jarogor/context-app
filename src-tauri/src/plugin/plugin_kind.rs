use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PluginKind {
    #[serde(alias = "base")]
    Framework,
    #[serde(alias = "source")]
    Books,
    Notes,
    #[serde(alias = "project")]
    Format,
    Extension,
}

impl Default for PluginKind {
    fn default() -> Self {
        Self::Extension
    }
}

impl PluginKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Framework => "framework",
            Self::Books => "books",
            Self::Notes => "notes",
            Self::Format => "format",
            Self::Extension => "extension",
        }
    }
}

impl std::fmt::Display for PluginKind {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}
