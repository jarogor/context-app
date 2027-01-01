use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use crate::plugin::Severity;

pub const DIAGNOSTICS_FILE_NAME: &str = "diagnostics.log";

const MAX_BYTES: u64 = 1_024 * 1_024;

const KEEP_RATIO: f64 = 0.5;

struct Diagnostics {
    path: PathBuf,
    lock: Mutex<()>,
}

static DIAGNOSTICS: OnceLock<Mutex<Option<Diagnostics>>> = OnceLock::new();

fn slot() -> &'static Mutex<Option<Diagnostics>> {
    DIAGNOSTICS.get_or_init(|| Mutex::new(None))
}

pub fn init(state_root: &Path) {
    let path = state_root.join(DIAGNOSTICS_FILE_NAME);
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(mut current) = slot().lock() {
        *current = Some(Diagnostics {
            path,
            lock: Mutex::new(()),
        });
    }
}

pub fn path() -> Option<PathBuf> {
    slot()
        .lock()
        .ok()
        .and_then(|current| current.as_ref().map(|item| item.path.clone()))
}

pub fn is_ready() -> bool {
    slot()
        .lock()
        .map(|current| current.is_some())
        .unwrap_or(false)
}

pub fn read() -> Option<String> {
    let path = path()?;
    std::fs::read_to_string(path).ok()
}

pub fn timestamp_for_report() -> String {
    utc_timestamp()
}

pub fn file_stamp() -> String {
    let stamp = utc_timestamp();
    let compact: String = stamp
        .chars()
        .filter(|symbol| symbol.is_ascii_digit())
        .collect();
    format!("{}-{}", &compact[0..8], &compact[8..14])
}

pub fn record(severity: Severity, message: &str, source: &str, details: &serde_json::Value) {
    let Ok(current) = slot().lock() else {
        return;
    };
    let Some(diagnostics) = current.as_ref() else {
        return;
    };
    let Ok(_guard) = diagnostics.lock.lock() else {
        return;
    };
    let line = format_line(severity, message, source, details);
    if append(&diagnostics.path, &line).is_err() {}
}

fn format_line(
    severity: Severity,
    message: &str,
    source: &str,
    details: &serde_json::Value,
) -> String {
    let details = if details
        .as_object()
        .map(|object| object.is_empty())
        .unwrap_or(true)
    {
        String::new()
    } else {
        format!(" {}", details)
    };
    format!(
        "{} {:<5} [{}] {}{}\n",
        utc_timestamp(),
        severity_name(severity),
        source,
        message,
        details
    )
}

fn severity_name(severity: Severity) -> &'static str {
    match severity {
        Severity::Error => "ERROR",
        Severity::Warn => "WARN",
        Severity::Info => "INFO",
        Severity::Debug => "DEBUG",
        Severity::Trace => "TRACE",
    }
}

fn utc_timestamp() -> String {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let total_seconds = now.as_secs();
    let millis = now.subsec_millis();
    let (year, month, day) = civil_from_days((total_seconds / 86_400) as i64);
    let seconds_of_day = total_seconds % 86_400;
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{millis:03}Z",
        seconds_of_day / 3600,
        (seconds_of_day % 3600) / 60,
        seconds_of_day % 60
    )
}

fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let day_of_era = (z - era * 146_097) as u64;
    let year_of_era =
        (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let year = year_of_era as i64 + era * 400;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let mp = (5 * day_of_year + 2) / 153;
    let day = (day_of_year - (153 * mp + 2) / 5 + 1) as u32;
    let month = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if month <= 2 { year + 1 } else { year }, month, day)
}

fn append(path: &Path, line: &str) -> std::io::Result<()> {
    let size = std::fs::metadata(path).map(|meta| meta.len()).unwrap_or(0);
    if size + line.len() as u64 > MAX_BYTES {
        rotate(path)?;
    }
    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)?;
    file.write_all(line.as_bytes())
}

fn rotate(path: &Path) -> std::io::Result<()> {
    let content = std::fs::read_to_string(path).unwrap_or_default();
    let mut keep_from = (content.len() as f64 * (1.0 - KEEP_RATIO)) as usize;
    while keep_from > 0 && !content.is_char_boundary(keep_from) {
        keep_from -= 1;
    }
    if keep_from > 0 {
        keep_from = content[keep_from..]
            .find('\n')
            .map(|offset| keep_from + offset + 1)
            .unwrap_or(content.len());
    }
    let mut file = std::fs::File::create(path)?;
    file.write_all(&content.as_bytes()[keep_from..])
}

#[cfg(test)]
#[path = "diagnostics_tests.rs"]
mod tests;
