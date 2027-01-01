use std::io;
use std::path::Path;

use serde::de::DeserializeOwned;
use serde::Serialize;
use serde_json::Value;

use crate::atomic_file;
use crate::documents::schema;
use crate::documents::DocumentKind;

const VERSION_FIELD: &str = "version";

pub fn read<T: DeserializeOwned>(path: &Path, kind: &DocumentKind) -> Result<Option<T>, String> {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => {
            return Err(format!(
                "документ не читается ({}): {error}",
                kind.schema_name
            ));
        }
    };
    let value: Value = serde_json::from_str(&text)
        .map_err(|error| format!("документ не разбирается ({}): {error}", kind.schema_name))?;
    let value = upgrade_to_current(value, kind)?;
    serde_json::from_value(value).map(Some).map_err(|error| {
        format!(
            "документ не соответствует модели ({}): {error}",
            kind.schema_name
        )
    })
}

pub fn read_or_default<T: DeserializeOwned + Default>(
    path: &Path,
    kind: &DocumentKind,
) -> Result<T, String> {
    Ok(read::<T>(path, kind)?.unwrap_or_default())
}

pub fn write<T: Serialize>(path: &Path, kind: &DocumentKind, value: &T) -> Result<(), String> {
    let mut document = serde_json::to_value(value)
        .map_err(|error| format!("документ не сериализуется ({}): {error}", kind.schema_name))?;
    let object = document
        .as_object_mut()
        .ok_or_else(|| format!("документ {} должен быть объектом JSON", kind.schema_name))?;
    if let Some(marker) = kind.marker() {
        object.insert("format".to_string(), Value::String(marker.to_string()));
    }
    object.insert(
        VERSION_FIELD.to_string(),
        Value::from(kind.current_version()),
    );
    schema::validate_text(&document, kind.current_schema(), kind.schema_name)?;
    atomic_file::write_json(path, &document).map_err(|error| error.to_string())
}

fn upgrade_to_current(mut value: Value, kind: &DocumentKind) -> Result<Value, String> {
    check_marker(&value, kind)?;

    let found = value
        .get(VERSION_FIELD)
        .and_then(Value::as_u64)
        .map(|version| version as u32)
        .unwrap_or(0);
    let current = kind.current_version();
    if found > current {
        return Err(format!(
            "документ {} создан более новой версией приложения ({found} > {current})",
            kind.schema_name
        ));
    }
    let mut position = if found == 0 {
        0
    } else {
        kind.position(found)
            .ok_or_else(|| format!("неизвестная версия документа {}: {found}", kind.schema_name))?
    };

    loop {
        let version = &kind.versions[position];
        schema::validate_text(&value, version.schema, kind.schema_name)?;
        let Some(upgrade) = version.upgrade else {
            break;
        };
        upgrade(&mut value)?;
        let next = kind.versions[position + 1].version;
        if let Some(object) = value.as_object_mut() {
            object.insert(VERSION_FIELD.to_string(), Value::from(next));
        }
        position += 1;
    }

    if let Some(object) = value.as_object_mut() {
        object.insert(VERSION_FIELD.to_string(), Value::from(current));
    }
    Ok(value)
}

fn check_marker(value: &Value, kind: &DocumentKind) -> Result<(), String> {
    let Some(marker) = kind.marker() else {
        return Ok(());
    };
    let object = value
        .as_object()
        .ok_or_else(|| format!("документ {} должен быть объектом JSON", kind.schema_name))?;
    if let Some(found) = object.get("format").and_then(Value::as_str) {
        if found != marker {
            return Err(format!(
                "файл другого вида: метка `{found}`, ожидается `{marker}`"
            ));
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
