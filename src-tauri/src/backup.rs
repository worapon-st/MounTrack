//! Copies of the database, and putting one back. Works on files, so it can also
//! rescue a workspace whose database no longer opens.

use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use ts_rs::TS;

use crate::db;
use crate::error::{AppError, Result};

const KEEP: usize = 14;
const PREFIX: &str = "workbench-";
/// Kept beside the database, not in it: it must be readable when the database is
/// not, and restoring an old copy must not change where new copies go.
const LOCATION_FILE: &str = "backup-folder.txt";
const STAMP: &str = "%Y-%m-%dT%H%M%fZ";
const STAMP_LENGTH: usize = "2026-12-23T080000.123Z".len();

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum BackupReason {
    Automatic,
    BeforeUpdate,
    BeforeRestore,
}

impl BackupReason {
    fn suffix(self) -> &'static str {
        match self {
            Self::Automatic => "",
            Self::BeforeUpdate => "-before-update",
            Self::BeforeRestore => "-before-restore",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Backup {
    pub path: String,
    pub made_at: String,
    pub reason: BackupReason,
    #[ts(type = "number")]
    pub bytes: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct BackupStatus {
    pub folder: String,
    pub is_default_folder: bool,
    /// Why the last backup is missing or went to another folder.
    pub problem: Option<String>,
    /// Newest first.
    pub backups: Vec<Backup>,
}

fn default_folder(data_dir: &Path) -> PathBuf {
    data_dir.join("backups")
}

/// The folder I chose, or none.
fn chosen_folder(data_dir: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(data_dir.join(LOCATION_FILE)).ok()?;
    Some(text.trim()).filter(|path| !path.is_empty()).map(PathBuf::from)
}

pub fn status(data_dir: &Path, problem: Option<String>) -> BackupStatus {
    let chosen = chosen_folder(data_dir);
    let usual = default_folder(data_dir);
    let mut backups = list(&usual);
    if let Some(folder) = chosen.as_ref().filter(|folder| **folder != usual) {
        backups.extend(list(folder));
    }
    backups.sort_by(|a, b| b.made_at.cmp(&a.made_at));
    BackupStatus {
        is_default_folder: chosen.is_none(),
        folder: chosen.unwrap_or(usual).display().to_string(),
        problem,
        backups,
    }
}

/// Saves a copy in the chosen folder. If that folder is not there, for example an
/// unplugged drive, the copy goes to the default folder and the second value says so.
pub fn make(data_dir: &Path, conn: &Connection, reason: BackupReason) -> Result<(PathBuf, Option<String>)> {
    let usual = default_folder(data_dir);
    let Some(chosen) = chosen_folder(data_dir) else {
        return Ok((copy_into(&usual, conn, reason)?, None));
    };
    match copy_into(&chosen, conn, reason) {
        Ok(path) => Ok((path, None)),
        Err(error) => {
            let path = copy_into(&usual, conn, reason)?;
            Ok((path, Some(format!("{} The copy was saved in {} instead.", error.message, usual.display()))))
        }
    }
}

/// A copy made while the app runs. It uses its own connection, so the window
/// never waits for it.
pub fn make_now(data_dir: &Path) -> Result<Option<String>> {
    let conn = Connection::open_with_flags(data_dir.join(db::FILE_NAME), OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    Ok(make(data_dir, &conn, BackupReason::Automatic)?.1)
}

/// True when the newest copy is more than a day old, or there is none.
pub fn is_due(data_dir: &Path) -> Result<bool> {
    let yesterday: String = Connection::open_in_memory()?.query_row(
        "SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')",
        [],
        |row| row.get(0),
    )?;
    Ok(status(data_dir, None).backups.first().is_none_or(|newest| newest.made_at < yesterday))
}

/// Changes where copies go. A copy is made there first, so a folder that cannot
/// be used is refused.
pub fn choose_folder(data_dir: &Path, conn: &Connection, folder: Option<&Path>) -> Result<()> {
    let file = data_dir.join(LOCATION_FILE);
    let saved = match folder {
        Some(folder) => {
            copy_into(folder, conn, BackupReason::Automatic)?;
            fs::write(file, folder.display().to_string())
        }
        None if file.exists() => fs::remove_file(file),
        None => Ok(()),
    };
    saved.map_err(|e| AppError::storage(format!("The backup folder could not be remembered. {e}")))
}

/// Replaces the database with `source`. Close it first. The current data is kept:
/// as a backup when it is readable, or renamed when it is damaged.
pub fn restore(data_dir: &Path, source: &Path) -> Result<()> {
    let failed = |e: std::io::Error| {
        AppError::storage(format!("The backup was not restored and your data was not changed. {e}"))
    };
    let current = data_dir.join(db::FILE_NAME);
    let incoming = data_dir.join("restoring.tmp");
    fs::create_dir_all(data_dir).map_err(failed)?;
    fs::copy(source, &incoming)
        .map_err(|e| AppError::storage(format!("{} could not be read. {e}", source.display())))?;
    if let Err(error) = check(&incoming, source) {
        let _ = fs::remove_file(&incoming);
        return Err(error);
    }

    let readable = current.exists()
        && Connection::open_with_flags(&current, OpenFlags::SQLITE_OPEN_READ_WRITE)
            .map_err(AppError::from)
            .and_then(|conn| make(data_dir, &conn, BackupReason::BeforeRestore))
            .is_ok();
    let aside = data_dir.join(format!("workbench-replaced-{}.db", stamp()?));
    move_database(&current, &aside).map_err(failed)?;
    let opened = fs::rename(&incoming, &current).map_err(failed).and_then(|()| db::open(data_dir));
    if let Err(error) = opened {
        let _ = move_database(&current, &incoming);
        move_database(&aside, &current).map_err(failed)?;
        let _ = fs::remove_file(&incoming);
        return Err(error);
    }
    if readable {
        for part in parts(&aside) {
            let _ = fs::remove_file(part);
        }
    }
    Ok(())
}

/// The file and the two that SQLite may keep next to it.
fn parts(database: &Path) -> [PathBuf; 3] {
    ["", "-wal", "-shm"].map(|end| PathBuf::from(format!("{}{end}", database.display())))
}

fn move_database(from: &Path, to: &Path) -> std::io::Result<()> {
    for (from, to) in parts(from).iter().zip(parts(to)) {
        if from.exists() {
            fs::rename(from, to)?;
        }
    }
    Ok(())
}

/// Refuses a file that is damaged, is not ours, or comes from a newer version.
fn check(copy: &Path, source: &Path) -> Result<()> {
    let refuse = |why: &str| AppError::invalid(format!("{} cannot be restored. {why}", source.display()));
    let inspect = || -> rusqlite::Result<(String, u32, bool)> {
        let conn = Connection::open(copy)?;
        Ok((
            conn.query_row("PRAGMA integrity_check(1)", [], |row| row.get(0))?,
            conn.query_row("PRAGMA user_version", [], |row| row.get(0))?,
            conn.table_exists(None, "space")? && conn.table_exists(None, "activity")?,
        ))
    };
    match inspect() {
        Ok((health, version, ours)) if health == "ok" && ours => match version {
            version if version > db::latest_version() => {
                Err(refuse("It was made by a newer version of Workbench. Update the app first."))
            }
            _ => Ok(()),
        },
        Ok((health, ..)) if health == "ok" => Err(refuse("It is not a Workbench backup.")),
        _ => Err(refuse("The file is damaged or is not a Workbench backup. Choose another one.")),
    }
}

fn stamp() -> Result<String> {
    let sql = format!("SELECT strftime('{STAMP}', 'now')");
    Ok(Connection::open_in_memory()?.query_row(&sql, [], |row| row.get(0))?)
}

/// Writes under another name first, so a copy that was cut off is never listed.
fn copy_into(folder: &Path, conn: &Connection, reason: BackupReason) -> Result<PathBuf> {
    let failed = |why: String| {
        AppError::storage(format!("A backup could not be saved in {}. {why}.", folder.display()))
    };
    fs::create_dir_all(folder).map_err(|e| failed(e.to_string()))?;
    let path = folder.join(format!("{PREFIX}{}{}.db", stamp()?, reason.suffix()));
    let unfinished = path.with_extension("tmp");
    let copied = conn
        .execute("VACUUM INTO ?1", [unfinished.to_string_lossy()])
        .map_err(|e| e.to_string())
        .and_then(|_| fs::rename(&unfinished, &path).map_err(|e| e.to_string()));
    if let Err(why) = copied {
        let _ = fs::remove_file(&unfinished);
        return Err(failed(why));
    }
    // A copy that cannot be removed is only clutter.
    for old in list(folder).iter().skip(KEEP) {
        let _ = fs::remove_file(&old.path);
    }
    Ok(path)
}

/// Our own copies in `folder`, newest first. Other files are never touched.
fn list(folder: &Path) -> Vec<Backup> {
    let Ok(entries) = fs::read_dir(folder) else { return Vec::new() };
    let mut backups: Vec<Backup> = entries
        .flatten()
        .filter_map(|entry| {
            let (made_at, reason) = read_name(entry.file_name().to_str()?)?;
            let bytes = entry.metadata().ok()?.len();
            Some(Backup { path: entry.path().display().to_string(), made_at, reason, bytes })
        })
        .collect();
    backups.sort_by(|a, b| b.made_at.cmp(&a.made_at));
    backups
}

/// `workbench-2026-12-23T080000.123Z-before-update.db` holds its own time and reason.
fn read_name(name: &str) -> Option<(String, BackupReason)> {
    let (stamp, suffix) = name.strip_prefix(PREFIX)?.strip_suffix(".db")?.split_at_checked(STAMP_LENGTH)?;
    let reason = [BackupReason::Automatic, BackupReason::BeforeUpdate, BackupReason::BeforeRestore]
        .into_iter()
        .find(|reason| reason.suffix() == suffix)?;
    let shaped = stamp.bytes().enumerate().all(|(i, b)| match i {
        4 | 7 => b == b'-',
        10 => b == b'T',
        17 => b == b'.',
        21 => b == b'Z',
        _ => b.is_ascii_digit(),
    });
    let (day, time) = stamp.split_at_checked(11)?;
    shaped.then(|| (format!("{day}{}:{}:{}", &time[..2], &time[2..4], &time[4..]), reason))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_gives_back_its_time_and_reason() {
        assert_eq!(
            read_name("workbench-2026-12-23T080509.123Z-before-update.db"),
            Some(("2026-12-23T08:05:09.123Z".into(), BackupReason::BeforeUpdate))
        );
        for other in
            ["workbench-notes.db", "workbench-2026-12-23T080509.123Z.tmp", "photo.jpg", "workbench-ก.db"]
        {
            assert_eq!(read_name(other), None, "{other}");
        }
    }
}
