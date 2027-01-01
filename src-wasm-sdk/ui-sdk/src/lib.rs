use serde::Serialize;
use serde_json::{json, Map, Value};

pub const UI_SCHEMA_VERSION: u32 = 1;

pub const SPACE_SETTINGS_SECTION: &str = "settings.section";

#[cfg(test)]
pub(crate) fn text(value: &str) -> Value {
    json!({ "type": "#text", "value": value })
}

#[derive(Debug, Clone, Default)]
pub struct Element {
    kind: String,
    props: Map<String, Value>,
    on: Map<String, Value>,
    children: Vec<Value>,
}

impl Element {
    pub fn new(kind: &str) -> Self {
        Self {
            kind: kind.to_string(),
            ..Self::default()
        }
    }

    pub fn prop(mut self, key: &str, value: impl Into<Value>) -> Self {
        self.props.insert(key.to_string(), value.into());
        self
    }

    pub fn action(mut self, event: &str, action: &str) -> Self {
        self.on
            .insert(event.to_string(), Value::String(action.to_string()));
        self
    }

    pub fn children(mut self, nodes: impl IntoIterator<Item = Value>) -> Self {
        self.children.extend(nodes);
        self
    }

    pub fn build(self) -> Value {
        let mut node = Map::new();
        node.insert("type".to_string(), Value::String(self.kind));
        if !self.props.is_empty() {
            node.insert("props".to_string(), Value::Object(self.props));
        }
        if !self.on.is_empty() {
            node.insert("on".to_string(), Value::Object(self.on));
        }
        if !self.children.is_empty() {
            node.insert("children".to_string(), Value::Array(self.children));
        }
        Value::Object(node)
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct Declaration {
    pub space: String,
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub nodes: Vec<Value>,
}

impl Declaration {
    pub fn new(space: &str, id: &str) -> Self {
        Self {
            space: space.to_string(),
            id: id.to_string(),
            title: None,
            description: None,
            nodes: Vec::new(),
        }
    }

    pub fn title(mut self, title: &str) -> Self {
        self.title = Some(title.to_string());
        self
    }

    pub fn description(mut self, description: &str) -> Self {
        self.description = Some(description.to_string());
        self
    }

    pub fn node(mut self, node: Value) -> Self {
        self.nodes.push(node);
        self
    }

    pub fn response(declarations: &[Declaration]) -> Value {
        json!({
            "version": UI_SCHEMA_VERSION,
            "spaces": declarations,
        })
    }
}

#[cfg(test)]
#[path = "lib_tests.rs"]
mod tests;
