//! The activity of a task: my comments between what was changed, in the order it
//! happened. The changes come from the activity log, so nothing is stored twice.

use std::collections::HashMap;

use rusqlite::{Connection, OptionalExtension};
use serde_json::Value;

use super::change::{Change, Row, from_word, row};
use super::{blockers, fields, messages, repeat};
use crate::error::Result;
use crate::model::{FieldValue, Happened, ItemKind, LogAction, Repeat, StatusCategory, TimelineEntry};

pub(super) fn add_comment(change: &Change, task: &str, body: &str) -> Result<String> {
    change.text(ItemKind::Task, task, "id")?;
    let body = messages::valid_body(body)?;
    change.insert(ItemKind::Comment, row! { "task_id": task, "body": body })
}

pub(super) fn edit_comment(change: &Change, id: &str, body: &str) -> Result<()> {
    change.update(ItemKind::Comment, id, row! { "body": messages::valid_body(body)? })
}

/// Undo and Redo are changes that take back another one. What I did stands when they
/// add up to nothing: never taken back, or brought back as often.
const STANDS: &str = "(WITH RECURSIVE turn (id) AS (
      SELECT a.change_id
      UNION SELECT later.change_id FROM activity AS later JOIN turn ON later.reverts = turn.id)
    SELECT count(*) % 2 = 1 FROM turn)";

/// When each comment was written and what it says, the oldest first, for the export.
pub fn comments(conn: &Connection, task: &str) -> Result<Vec<(String, String)>> {
    let mut query = conn.prepare_cached(
        "SELECT strftime('%Y-%m-%d %H:%M', created_at, 'localtime'), body FROM live_comment
         WHERE task_id = ? ORDER BY created_at, id",
    )?;
    Ok(query.query_map([task], |row| Ok((row.get(0)?, row.get(1)?)))?.collect::<rusqlite::Result<_>>()?)
}

struct Line {
    id: String,
    at: String,
    by_ai: bool,
    kind: ItemKind,
    item: String,
    action: LogAction,
    before: Row,
    after: Row,
}

