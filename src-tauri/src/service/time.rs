//! Time spent on tasks. The timer is an entry without an end, kept in the database,
//! so it goes on while the app is closed.

use rusqlite::{Connection, OptionalExtension, Row, params};
use serde_json::Value;

use super::change::{Change, gone, row};
use crate::error::{AppError, Result};
use crate::model::{ItemKind, TimeEntry};

const COLUMNS: &str = "id, task_id, started_at, ended_at";

fn from_row(row: &Row) -> rusqlite::Result<TimeEntry> {
    Ok(TimeEntry { id: row.get(0)?, task_id: row.get(1)?, started_at: row.get(2)?, ended_at: row.get(3)? })
}

/// The timer that runs, if any.
pub(super) fn running(conn: &Connection) -> Result<Option<TimeEntry>> {
    let sql = format!("SELECT {COLUMNS} FROM time_entry WHERE ended_at IS NULL AND deleted_at IS NULL");
    Ok(conn.prepare_cached(&sql)?.query_row([], from_row).optional()?)
}

/// All entries of a task, the newest first.
pub(super) fn of_task(conn: &Connection, task: &str) -> Result<Vec<TimeEntry>> {
    let sql = format!(
        "SELECT {COLUMNS} FROM time_entry WHERE task_id = ? AND deleted_at IS NULL ORDER BY started_at DESC, id DESC"
    );
    Ok(conn.prepare_cached(&sql)?.query_map([task], from_row)?.collect::<rusqlite::Result<_>>()?)
}

/// Every entry that has a part between two moments, the oldest first.
pub fn between(conn: &Connection, from: &str, to: &str) -> Result<Vec<TimeEntry>> {
    let sql = format!(
        "SELECT {COLUMNS} FROM time_entry
         WHERE started_at < ?2 AND (ended_at IS NULL OR ended_at > ?1) AND deleted_at IS NULL
           AND task_id IN (SELECT id FROM live_task)
         ORDER BY started_at, id"
    );
    Ok(conn
        .prepare_cached(&sql)?
        .query_map([moment(conn, from)?, moment(conn, to)?], from_row)?
        .collect::<rusqlite::Result<_>>()?)
}

/// Starts the timer on a task and stops the one that ran.
pub(super) fn start(change: &Change, task: &str) -> Result<String> {
    change.text(ItemKind::Task, task, "id")?;
    if let Some(timer) = running(change.tx)? {
        if timer.task_id == task {
            return Ok(timer.id);
        }
        end(change, &timer)?;
    }
    let none: Option<String> = None;
    change.insert(ItemKind::TimeEntry, row! { "task_id": task, "started_at": change.at, "ended_at": none })
}

pub(super) fn stop(change: &Change) -> Result<()> {
    let timer = running(change.tx)?.ok_or_else(|| AppError::invalid("No timer is running."))?;
    end(change, &timer)
}

fn end(change: &Change, timer: &TimeEntry) -> Result<()> {
    // The clock of the computer may have been set back since.
    let at = change.at.as_str().max(&timer.started_at);
    change.update(ItemKind::TimeEntry, &timer.id, row! { "ended_at": at })
}

/// A task that is finished needs no timer.
pub(super) fn stop_on(change: &Change, task: &str) -> Result<()> {
    match running(change.tx)?.filter(|timer| timer.task_id == task) {
        Some(timer) => end(change, &timer),
        None => Ok(()),
    }
}

/// A timer whose task is in Trash, directly or with its list, would go on unseen.
pub(super) fn stop_if_hidden(change: &Change) -> Result<()> {
    let Some(timer) = running(change.tx)? else { return Ok(()) };
    let shows: bool = change.tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM live_task WHERE id = ?)",
        [&timer.task_id],
        |row| row.get(0),
    )?;
    if shows { Ok(()) } else { end(change, &timer) }
}

pub(super) fn add(change: &Change, task: &str, started: &str, ended: &str) -> Result<String> {
    change.text(ItemKind::Task, task, "id")?;
    let (started, ended) = valid(change, started, Some(ended))?;
    change.insert(ItemKind::TimeEntry, row! { "task_id": task, "started_at": started, "ended_at": ended })
}

/// The timer that runs can get another start. It has no end until it is stopped.
pub(super) fn edit(change: &Change, id: &str, started: &str, ended: Option<&str>) -> Result<()> {
    let running = change.text(ItemKind::TimeEntry, id, "ended_at")?.is_none();
    if running != ended.is_none() {
        return Err(AppError::invalid(if running { "Stop the timer first." } else { "Say when it ended." }));
    }
    let (started, ended) = valid(change, started, ended)?;
    change.update(ItemKind::TimeEntry, id, row! { "started_at": started, "ended_at": ended })
}

fn valid(change: &Change, started: &str, ended: Option<&str>) -> Result<(String, Option<String>)> {
    let started = moment(change.tx, started)?;
    let ended = ended.map(|ended| moment(change.tx, ended)).transpose()?;
    if ended.as_ref().is_some_and(|ended| *ended <= started) {
        return Err(AppError::invalid("It has to end after it starts."));
    }
    // The form says “now” a moment before it is saved, and both clocks are the same one.
    if ended.as_ref().unwrap_or(&started) > &change.at {
        return Err(AppError::invalid("That is in the future. Only time that has passed can be added."));
    }
    Ok((started, ended))
}

/// Writes a moment the one way the database has it, so they compare as text.
fn moment(conn: &Connection, text: &str) -> Result<String> {
    conn.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', ?)", params![text], |row| {
        row.get::<_, Option<String>>(0)
    })?
    .ok_or_else(|| AppError::invalid("That is not a moment in time."))
}

/// Which task an entry belongs to, also when it is in Trash.
pub(super) fn task_of(change: &Change, id: &str) -> Result<String> {
    let row = change.row(ItemKind::TimeEntry, id, "task_id")?.ok_or_else(gone)?;
    row.get("task_id").and_then(Value::as_str).map(String::from).ok_or_else(gone)
}
