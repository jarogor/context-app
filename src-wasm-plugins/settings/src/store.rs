use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::models::{FieldSchema, RegisteredSection};
use crate::registry::Registry;

pub(crate) const STATE_FORMAT: &str = "context.settings-state";

pub(crate) const STATE_VERSION: u32 = 1;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SettingsState {
    #[serde(default)]
    format: String,
    #[serde(default)]
    version: u32,
    #[serde(default)]
    registry: Vec<RegisteredSection>,
    #[serde(default)]
    values: BTreeMap<String, serde_json::Value>,
}

impl SettingsState {
    pub fn new() -> Self {
        Self::default().marked()
    }

    pub fn marked(mut self) -> Self {
        self.format = STATE_FORMAT.to_string();
        if self.version == 0 {
            self.version = STATE_VERSION;
        }
        self
    }

    pub fn set_registry(&mut self, registry: &Registry) {
        self.registry = registry.sections().to_vec();
    }

    pub fn registry(&self) -> &[RegisteredSection] {
        &self.registry
    }

    pub fn find(&self, id: &str) -> Option<&RegisteredSection> {
        self.registry.iter().find(|section| section.id == id)
    }

    pub fn values_for(&self, id: &str) -> Option<serde_json::Value> {
        let section = self.find(id)?;
        let mut object = serde_json::Map::new();
        for field in &section.fields {
            object.insert(field.key.clone(), field_default(field));
        }
        if let Some(stored_object) = self.values.get(id).and_then(|value| value.as_object()) {
            for (key, value) in stored_object {
                object.insert(key.clone(), value.clone());
            }
        }
        Some(serde_json::Value::Object(object))
    }

    pub fn sections_with_values(&self) -> Vec<serde_json::Value> {
        self.registry
            .iter()
            .map(|section| {
                serde_json::json!({
                    "id": section.id,
                    "owner": section.owner,
                    "kind": section.kind,
                    "title": section.title,
                    "description": section.description,
                    "fields": section.fields,
                    "values": self
                        .values_for(&section.id)
                        .unwrap_or_else(|| serde_json::json!({})),
                })
            })
            .collect()
    }

    pub fn set_values(
        &mut self,
        id: &str,
        values: &serde_json::Value,
    ) -> Result<serde_json::Value, String> {
        if self.find(id).is_none() {
            return Err(format!("неизвестная секция настроек: {id}"));
        }
        let incoming = values
            .as_object()
            .ok_or_else(|| "значения секции должны быть объектом".to_string())?;
        if incoming.is_empty() {
            return self
                .values_for(id)
                .ok_or_else(|| "неизвестная секция настроек".to_string());
        }
        let entry = self
            .values
            .entry(id.to_string())
            .or_insert_with(|| serde_json::json!({}));
        if !entry.is_object() {
            *entry = serde_json::json!({});
        }
        let target = entry
            .as_object_mut()
            .expect("значения секции приведены к объекту");
        for (key, value) in incoming {
            target.insert(key.clone(), value.clone());
        }
        self.values_for(id)
            .ok_or_else(|| "неизвестная секция настроек".to_string())
    }
}

fn field_default(field: &FieldSchema) -> serde_json::Value {
    if let Some(value) = &field.default {
        return value.clone();
    }
    match field.field_type.as_str() {
        "boolean" => serde_json::json!(false),
        "number" => serde_json::json!(0),
        "string" => serde_json::json!(""),
        "select" => field
            .options
            .first()
            .map(|option| option.value.clone())
            .unwrap_or(serde_json::Value::Null),
        _ => serde_json::Value::Null,
    }
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
