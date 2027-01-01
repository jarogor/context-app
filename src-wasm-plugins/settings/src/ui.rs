use serde_json::Value;
use ui_sdk::{Declaration, Element, SPACE_SETTINGS_SECTION};

use crate::models::{FieldSchema, RegisteredSection};

pub const ACTION_SAVE: &str = "save";

pub fn section_declaration(section: &RegisteredSection, values: &Value) -> Declaration {
    let mut declaration =
        Declaration::new(SPACE_SETTINGS_SECTION, &section.id).title(&section.title);
    if let Some(description) = section.description.as_deref() {
        declaration = declaration.description(description);
    }
    for field in &section.fields {
        declaration = declaration.node(field_node(field, values.get(&field.key)));
    }
    declaration
}

fn field_node(field: &FieldSchema, value: Option<&Value>) -> Value {
    let element = match field.field_type.as_str() {
        "boolean" => Element::new("Checkbox")
            .prop("name", field.key.clone())
            .prop("label", field.title.clone())
            .prop("checked", value.and_then(Value::as_bool).unwrap_or(false)),
        "select" => Element::new("Select")
            .prop("name", field.key.clone())
            .prop("label", field.title.clone())
            .prop("value", value.map(display_value).unwrap_or_default())
            .prop("options", options_value(field)),
        "number" => Element::new("Input")
            .prop("name", field.key.clone())
            .prop("label", field.title.clone())
            .prop("type", "number")
            .prop("value", value.map(number_display).unwrap_or_default()),
        "json" => Element::new("Textarea")
            .prop("name", field.key.clone())
            .prop("label", field.title.clone())
            .prop(
                "value",
                value.map(pretty_json).unwrap_or_else(|| "null".to_string()),
            ),
        _ => Element::new("Input")
            .prop("name", field.key.clone())
            .prop("label", field.title.clone())
            .prop("value", value.map(display_value).unwrap_or_default()),
    };
    match field.description.as_deref() {
        Some(description) => element.prop("description", description).build(),
        None => element.build(),
    }
}

fn options_value(field: &FieldSchema) -> Value {
    Value::Array(
        field
            .options
            .iter()
            .map(|option| {
                serde_json::json!({
                    "value": display_value(&option.value),
                    "title": option.title,
                })
            })
            .collect(),
    )
}

fn display_value(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

fn number_display(value: &Value) -> String {
    match value {
        Value::Number(number) => format_number(number),
        other => display_value(other),
    }
}

fn format_number(number: &serde_json::Number) -> String {
    if let Some(integer) = number.as_i64() {
        return integer.to_string();
    }
    if let Some(unsigned) = number.as_u64() {
        return unsigned.to_string();
    }
    match number.as_f64() {
        Some(float) if float.is_finite() && float.fract() == 0.0 && float.abs() < 9e15 => {
            format!("{}", float as i64)
        }
        _ => number.to_string(),
    }
}

fn pretty_json(value: &Value) -> String {
    serde_json::to_string_pretty(value).unwrap_or_else(|_| "null".to_string())
}

#[cfg(test)]
#[path = "ui_tests.rs"]
mod tests;
