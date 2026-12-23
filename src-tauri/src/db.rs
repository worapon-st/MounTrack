use std::path::Path;

use rusqlite::{Connection, ErrorCode, Transaction, params};
use rusqlite_migration::{
    Error as MigrationError, HookError, HookResult, M, MigrationDefinitionError, Migrations,
};
use uuid::Uuid;

use crate::backup::{self, BackupReason};
use crate::error::{AppError, Result};
use crate::sort_key;

pub const FILE_NAME: &str = "workbench.db";

/// Numbered and append-only. Never edit one that has been committed.
fn steps() -> Vec<M<'static>> {
    vec![
        M::up(include_str!("../migrations/001_foundation.sql")),
        M::up_with_hook(include_str!("../migrations/002_tasks.sql"), first_statuses),
        M::up(include_str!("../migrations/003_docs.sql")),
        M::up(include_str!("../migrations/004_recurrence.sql")),
        M::up(include_str!("../migrations/005_time_entry.sql")),
        M::up(include_str!("../migrations/006_more_layouts.sql")),
        M::up(include_str!("../migrations/007_dependency.sql")),
        M::up(include_str!("../migrations/008_message.sql")),
        M::up(include_str!("../migrations/009_comment.sql")),
        M::up(include_str!("../migrations/010_agent.sql")),
    ]
}

/// Part of migration 002: a space made before there were statuses gets the first set.
fn first_statuses(tx: &Transaction) -> HookResult {
    let spaces: Vec<String> = tx
        .prepare("SELECT id FROM space")?
        .query_map([], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    let mut key = None;
    for space in spaces {
        for (name, category) in
            [("To do", "notStarted"), ("In progress", "active"), ("Review", "active"), ("Done", "done")]
        {
            let next = sort_key::between(key.as_deref(), None).map_err(|e| HookError::Hook(e.message))?;
            tx.execute(
                "INSERT INTO status (id, space_id, name, category, sort_key, created_at, updated_at)
                 SELECT ?1, ?2, ?3, ?4, ?5, created_at, created_at FROM space WHERE id = ?2",
                params![Uuid::now_v7().to_string(), space, name, category, next],
            )?;
            key = Some(next);
        }
    }
    Ok(())
}

pub fn latest_version() -> u32 {
    steps().len() as u32
}

/// Opens the database in `dir`, creating both if needed, and brings it up to date.
/// A failure says which file, why, and what to do. The file is never replaced.
pub fn open(dir: &Path) -> Result<Connection> {
    open_with(dir, steps())
}

fn open_with(dir: &Path, steps: Vec<M>) -> Result<Connection> {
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
    // The service has more statements than the default 16. Keeping them prepared makes edits faster.
    conn.set_prepared_statement_cache_capacity(200);
    conn.execute_batch(
        "PRAGMA busy_timeout = 5000;
         PRAGMA journal_mode = WAL;
         PRAGMA synchronous = FULL;
         PRAGMA foreign_keys = ON;",
    )
    .map_err(explain_sqlite)?;

    // An update changes the shape of real data, so it does not start without a copy.
    let version: u32 = conn.query_row("PRAGMA user_version", [], |row| row.get(0)).map_err(explain_sqlite)?;
    if (1..steps.len() as u32).contains(&version) {
        backup::make(dir, &conn, BackupReason::BeforeUpdate).map_err(|error| {
            explain(format!("It needs an update, and that waits for a backup. {}", error.message))
        })?;
    }
    Migrations::new(steps).to_latest(&mut conn).map_err(|error| match error {
        MigrationError::MigrationDefinition(MigrationDefinitionError::DatabaseTooFarAhead) => {
            explain("It was made by a newer version of Workbench. Update the app to open it.".into())
        }
        other => explain(format!("The reason given was: {other}.")),
    })?;
    Ok(conn)
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    const ONE: &str =
        "CREATE TABLE space (id TEXT); CREATE TABLE activity (id TEXT); INSERT INTO space VALUES ('kept');";
    const TWO: &str = "DELETE FROM space;";

    fn spaces(conn: &Connection) -> i64 {
        conn.query_row("SELECT count(*) FROM space", [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn an_update_saves_a_copy_of_the_old_data_first_and_only_then() {
        let dir = tempfile::tempdir().unwrap();
        drop(open_with(dir.path(), vec![M::up(ONE)]).unwrap());
        assert_eq!(backup::status(dir.path(), None).backups, [], "a new database needs no copy");

        assert_eq!(spaces(&open_with(dir.path(), vec![M::up(ONE), M::up(TWO)]).unwrap()), 0);
        let saved = backup::status(dir.path(), None).backups;
        assert_eq!(saved.len(), 1);
        assert_eq!(saved[0].reason, BackupReason::BeforeUpdate);
        assert_eq!(spaces(&Connection::open(&saved[0].path).unwrap()), 1);

        drop(open_with(dir.path(), vec![M::up(ONE), M::up(TWO)]).unwrap());
        assert_eq!(backup::status(dir.path(), None).backups, saved, "nothing to update, nothing to copy");
    }

    #[test]
    fn an_update_does_not_start_when_no_copy_can_be_saved() {
        let dir = tempfile::tempdir().unwrap();
        drop(open_with(dir.path(), vec![M::up(ONE)]).unwrap());
        std::fs::write(dir.path().join("backups"), "a file where the folder should be").unwrap();
        let error = open_with(dir.path(), vec![M::up(ONE), M::up(TWO)]).unwrap_err();
        assert!(error.message.contains("waits for a backup"), "{}", error.message);
        assert_eq!(spaces(&Connection::open(dir.path().join(FILE_NAME)).unwrap()), 1);
    }
}
