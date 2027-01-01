use crate::models::DirEntry;

pub trait Fs {
    fn list_dir(&self, path: &str) -> Result<Vec<DirEntry>, String>;

    fn read_bytes(&self, path: &str) -> Result<Vec<u8>, String>;

    fn read_range(&self, _path: &str, _offset: u64, _length: u64) -> Result<Vec<u8>, String> {
        Err("чтение части файла не поддерживается".to_string())
    }

    fn open_file(&self, path: &str) -> Result<(), String>;

    fn state_delete(&self, key: &str) -> Result<(), String>;

    fn sql_execute(&self, sql: &str, params: &str) -> Result<(), String>;

    fn sql_query(&self, sql: &str, params: &str) -> Result<String, String>;

    fn emit_event(&self, name: &str, payload: &str) -> Result<(), String>;

    fn import_read_bytes(&self, _path: &str) -> Result<Vec<u8>, String> {
        Err("чтение файла импорта не поддерживается".to_string())
    }

    fn write_bytes(&self, _path: &str, _bytes: &[u8]) -> Result<(), String> {
        Err("запись файла не поддерживается".to_string())
    }

    fn now_millis(&self) -> Option<i64> {
        None
    }
}
