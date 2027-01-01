use std::sync::OnceLock;
use std::time::Instant;

const TIMING_ENV: &str = "TEXTURE_STARTUP_TIMING";

static START: OnceLock<Instant> = OnceLock::new();

fn enabled() -> bool {
    std::env::var_os(TIMING_ENV).is_some()
}

pub(crate) fn mark_start() {
    let _ = START.set(Instant::now());
}

pub(crate) fn mark(stage: &str) {
    if !enabled() {
        return;
    }
    let elapsed = START.get().map(Instant::elapsed).unwrap_or_default();
    eprintln!("[startup] {stage}: {:.3}s", elapsed.as_secs_f64());
}
