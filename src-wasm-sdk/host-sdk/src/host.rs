pub trait Host {
    fn state_read(&self, key: &str) -> Result<Option<String>, String>;
    fn state_write(&self, key: &str, value: &str) -> Result<(), String>;
    fn emit_event(&self, name: &str, payload: &str) -> Result<(), String>;
    fn now_millis(&self) -> i64 {
        0
    }

    fn import_read_bytes(&self, _path: &str) -> Result<Vec<u8>, String> {
        Err("чтение файла импорта не поддерживается".to_string())
    }
}
