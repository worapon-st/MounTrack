use std::path::Path;

use rusqlite::{Connection, ErrorCode};
use rusqlite_migration::{Error as MigrationError, M, MigrationDefinitionError, Migrations};

use crate::error::{AppError, Result};

pub const FILE_NAME: &str = "workbench.db";

/// Numbered and append-only. Never edit one that has been committed.
fn migrations() -> Migrations<'static> {
    Migrations::new(vec![M::up(include_str!("../migrations/001_foundation.sql"))])
}

/// Opens the database in `dir`, creating both if needed, and brings it up to date.
/// A failure says which file, why, and what to do. The file is never replaced.
pub fn open(dir: &Path) -> Result<Connection> {
    let path = dir.join(FILE_NAME);
    let explain = |reason: String| {
        AppError::storage(format!("The database at {} could not be opened. {reason}", path.display()))
    };
    let explain_sqlite = |error: rusqlite::Error| match error.sqlite_error_code() {
        Some(ErrorCode::NotADatabase | ErrorCode::DatabaseCorrupt) => explain(
            "The file is damaged or is not a database. It was left as it is. Put a good copy in its \
             place, or move it away to start with an empty workspace."
                .into(),
        ),
        Some(ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked) => {
            explain("Another program is using it. Close that program first.".into())
        }
        _ => explain(format!("The reason given was: {error}.")),
    };

    std::fs::create_dir_all(dir).map_err(|e| explain(format!("The folder is not available: {e}.")))?;
    let mut conn = Connection::open(&path).map_err(explain_sqlite)?;
    conn.execute_batch(
        "PRAGMA busy_timeout = 5000;
         PRAGMA journal_mode = WAL;
         PRAGMA synchronous = FULL;
         PRAGMA foreign_keys = ON;",
    )
    .map_err(explain_sqlite)?;

    migrations().to_latest(&mut conn).map_err(|error| match error {
        MigrationError::MigrationDefinition(MigrationDefinitionError::DatabaseTooFarAhead) => {
            explain("It was made by a newer version of Workbench. Update the app to open it.".into())
        }
        other => explain(format!("The reason given was: {other}.")),
    })?;
    Ok(conn)
}
