use std::io;
use std::path::PathBuf;

#[derive(Debug)]
pub enum PluginError {
    Io(io::Error),
    InvalidManifest { dir: PathBuf, reason: String },
    UnsupportedContract { dir: PathBuf, version: u32 },
    ModuleNotFound { dir: PathBuf, module: String },
    Build { dir: PathBuf, message: String },
    MissingExport { dir: PathBuf, function: String },
    Call { plugin: String, message: String },
    UnknownPlugin(String),
    Package { reason: String },
    ViewerResource { plugin: String, message: String },
    MissingCapability(String),
    Dependency { plugin: String, capability: String },
    DependencyCycle(String),
}

impl PluginError {
    pub fn runtime(message: impl Into<String>) -> Self {
        Self::Call {
            plugin: "runtime".to_string(),
            message: message.into(),
        }
    }

    pub fn call(plugin: impl Into<String>, message: impl Into<String>) -> Self {
        Self::Call {
            plugin: plugin.into(),
            message: message.into(),
        }
    }
}

impl From<io::Error> for PluginError {
    fn from(value: io::Error) -> Self {
        Self::Io(value)
    }
}

impl std::fmt::Display for PluginError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Io(err) => write!(f, "ошибка ввода-вывода: {err}"),
            Self::InvalidManifest { dir, reason } => {
                write!(
                    f,
                    "некорректный манифест плагина в {}: {reason}",
                    dir.display()
                )
            }
            Self::UnsupportedContract { dir, version } => {
                write!(
                    f,
                    "неподдерживаемая версия контракта {} в плагине {}",
                    version,
                    dir.display()
                )
            }
            Self::ModuleNotFound { dir, module } => {
                write!(f, "модуль {module} не найден в {}", dir.display())
            }
            Self::Build { dir, message } => {
                write!(f, "ошибка загрузки плагина {}: {message}", dir.display())
            }
            Self::MissingExport { dir, function } => {
                write!(
                    f,
                    "плагин {} не экспортирует функцию {function}",
                    dir.display()
                )
            }
            Self::Call { plugin, message } => {
                write!(f, "вызов плагина {plugin} завершился ошибкой: {message}")
            }
            Self::UnknownPlugin(name) => write!(f, "плагин {name} не загружен"),
            Self::Package { reason } => write!(f, "ошибка пакета плагина: {reason}"),
            Self::ViewerResource { plugin, message } => {
                write!(f, "ошибка модуля рисования плагина {plugin}: {message}")
            }
            Self::MissingCapability(capability) => {
                write!(
                    f,
                    "capability {capability} не предоставлена ни одним плагином"
                )
            }
            Self::Dependency { plugin, capability } => write!(
                f,
                "плагин {plugin} требует недоступную capability {capability}"
            ),
            Self::DependencyCycle(plugin) => {
                write!(f, "обнаружен цикл зависимостей плагина {plugin}")
            }
        }
    }
}

impl std::error::Error for PluginError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Io(err) => Some(err),
            _ => None,
        }
    }
}
