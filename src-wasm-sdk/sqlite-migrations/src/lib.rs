use std::fmt;

#[derive(Debug, Clone, Copy)]
pub struct Migration {
    pub version: i64,
    pub sql: &'static str,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    UpToDate,
    Migrated(i64),
    Rebuild,
}

impl fmt::Display for Outcome {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Outcome::UpToDate => write!(f, "схема актуальна"),
            Outcome::Migrated(version) => write!(f, "схема обновлена до версии {version}"),
            Outcome::Rebuild => write!(f, "нужна полная перестройка индекса"),
        }
    }
}

pub fn latest_version(migrations: &[Migration]) -> i64 {
    migrations
        .iter()
        .map(|migration| migration.version)
        .max()
        .unwrap_or(0)
}

pub fn apply<E, Q>(migrations: &[Migration], execute: E, query: Q) -> Result<Outcome, String>
where
    E: Fn(&str) -> Result<(), String>,
    Q: Fn(&str) -> Result<String, String>,
{
    let latest = latest_version(migrations);
    let current = read_version(&query)?;
    if current > latest {
        return Ok(Outcome::Rebuild);
    }
    let mut pending: Vec<&Migration> = migrations
        .iter()
        .filter(|migration| migration.version > current)
        .collect();
    if pending.is_empty() {
        return Ok(Outcome::UpToDate);
    }
    pending.sort_by_key(|migration| migration.version);
    let mut version = current;
    for migration in pending {
        execute("BEGIN")?;
        if let Err(error) = execute(migration.sql) {
            let _ = execute("ROLLBACK");
            return Err(error);
        }
        if let Err(error) = execute(&format!("PRAGMA user_version = {}", migration.version)) {
            let _ = execute("ROLLBACK");
            return Err(error);
        }
        execute("COMMIT")?;
        version = migration.version;
    }
    Ok(Outcome::Migrated(version))
}

fn read_version<Q>(query: &Q) -> Result<i64, String>
where
    Q: Fn(&str) -> Result<String, String>,
{
    let raw = query("PRAGMA user_version")?;
    let rows: Vec<serde_json::Value> =
        serde_json::from_str(&raw).map_err(|error| error.to_string())?;
    Ok(rows
        .first()
        .and_then(|row| row.get("user_version"))
        .and_then(serde_json::Value::as_i64)
        .unwrap_or(0))
}

#[cfg(test)]
#[path = "lib_tests.rs"]
mod tests;
