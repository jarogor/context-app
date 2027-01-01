use host_sdk::Host as BaseHost;

use crate::models::{Installed, PluginEntry};

pub trait Host: BaseHost {
    fn store_inspect(&self, path: &str) -> Result<Installed, String>;
    fn store_install(&self, path: &str) -> Result<Installed, String>;
    fn store_uninstall(&self, id: &str) -> Result<(), String>;
    fn store_installed(&self) -> Result<Vec<Installed>, String>;
    fn store_plugins(&self) -> Result<Vec<PluginEntry>, String>;
    fn store_set_enabled(&self, id: &str, enabled: bool) -> Result<(), String>;
    fn store_read(&self, kind: &str, location: &str, relative: &str) -> Result<String, String>;
    fn store_fetch(
        &self,
        kind: &str,
        location: &str,
        relative: &str,
        sha256: Option<&str>,
    ) -> Result<String, String>;
    fn read_file_text(&self, path: &str) -> Result<String, String>;
}
