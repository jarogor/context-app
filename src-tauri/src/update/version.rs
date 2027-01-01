use semver::Version;

pub fn platform_key() -> String {
    format!("{}-{}", os_name(), arch_name())
}

fn os_name() -> &'static str {
    match std::env::consts::OS {
        "macos" => "darwin",
        other => other,
    }
}

fn arch_name() -> &'static str {
    match std::env::consts::ARCH {
        "x86" => "i686",
        "arm" => "armv7",
        other => other,
    }
}

pub fn is_newer(current: &str, candidate: &str) -> Result<bool, String> {
    let current = parse(current)?;
    let candidate = parse(candidate)?;
    Ok(candidate > current)
}

pub fn parse(value: &str) -> Result<Version, String> {
    let normalized = value.trim().trim_start_matches('v');
    Version::parse(normalized).map_err(|error| format!("некорректная версия {value}: {error}"))
}

#[cfg(test)]
#[path = "version_tests.rs"]
mod tests;
