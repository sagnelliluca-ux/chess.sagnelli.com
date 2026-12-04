//! SQLite access layer: connection management, versioned migrations and
//! repository queries. A single connection is guarded by a Mutex; all access
//! runs through the `Db` handle stored in Tauri state.

pub mod repo;

use crate::error::{AppError, AppResult};
use rusqlite::Connection;
use std::path::Path;
use std::sync::Mutex;

/// Ordered list of migrations. Index + 1 == target `user_version`.
const MIGRATIONS: &[&str] = &[include_str!("../../migrations/001_initial.sql")];

pub struct Db {
    pub conn: Mutex<Connection>,
}

impl Db {
    /// Open (or create) the database at `path` and run pending migrations.
    pub fn open(path: &Path) -> AppResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)
            .map_err(|e| AppError::Database(format!("open {}: {e}", path.display())))?;
        Self::configure(&conn)?;
        let db = Db {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        db.ensure_seed()?;
        Ok(db)
    }

    /// Open an in-memory database (used by tests).
    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        Self::configure(&conn)?;
        let db = Db {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        db.ensure_seed()?;
        Ok(db)
    }

    fn configure(conn: &Connection) -> AppResult<()> {
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 5000;",
        )?;
        Ok(())
    }

    /// Apply migrations whose index is beyond the current `user_version`.
    fn migrate(&self) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let current: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        let mut version = current;
        for (i, sql) in MIGRATIONS.iter().enumerate() {
            let target = (i + 1) as i64;
            if target > version {
                let tx = conn.unchecked_transaction()?;
                tx.execute_batch(sql)
                    .map_err(|e| AppError::Database(format!("migration {target} failed: {e}")))?;
                tx.commit()?;
                version = target;
                tracing::info!("applied migration {target}");
            }
        }
        conn.pragma_update(None, "user_version", version)?;
        Ok(())
    }

    /// Insert the default profile + settings rows on first run.
    fn ensure_seed(&self) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let has_user: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))?;
        if has_user == 0 {
            let now = now_iso();
            conn.execute(
                "INSERT INTO users (id, name, avatar, rating, rating_deviation, rating_volatility, estimated_rating, created_at)
                 VALUES (1, 'Jugador', NULL, 1200, 350, 0.06, 1200, ?1)",
                [&now],
            )?;
        }
        let has_settings: i64 =
            conn.query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0))?;
        if has_settings == 0 {
            let defaults = serde_json::to_string(&crate::models::AppSettings::default())?;
            conn.execute(
                "INSERT INTO settings (id, data) VALUES (1, ?1)",
                [&defaults],
            )?;
        }
        let has_rating: i64 =
            conn.query_row("SELECT COUNT(*) FROM rating_history", [], |r| r.get(0))?;
        if has_rating == 0 {
            let now = now_iso();
            conn.execute(
                "INSERT INTO rating_history (at, rating, rating_deviation, game_id) VALUES (?1, 1200, 350, NULL)",
                [&now],
            )?;
        }
        Ok(())
    }

    /// Current schema version (for diagnostics / tests).
    pub fn version(&self) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        Ok(conn.query_row("PRAGMA user_version", [], |r| r.get(0))?)
    }
}

/// RFC3339 UTC timestamp without external chrono dependency.
pub fn now_iso() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let dur = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let secs = dur.as_secs() as i64;
    let millis = dur.subsec_millis();
    format_iso(secs, millis)
}

/// Format seconds-since-epoch as an ISO-8601 UTC string. Minimal, allocation-light.
fn format_iso(secs: i64, millis: u32) -> String {
    // Days since epoch and seconds within the day.
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (h, m, s) = (rem / 3600, (rem % 3600) / 60, rem % 60);
    let (y, mo, d) = civil_from_days(days);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
        y, mo, d, h, m, s, millis
    )
}

/// Howard Hinnant's days->civil algorithm.
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_bring_schema_to_latest_version() {
        let db = Db::open_in_memory().unwrap();
        assert_eq!(db.version().unwrap(), MIGRATIONS.len() as i64);
    }

    #[test]
    fn seed_creates_default_profile_and_settings() {
        let db = Db::open_in_memory().unwrap();
        let profile = repo::get_profile(&db).unwrap();
        assert_eq!(profile.id, 1);
        assert_eq!(profile.rating, 1200.0);
        let settings = repo::get_settings(&db).unwrap();
        assert_eq!(settings.locale, "es");
    }

    #[test]
    fn iso_timestamp_has_expected_shape() {
        // 2021-01-01T00:00:00 UTC == 1609459200
        assert_eq!(&format_iso(1_609_459_200, 0), "2021-01-01T00:00:00.000Z");
    }
}
