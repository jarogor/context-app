use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

#[derive(Clone)]
pub(super) struct RuntimeRoots {
    pub(super) sandbox_root: Arc<Mutex<SandboxRoot>>,
    pub(super) storage_root: Arc<Mutex<Option<PathBuf>>>,
    pub(super) plugin_store_root: Arc<Mutex<Option<PathBuf>>>,
    pub(super) activation_root: Arc<Mutex<Option<PathBuf>>>,
    pub(super) catalog_dirs: Arc<Mutex<Vec<PathBuf>>>,
    pub(super) sandbox_writable: Arc<Mutex<bool>>,
}

impl RuntimeRoots {
    pub(super) fn new(sandbox_root: PathBuf, catalog_dirs: Vec<PathBuf>) -> Self {
        Self {
            sandbox_root: Arc::new(Mutex::new(SandboxRoot::new(sandbox_root))),
            storage_root: Arc::new(Mutex::new(None)),
            plugin_store_root: Arc::new(Mutex::new(None)),
            activation_root: Arc::new(Mutex::new(None)),
            catalog_dirs: Arc::new(Mutex::new(catalog_dirs)),
            sandbox_writable: Arc::new(Mutex::new(false)),
        }
    }

    pub(super) fn storage_root(&self) -> Result<PathBuf, String> {
        self.storage_root
            .lock()
            .map_err(|_| "служебное хранилище недоступно".to_string())?
            .clone()
            .ok_or_else(|| "служебное хранилище не настроено".to_string())
    }

    pub(super) fn store_root(&self) -> Result<PathBuf, extism::Error> {
        self.plugin_store_root
            .lock()
            .map_err(|_| extism::Error::msg("корень стора плагинов недоступен"))?
            .clone()
            .ok_or_else(|| extism::Error::msg("корень стора плагинов не настроен"))
    }

    pub(super) fn host_state(&self, plugin_id: &str) -> HostState {
        HostState {
            roots: self.clone(),
            plugin_id: plugin_id.to_string(),
            sqlite: Arc::new(Mutex::new(None)),
        }
    }
}

#[derive(Clone)]
pub(super) struct SandboxRoot {
    path: PathBuf,
    canonical: Option<PathBuf>,
}

impl SandboxRoot {
    pub(super) fn new(path: PathBuf) -> Self {
        Self {
            path,
            canonical: None,
        }
    }

    pub(super) fn canonical_or_self(&mut self) -> PathBuf {
        match self.canonical() {
            Ok(path) => path,
            Err(_) => self.path.clone(),
        }
    }

    fn canonical(&mut self) -> io::Result<PathBuf> {
        if let Some(cached) = &self.canonical {
            return Ok(cached.clone());
        }
        let canonical = self.path.canonicalize().map_err(|error| {
            io::Error::new(
                io::ErrorKind::PermissionDenied,
                format!("корень недоступен: {error}"),
            )
        })?;
        self.canonical = Some(canonical.clone());
        Ok(canonical)
    }
}

#[derive(Clone)]
pub(super) struct HostState {
    pub(super) roots: RuntimeRoots,
    pub(super) plugin_id: String,
    pub(super) sqlite: Arc<Mutex<Option<rusqlite::Connection>>>,
}

impl HostState {
    pub(super) fn storage_root(&self) -> Result<PathBuf, String> {
        self.roots.storage_root()
    }

    pub(super) fn store_root(&self) -> Result<PathBuf, extism::Error> {
        self.roots.store_root()
    }
}

pub(crate) fn resolve_storage_key(state: &HostState, key: &str) -> io::Result<PathBuf> {
    if key.is_empty()
        || key == "."
        || key == ".."
        || key.contains('/')
        || key.contains('\\')
        || Path::new(key).is_absolute()
    {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "некорректный ключ storage",
        ));
    }
    let root = state
        .storage_root()
        .map_err(|message| io::Error::new(io::ErrorKind::PermissionDenied, message))?;
    Ok(root.join(key))
}

pub(crate) fn resolve_sandboxed(
    root: &Arc<Mutex<SandboxRoot>>,
    relative: &str,
) -> io::Result<PathBuf> {
    let mut root = root
        .lock()
        .map_err(|_| io::Error::other("песочный корень недоступен"))?;
    let root_path = root.canonical()?;
    let candidate = root_path.join(relative).canonicalize().map_err(|error| {
        io::Error::new(
            io::ErrorKind::NotFound,
            format!("путь не существует: {error}"),
        )
    })?;
    if !candidate.starts_with(&root_path) {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "путь вне песочницы",
        ));
    }
    Ok(candidate)
}

pub(crate) fn resolve_sandboxed_for_write(
    root: &Arc<Mutex<SandboxRoot>>,
    relative: &str,
) -> io::Result<PathBuf> {
    if relative.is_empty()
        || Path::new(relative).is_absolute()
        || Path::new(relative)
            .components()
            .any(|component| matches!(component, std::path::Component::ParentDir))
    {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "путь вне песочницы",
        ));
    }
    let mut root = root
        .lock()
        .map_err(|_| io::Error::other("песочный корень недоступен"))?;
    let root_path = root.canonical()?;
    let candidate = root_path.join(relative);
    let parent = candidate
        .parent()
        .ok_or_else(|| io::Error::new(io::ErrorKind::PermissionDenied, "путь вне песочницы"))?
        .canonicalize()?;
    if !parent.starts_with(&root_path) {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "путь вне песочницы",
        ));
    }
    Ok(candidate)
}
