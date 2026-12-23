//! Undo takes back the last change that still stands, one step at a time. It is
//! itself a change with a log entry, so Redo is the same thing once more.

use rusqlite::{Connection, OptionalExtension};
use serde_json::Value;

use super::change::{Actor, Change, Mode, Row, from_word, revert, row};
use super::{blockers, fields, repeat, tags, trash};
use crate::error::{AppError, Result};
use crate::model::{Delta, FieldValue, ItemKind, ItemRef, LogAction, Reverted};

/// None when there is nothing left to undo.
pub fn undo(conn: &mut Connection) -> Result<Option<Reverted>> {
    let last = "SELECT change_id FROM activity AS a
                WHERE mode != 'undo' AND NOT EXISTS (SELECT 1 FROM activity WHERE reverts = a.change_id)
                ORDER BY seq DESC LIMIT 1";
    take_back(conn, Mode::Undo, last)
}

/// None when the last thing I did was not an undo.
pub fn redo(conn: &mut Connection) -> Result<Option<Reverted>> {
    let last = "SELECT change_id FROM activity AS a
                WHERE mode = 'undo' AND NOT EXISTS (SELECT 1 FROM activity WHERE reverts = a.change_id)
                  AND seq > coalesce((SELECT max(seq) FROM activity WHERE mode = 'do'), 0)
                ORDER BY seq DESC LIMIT 1";
    take_back(conn, Mode::Redo, last)
}

struct Step {
    item: ItemRef,
    action: LogAction,
    before: Row,
}

fn take_back(conn: &mut Connection, mode: Mode, which: &str) -> Result<Option<Reverted>> {
    let Some(target) = conn.query_row(which, [], |row| row.get::<_, String>(0)).optional()? else {
        return Ok(None);
    };
    // Redo takes back an undo, but it is told as what I did in the first place.
    let first: String = conn.query_row(
        "WITH RECURSIVE earlier(change) AS (
             VALUES (?1)
             UNION SELECT reverts FROM activity JOIN earlier ON change_id = change WHERE reverts IS NOT NULL)
         SELECT change FROM earlier JOIN activity ON change_id = change WHERE reverts IS NULL LIMIT 1",
        [&target],
        |row| row.get(0),
    )?;
    let told = steps(conn, &first)?;
    // The step that says best what the whole change was about.
    let Some(main) = told.iter().rev().min_by_key(|step| rank(step)) else { return Ok(None) };
    if main.action == LogAction::Purge {
        return Err(AppError::invalid("Emptying the Trash cannot be undone."));
    }
    let (kind, action) = (main.item.kind, main.action);
    let same = told.iter().filter(|step| step.item.kind == kind && step.action == action);
    let count = same.map(|step| &step.item.id).collect::<std::collections::BTreeSet<_>>().len() as u32;

    let steps = steps(conn, &target)?;
    let mut name = String::new();
    let delta: Delta = revert(conn, Actor::Me, mode, Some(target), |change| {
        for step in &steps {
            back(change, step)?;
        }
        let column = match kind {
            ItemKind::Task | ItemKind::Doc | ItemKind::Suggestion | ItemKind::Conversation => "title",
            ItemKind::ChecklistItem => "text",
            ItemKind::Message | ItemKind::Comment => trash::FIRST_LINE,
            ItemKind::TimeEntry => "(SELECT title FROM task WHERE id = task_id)",
            _ => "name",
        };
        let row = change.row(kind, &main.item.id, &format!("{column} AS name"))?.unwrap_or_default();
        name = row.get("name").and_then(Value::as_str).unwrap_or_default().into();
        Ok(None)
    })?;
    Ok(Some(Reverted { action, kind, name, count, delta }))
}

/// Newest first, the order to take them back in.
fn steps(conn: &Connection, change: &str) -> Result<Vec<Step>> {
    let mut query = conn.prepare_cached(
        "SELECT entity, entity_id, action, before FROM activity WHERE change_id = ? ORDER BY seq DESC",
    )?;
    let found = query.query_map([change], |row| {
        let item = ItemRef { kind: from_word(row.get(0)?)?, id: row.get(1)? };
        Ok((item, from_word(row.get(2)?)?, row.get::<_, Option<String>>(3)?))
    })?;
    found
        .map(|step| {
            let (item, action, before) = step?;
            let before = before.map(|text| serde_json::from_str(&text)).transpose()?.unwrap_or_default();
            Ok(Step { item, action, before })
        })
        .collect()
}

fn rank(step: &Step) -> u8 {
    match (step.item.kind, step.action) {
        (_, LogAction::Purge) => 0,
        (ItemKind::Status, LogAction::Delete | LogAction::Restore) => 1,
        (ItemKind::Space | ItemKind::Folder | ItemKind::List | ItemKind::Field, _) => 2,
        // Starting a timer stops the one before.
        (ItemKind::Task | ItemKind::Doc, _) | (ItemKind::TimeEntry, LogAction::Create) => 3,
        // A new name for a tag also changes the notes that say it.
        (ItemKind::Tag, LogAction::Update) => 3,
        (ItemKind::Tag | ItemKind::Status, _) => 5,
        // The change it made says more.
        (ItemKind::Suggestion, _) => 6,
        _ => 4,
    }
}

fn back(change: &Change, step: &Step) -> Result<()> {
    let ItemRef { kind, id } = &step.item;
    if step.action == LogAction::Create {
        // Even a mistake goes to Trash: only Empty Trash removes rows.
        return change.update_even_in_trash(*kind, id, row! { "deleted_at": change.at });
    }
    let mut columns = Row::new();
    for (key, value) in &step.before {
        if key == "tags" {
            let before: Vec<String> = serde_json::from_value(value.clone())?;
            tags::set(change, &step.item, &before)?;
        } else if let Some(field) = key.strip_prefix(fields::LOG_PREFIX) {
            let before: Option<FieldValue> = serde_json::from_value(value.clone())?;
            fields::write(change, id, field, before.as_ref())?;
        } else if key == blockers::KEY {
            blockers::set(change, id, &serde_json::from_value::<Vec<String>>(value.clone())?)?;
        } else if key == repeat::RULE || key == repeat::NEXT {
            repeat::write(change, id, key, value)?;
        } else {
            columns.insert(key.clone(), value.clone());
        }
    }
    if columns.is_empty() { Ok(()) } else { change.update_even_in_trash(*kind, id, columns) }
}
