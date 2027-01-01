pub const CONTRACT_VERSION: u32 = 1;

pub const MANIFEST_FILE_NAME: &str = "plugin-manifest.json";

pub const EXPORT_FUNCTION: &str = "invoke";

pub const HOST_LOG_FUNCTION: &str = "log";
pub const HOST_NOTIFY_FUNCTION: &str = "notify";

pub const HOST_FS_LIST_DIR: &str = "fs_list_dir";

pub const HOST_FS_READ_TEXT: &str = "fs_read_text";

pub const HOST_FS_READ_BYTES: &str = "fs_read_bytes";

pub const HOST_FS_READ_RANGE: &str = "fs_read_range";
pub const HOST_IMPORT_READ_BYTES: &str = "import_read_bytes";
pub const HOST_FS_WRITE_BYTES: &str = "fs_write_bytes";

pub const HOST_OPEN_FILE: &str = "open_file";

pub const HOST_EMIT_EVENT: &str = "emit_event";

pub const CAPABILITY_SETTINGS: &str = "settings.store@1";

pub const CAPABILITY_PLUGIN_STORE: &str = "plugin-store@1";

pub const CAPABILITY_NOTES: &str = "notes.store@1";

pub const HOST_STATE_READ: &str = "state_read";

pub const HOST_STATE_WRITE: &str = "state_write";

pub const HOST_STATE_DELETE: &str = "state_delete";

pub const HOST_NOW_FUNCTION: &str = "now_millis";

pub const HOST_SQL_EXECUTE: &str = "sql_execute";

pub const HOST_SQL_QUERY: &str = "sql_query";

pub const HOST_STORE_INSPECT: &str = "store_inspect";

pub const HOST_STORE_INSTALL: &str = "store_install";

pub const HOST_STORE_UNINSTALL: &str = "store_uninstall";

pub const HOST_STORE_INSTALLED: &str = "store_installed";

pub const HOST_STORE_PLUGINS: &str = "store_plugins";

pub const HOST_STORE_SET_ENABLED: &str = "store_set_enabled";

pub const HOST_STORE_READ: &str = "store_read";

pub const HOST_STORE_FETCH: &str = "store_fetch";

pub const STORE_HOST_FUNCTIONS: &[&str] = &[
    HOST_STORE_INSPECT,
    HOST_STORE_INSTALL,
    HOST_STORE_UNINSTALL,
    HOST_STORE_INSTALLED,
    HOST_STORE_PLUGINS,
    HOST_STORE_SET_ENABLED,
    HOST_STORE_READ,
    HOST_STORE_FETCH,
];

pub const KNOWN_HOST_FUNCTIONS: &[&str] = &[
    HOST_LOG_FUNCTION,
    HOST_NOTIFY_FUNCTION,
    HOST_FS_LIST_DIR,
    HOST_FS_READ_TEXT,
    HOST_FS_READ_BYTES,
    HOST_FS_READ_RANGE,
    HOST_IMPORT_READ_BYTES,
    HOST_FS_WRITE_BYTES,
    HOST_OPEN_FILE,
    HOST_EMIT_EVENT,
    HOST_STATE_READ,
    HOST_STATE_WRITE,
    HOST_STATE_DELETE,
    HOST_NOW_FUNCTION,
    HOST_SQL_EXECUTE,
    HOST_SQL_QUERY,
    HOST_STORE_INSPECT,
    HOST_STORE_INSTALL,
    HOST_STORE_UNINSTALL,
    HOST_STORE_INSTALLED,
    HOST_STORE_PLUGINS,
    HOST_STORE_SET_ENABLED,
    HOST_STORE_READ,
    HOST_STORE_FETCH,
];

pub fn is_known_host_function(function: &str) -> bool {
    KNOWN_HOST_FUNCTIONS.contains(&function)
}