/// The oldest first. What was undone is left out, and so is what a task was made with.
pub fn timeline(conn: &Connection, task: &str) -> Result<Vec<TimelineEntry>> {
    // CROSS JOIN makes SQLite start with what belongs to the task. It would read the whole log.
    let mut query = conn.prepare_cached(&format!(
        "SELECT a.id, a.created_at, a.actor = 'ai', a.entity, a.entity_id, a.action, a.before, a.after
         FROM (SELECT 'task' AS kind, ?1 AS id
               UNION ALL SELECT 'comment', id FROM live_comment WHERE task_id = ?1
               UNION ALL SELECT 'task', id FROM task WHERE parent_id = ?1
               UNION ALL SELECT 'checklistItem', id FROM checklist_item WHERE task_id = ?1
               UNION ALL SELECT 'timeEntry', id FROM time_entry WHERE task_id = ?1) AS own
         CROSS JOIN activity AS a ON a.entity = own.kind AND a.entity_id = own.id
         WHERE CASE a.entity
           -- A comment shows once, where it was written, for as long as it is here.
           WHEN 'comment' THEN a.action = 'create'
           ELSE a.mode = 'do' AND {STANDS}
             AND (a.entity_id = ?1 OR a.change_id IS NOT (SELECT change_id FROM activity WHERE entity = 'task' AND entity_id = ?1 AND action = 'create'))
         END
         ORDER BY a.seq"
    ))?;
    let lines = query
        .query_map([task], |row| {
            Ok((
                Line {
                    id: row.get(0)?,
                    at: row.get(1)?,
                    by_ai: row.get(2)?,
                    kind: from_word(row.get(3)?)?,
                    item: row.get(4)?,
                    action: from_word(row.get(5)?)?,
                    before: Row::new(),
                    after: Row::new(),
                },
                row.get::<_, Option<String>>(6)?,
                row.get::<_, Option<String>>(7)?,
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let mut entries = Vec::new();
    // An entry of the log only says what changed, so the hours are added up on the way.
    let mut hours: HashMap<String, Row> = HashMap::new();
    for (mut line, before, after) in lines {
        let read = |text: Option<String>| -> Result<Row> {
            Ok(text.map(|text| serde_json::from_str(&text)).transpose()?.unwrap_or_default())
        };
        (line.before, line.after) = (read(before)?, read(after)?);
        let id = if line.kind == ItemKind::Comment { &line.item } else { &line.id };
        let seconds = if line.kind == ItemKind::TimeEntry {
            let entry = hours.entry(line.item.clone()).or_default();
            entry.extend(line.after.clone());
            seconds(conn, entry)?
        } else {
            0
        };
        for (n, what) in told(conn, task, &line, seconds)?.into_iter().enumerate() {
            let id = if n == 0 { id.clone() } else { format!("{id}:{n}") };
            entries.push(TimelineEntry { id, at: line.at.clone(), by_ai: line.by_ai, what });
        }
    }
    Ok(entries)
}

/// What one entry of the log says. It can be several things, or nothing worth telling.
fn told(conn: &Connection, task: &str, line: &Line, seconds: u32) -> Result<Vec<Happened>> {
    let Line { kind, item, action, before, after, .. } = line;
    let action = *action;
    let updated = action == LogAction::Update;
    let becomes_done = after.get("done").and_then(Value::as_i64) == Some(1);
    Ok(match kind {
        ItemKind::Comment => conn
            .prepare_cached(&format!(
                "SELECT body, EXISTS (SELECT 1 FROM activity AS a WHERE entity = 'comment' AND entity_id = comment.id
                   AND action = 'update' AND mode = 'do' AND {STANDS})
                 FROM comment WHERE id = ?"
            ))?
            .query_map([item], |row| Ok(Happened::Comment { body: row.get(0)?, edited: row.get(1)? }))?
            .collect::<rusqlite::Result<_>>()?,
        ItemKind::Task if item != task => {
            let done = match after.get("status_id").and_then(Value::as_str) {
                Some(status) if updated => category(conn, status)? == Some(StatusCategory::Done),
                _ => false,
            };
            let title = name(conn, "task", "title", item)?;
            title
                .filter(|_| done || !updated)
                .map(|title| Happened::Subtask { title, action, done })
                .into_iter()
                .collect()
        }
        ItemKind::Task if !updated => vec![Happened::Task { action }],
        ItemKind::Task => {
            let mut found = Vec::new();
            for (key, to) in after {
                changed(conn, key, before.get(key).unwrap_or(&Value::Null), to, &mut found)?;
            }
            found
        }
        ItemKind::ChecklistItem if !updated || becomes_done => name(conn, "checklist_item", "text", item)?
            .map(|text| Happened::ChecklistItem { text, action, done: updated })
            .into_iter()
            .collect(),
        ItemKind::TimeEntry => {
            let ends = |row: &Row| row.get("ended_at").is_some_and(|end| !end.is_null());
            vec![match action {
                LogAction::Create if !ends(after) => Happened::TimerStarted,
                LogAction::Update if ends(after) && !ends(before) && before.contains_key("ended_at") => {
                    Happened::TimerStopped { seconds }
                }
                _ => Happened::Time { action, seconds },
            }]
        }
        _ => vec![],
    })
}

/// One value of the task that is another one now.
fn changed(conn: &Connection, key: &str, from: &Value, to: &Value, found: &mut Vec<Happened>) -> Result<()> {
    let text = |value: &Value| value.as_str().map(String::from);
    let number = |value: &Value| value.as_u64().and_then(|n| u32::try_from(n).ok());
    let named = |table: &str, value: &Value| match value.as_str() {
        Some(id) => name(conn, table, "name", id),
        None => Ok(None),
    };
    found.push(match key {
        "title" => Happened::Title { from: text(from).unwrap_or_default(), to: text(to).unwrap_or_default() },
        "description" => Happened::Description,
        "status_id" => Happened::Status {
            from: named("status", from)?,
            to: named("status", to)?,
            category: to.as_str().map(|id| category(conn, id)).transpose()?.flatten(),
        },
        "priority" => Happened::Priority {
            from: serde_json::from_value(from.clone())?,
            to: serde_json::from_value(to.clone())?,
        },
        "start_date" => Happened::Start { from: text(from), to: text(to) },
        "due_date" => Happened::Due { from: text(from), to: text(to) },
        "due_time" => Happened::DueTime { from: text(from), to: text(to) },
        "estimate_minutes" => Happened::Estimate { from: number(from), to: number(to) },
        "list_id" => Happened::List { from: named("list", from)?, to: named("list", to)? },
        "tags" => {
            for (id, added) in difference(from, to) {
                found.push(Happened::Tag { name: name(conn, "tag", "name", &id)?, added });
            }
            return Ok(());
        }
        key if key == blockers::KEY => {
            for (id, added) in difference(from, to) {
                found.push(Happened::Blocker { title: name(conn, "task", "title", &id)?, added });
            }
            return Ok(());
        }
        key if key == repeat::RULE => {
            let to: Option<Repeat> = serde_json::from_value(to.clone())?;
            Happened::Repeat { to: to.map(|repeat| repeat.rule) }
        }
        key => match key.strip_prefix(fields::LOG_PREFIX) {
            Some(field) => Happened::Field {
                name: name(conn, "custom_field", "name", field)?,
                from: value(conn, from)?,
                to: value(conn, to)?,
            },
            // The place in the list, and the day a repeating task stands for.
            None => return Ok(()),
        },
    });
    Ok(())
}

/// What is only in one of two lists of ids, and whether it is in the second.
fn difference(from: &Value, to: &Value) -> Vec<(String, bool)> {
    let ids = |list: &Value| -> Vec<String> { serde_json::from_value(list.clone()).unwrap_or_default() };
    let (from, to) = (ids(from), ids(to));
    let gone = from.iter().filter(|id| !to.contains(id)).map(|id| (id.clone(), false));
    let new = to.iter().filter(|id| !from.contains(id)).map(|id| (id.clone(), true));
    gone.chain(new).collect()
}

/// Of anything, in Trash or not. None when it is gone for good.
fn name(conn: &Connection, table: &str, column: &str, id: &str) -> Result<Option<String>> {
    Ok(conn
        .prepare_cached(&format!("SELECT {column} FROM {table} WHERE id = ?"))?
        .query_row([id], |row| row.get(0))
        .optional()?)
}

fn category(conn: &Connection, status: &str) -> Result<Option<StatusCategory>> {
    name(conn, "status", "category", status)?.map(|word| Ok(from_word(word)?)).transpose()
}

/// The value of a custom field, with the names of its choices.
fn value(conn: &Connection, saved: &Value) -> Result<Option<FieldValue>> {
    Ok(match serde_json::from_value(saved.clone())? {
        Some(FieldValue::Choices(ids)) => {
            let names = ids.iter().map(|id| name(conn, "field_option", "name", id));
            Some(FieldValue::Choices(names.collect::<Result<Vec<_>>>()?.into_iter().flatten().collect()))
        }
        other => other,
    })
}

/// How long an entry was at that moment. One that runs has nothing yet.
fn seconds(conn: &Connection, entry: &Row) -> Result<u32> {
    let at = |column: &str| entry.get(column).and_then(Value::as_str);
    Ok(conn
        .prepare_cached("SELECT coalesce(unixepoch(?) - unixepoch(?), 0)")?
        .query_row([at("ended_at"), at("started_at")], |row| row.get(0))?)
}
