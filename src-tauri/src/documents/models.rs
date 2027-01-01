use serde_json::Value;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Owner {
    Core,
    Framework,
    Plugin,
    External,
}

impl Owner {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Core => "core",
            Self::Framework => "framework",
            Self::Plugin => "plugin",
            Self::External => "external",
        }
    }
}

pub type Upgrade = fn(&mut Value) -> Result<(), String>;

#[derive(Debug, Clone, Copy)]
pub struct DocumentVersion {
    pub version: u32,
    pub schema: &'static str,
    pub upgrade: Option<Upgrade>,
}

impl DocumentVersion {
    pub const fn only(version: u32, schema: &'static str) -> Self {
        Self {
            version,
            schema,
            upgrade: None,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct DocumentKind {
    pub format: &'static str,
    pub schema_name: &'static str,
    pub owner: Owner,
    pub versions: &'static [DocumentVersion],
}

impl DocumentKind {
    pub fn current_version(&self) -> u32 {
        self.versions
            .last()
            .map(|version| version.version)
            .unwrap_or_default()
    }

    pub fn current_schema(&self) -> &'static str {
        self.versions
            .last()
            .map(|version| version.schema)
            .unwrap_or("{}")
    }

    pub fn position(&self, version: u32) -> Option<usize> {
        self.versions
            .iter()
            .position(|item| item.version == version)
    }

    pub fn first(&self) -> &'static DocumentVersion {
        &self.versions[0]
    }

    pub fn is_contract(&self) -> bool {
        self.format == "contract_version"
    }

    pub fn marker(&self) -> Option<&'static str> {
        if self.is_contract() {
            None
        } else {
            Some(self.format)
        }
    }
}
