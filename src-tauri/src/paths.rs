use std::path::PathBuf;

pub fn manifest_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

pub fn project_root() -> PathBuf {
    manifest_dir()
        .parent()
        .expect("родитель папки src-tauri")
        .to_path_buf()
}

pub fn dev_data_dir() -> PathBuf {
    project_root().join("dev_data")
}

pub fn resources_dir() -> PathBuf {
    manifest_dir().join("resources")
}
