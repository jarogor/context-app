use std::sync::Arc;

use super::app_state::ReaderConfig;
use super::{get_bus, PluginRuntime, PluginScope, Severity, SharedRuntime};

pub(crate) fn spawn_reader_warmup(config: ReaderConfig) -> Arc<SharedRuntime<PluginRuntime>> {
    SharedRuntime::spawn(move || {
        let scopes = [PluginScope::Session, PluginScope::Book];
        let mut runtime = PluginRuntime::load_filtered(
            &config.directories,
            config.storage_root.clone(),
            Some(&scopes),
            &config.disabled,
            config.cache.as_deref(),
        )
        .map_err(|error| {
            let message = error.to_string();
            get_bus().publish(
                Severity::Debug,
                format!("Прогрев плагинов чтения не удался: {message}"),
                "core",
                serde_json::json!({}),
            );
            message
        })?;
        runtime.set_storage_root(config.storage_root.clone());
        crate::startup::mark("фон: runtime чтения собран");
        get_bus().publish(
            Severity::Debug,
            format!(
                "Прогрев плагинов чтения завершён: {}",
                runtime.plugin_names().len()
            ),
            "core",
            serde_json::json!({}),
        );
        Ok(runtime)
    })
}

#[cfg(test)]
#[path = "warmup_tests.rs"]
mod tests;
