use std::sync::atomic::{AtomicU8, Ordering};

#[derive(
    Debug,
    Clone,
    Copy,
    PartialEq,
    Eq,
    PartialOrd,
    Ord,
    serde::Serialize,
    serde::Deserialize,
    Default,
)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warn,
    #[default]
    Info,
    Debug,
    Trace,
}

impl Severity {
    pub fn parse(value: &str) -> Option<Self> {
        match value.to_ascii_lowercase().as_str() {
            "error" => Some(Self::Error),
            "warn" | "warning" => Some(Self::Warn),
            "info" => Some(Self::Info),
            "debug" => Some(Self::Debug),
            "trace" => Some(Self::Trace),
            _ => None,
        }
    }

    pub fn allows(self, threshold: Self) -> bool {
        self <= threshold
    }

    fn as_u8(self) -> u8 {
        self as u8
    }

    fn from_u8(value: u8) -> Self {
        match value {
            0 => Self::Error,
            1 => Self::Warn,
            2 => Self::Info,
            3 => Self::Debug,
            _ => Self::Trace,
        }
    }
}

static LOG_LEVEL: AtomicU8 = AtomicU8::new(Severity::Info as u8);

pub fn log_level() -> Severity {
    Severity::from_u8(LOG_LEVEL.load(Ordering::Relaxed))
}

pub fn set_log_level(severity: Severity) {
    LOG_LEVEL.store(severity.as_u8(), Ordering::Relaxed);
}

#[derive(Clone, Copy, Default)]
pub struct EventBus;

impl EventBus {
    pub fn new() -> Self {
        Self
    }

    pub fn publish(
        &self,
        severity: Severity,
        message: impl Into<String>,
        source: impl Into<String>,
        details: serde_json::Value,
    ) {
        let message = message.into();
        let source = source.into();
        crate::plugin::diagnostics::record(severity, &message, &source, &details);
    }
}

static GLOBAL_BUS: std::sync::OnceLock<EventBus> = std::sync::OnceLock::new();

pub fn get_bus() -> &'static EventBus {
    GLOBAL_BUS.get_or_init(EventBus::new)
}

#[cfg(test)]
#[path = "bus_tests.rs"]
mod tests;
