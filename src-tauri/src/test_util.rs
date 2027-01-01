use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::{env, fs};

static COUNTER: AtomicU32 = AtomicU32::new(0);

pub fn test_root(name: &str) -> PathBuf {
    let dir = env::temp_dir()
        .join(env!("CARGO_PKG_NAME"))
        .join("tests")
        .join(format!("{name}-{}", COUNTER.fetch_add(1, Ordering::SeqCst)));

    reset(&dir);

    dir
}

pub fn reset(dir: &Path) {
    if dir.exists() {
        fs::remove_dir_all(dir).expect("очистка временной директории");
    }
    fs::create_dir_all(dir).expect("создание временной директории");
}

pub fn cleanup(dir: &Path) {
    if dir.exists() {
        fs::remove_dir_all(dir).expect("очистка временной директории");
    }
}
