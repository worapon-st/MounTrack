//! What the agent wants to change. It is saved here and nowhere else until I approve it,
//! and it remembers which version of the item it was made for.

use rusqlite::{Connection, OptionalExtension, Row as SqlRow, params};
use serde_json::Value;

use super::change::{Change, from_word, gone, new_id, row};
use super::{docs, links, read};
use crate::error::{AppError, ErrorKind, Result};
use crate::model::{Action, ItemKind, ItemRef, Suggestion, SuggestionQuery, SuggestionState};

/// A short sign for what an item says now. It is another one after any change that
/// matters to a suggestion, and the same one again when the change is taken back.
/// None when the item is not here.
pub fn version(conn: &Connection, item: &ItemRef) -> Result<Option<String>> {
    let text = match item.kind {
        ItemKind::Task => {
            let only = std::iter::once(item.id.clone()).collect();
            let Some(task) = read::tasks(conn, Some(&only))?.pop() else { return Ok(None) };
            let description: String =
                conn.query_row("SELECT description FROM task WHERE id = ?", [&item.id], |row| row.get(0))?;
            let rule = task.repeat.as_ref().map(|repeat| &repeat.rule);
            let rule = serde_json::to_string(&rule)?;
            let Value::Object(mut task) = serde_json::to_value(&task)? else { return Ok(None) };
            // What happens around the task, and not to it.
            for key in ["updatedAt", "sortKey", "trackedSeconds", "checklistDone", "checklistTotal", "repeat"]
            {
                task.remove(key);
            }
            format!("{}\n{rule}\n{description}", Value::Object(task))
        }
        ItemKind::Doc => {
            let found = conn
                .query_row("SELECT title || char(10) || body FROM live_doc WHERE id = ?", [&item.id], |row| {
                    row.get(0)
                })
                .optional()?;
            let Some(text) = found else { return Ok(None) };
            text
        }
        ItemKind::Message => {
            let found = conn
                .query_row(
                    "SELECT body || char(10) || ifnull(task_id, '') || char(10) || ifnull(doc_id, '')
                     FROM live_message WHERE id = ?",
                    [&item.id],
                    |row| row.get(0),
                )
                .optional()?;
            let Some(text) = found else { return Ok(None) };
            text
        }
        _ => return Err(AppError::invalid("That item has no version.")),
    };
    // FNV-1a. It is saved, so it must stay the same in every version of the app.
    let hash = text
        .bytes()
        .fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| (hash ^ u64::from(byte)).wrapping_mul(0x100_0000_01b3));
    Ok(Some(format!("{hash:016x}")))
}

/// The items that must still be what they were. Anything the agent may not do is refused here,
/// when a suggestion is saved and again when it is approved.
fn based_on(action: &Action) -> Result<Option<ItemRef>> {
    let item = |kind, id: &String| Some(ItemRef { kind, id: id.clone() });
    Ok(match action {
        Action::CreateTask { .. } | Action::CreateDoc { .. } => None,
        Action::EditTasks { ids, .. } if ids.len() == 1 => item(ItemKind::Task, &ids[0]),
        Action::AppendToDoc { id, .. } => item(ItemKind::Doc, id),
        Action::MessageToTask { id, .. } => item(ItemKind::Message, id),
        Action::MessageToDoc { doc_id, .. } => item(ItemKind::Doc, doc_id),
        _ => return Err(AppError::invalid("The agent cannot suggest that.")),
    })
}

/// What a tool of the agent wants to be saved.
pub struct Wanted {
    pub title: String,
    pub reason: String,
    pub action: Action,
}

/// Saves a suggestion after a rehearsal: a change that would be refused is refused now, and
/// then the agent hears why. It has no entry in the log, because nothing of mine changed.
pub(super) fn save(change: &Change, run: &str, step: &str, wanted: &Wanted) -> Result<String> {
    let item = based_on(&wanted.action)?;
    let version = match &item {
        Some(item) => Some(version(change.tx, item)?.ok_or_else(gone)?),
        None => None,
    };
    change.attempt(false, || super::run(change, &wanted.action))?;
    let id = new_id();
    change
        .tx
        .prepare_cached(
            "INSERT INTO suggestion (id, run_id, step_id, title, reason, action, item_kind, item_id, versions, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)",
        )?
        .execute(params![
            id,
            run,
            step,
            wanted.title,
            wanted.reason,
            serde_json::to_string(&wanted.action)?,
            item.as_ref().map(|item| super::word(item.kind)).transpose()?,
            item.as_ref().map(|item| &item.id),
            serde_json::to_string(&Vec::from_iter(version))?,
            change.at
        ])?;
    Ok(id)
}

struct Saved {
    id: String,
    action: Action,
    item: Option<ItemRef>,
    versions: Vec<String>,
}

const SAVED: &str = "suggestion.id, action, item_kind, item_id, versions";

type Cells = (String, String, Option<String>, Option<String>, String);

fn saved(row: &SqlRow) -> rusqlite::Result<Cells> {
    Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?))
}

impl Saved {
    fn read(cells: Cells) -> Result<Self> {
        let (id, action, kind, item, versions) = cells;
        let item = match (kind, item) {
            (Some(kind), Some(id)) => Some(ItemRef { kind: from_word(kind)?, id }),
            _ => None,
        };
        let (action, versions) = (serde_json::from_str(&action)?, serde_json::from_str(&versions)?);
        Ok(Self { id, action, item, versions })
    }

    /// Why it no longer fits, if so.
    fn out_of_date(&self, conn: &Connection) -> Result<Option<String>> {
        if let Some(item) = &self.item {
            let what = match item.kind {
                ItemKind::Task => "task",
                ItemKind::Doc => "doc",
                _ => "note",
            };
            match version(conn, item)? {
                None => return Ok(Some(format!("The {what} is no longer here."))),
                Some(now) if !self.versions.contains(&now) => {
                    return Ok(Some(format!("You changed the {what} after this was suggested.")));
                }
                Some(_) => {}
            }
        }
        let here = |view: &str, id: &str| -> Result<bool> {
            let sql = format!("SELECT EXISTS (SELECT 1 FROM {view} WHERE id = ?)");
            Ok(conn.prepare_cached(&sql)?.query_row([id], |row| row.get(0))?)
        };
        let missing = match &self.action {
            Action::CreateTask { parent_id: Some(task), .. } => (!here("live_task", task)?).then_some("task"),
            Action::CreateTask { list_id, .. } | Action::MessageToTask { list_id, .. } => {
                (!here("live_list", list_id)?).then_some("list")
            }
            Action::CreateDoc { parent_id: Some(doc), .. } => (!here("live_doc", doc)?).then_some("doc"),
            Action::MessageToDoc { id, .. } => (!here("live_message", id)?).then_some("note"),
            _ => None,
        };
        Ok(missing.map(|what| format!("The {what} it belongs to is no longer here.")))
    }
}

fn waiting(change: &Change, which: &str, of: &str) -> Result<Vec<Saved>> {
    change
        .tx
        .prepare_cached(&format!("SELECT {SAVED} FROM suggestion WHERE state = 'waiting' AND {which} = ?"))?
        .query_map([of], saved)?
        .map(|row| Saved::read(row?))
        .collect()
}

/// Makes the changes. Each one is made completely or not at all, and one that cannot be made
/// does not stop the others.
pub(super) fn approve(change: &Change, ids: &[String]) -> Result<()> {
    let mut problem = None;
    let mut approved = 0;
    for id in ids {
        let Some(suggestion) = waiting(change, "id", id)?.pop() else { continue };
        based_on(&suggestion.action)?;
        let why = match suggestion.out_of_date(change.tx)? {
            Some(why) => Some(why),
            None => match change.attempt(true, || apply(change, &suggestion)) {
                Ok(()) => None,
                Err(error) if error.kind == ErrorKind::Invalid => Some(error.message),
                Err(error) => return Err(error),
            },
        };
        match why {
            Some(why) => {
                change.skipped.set(change.skipped.get() + 1);
                problem.get_or_insert(why);
            }
            None => approved += 1,
        }
    }
    match problem {
        Some(why) if approved == 0 => Err(AppError::invalid(why)),
        _ => Ok(()),
    }
}

fn apply(change: &Change, suggestion: &Saved) -> Result<()> {
    // The others about the same item still fit after this one: the item changed because of
    // the agent, and not behind its back.
    let mut others = match &suggestion.item {
        Some(item) => waiting(change, "item_id", &item.id)?,
        None => Vec::new(),
    };
    others.retain(|other| other.id != suggestion.id);
    let mut fitting = Vec::new();
    for other in others {
        if other.out_of_date(change.tx)?.is_none() {
            fitting.push(other);
        }
    }
    let mut values = row! { "state": "approved" };
    if let Some(id) = super::run(change, &suggestion.action)? {
        let kind = if matches!(suggestion.action, Action::CreateDoc { .. }) { "doc" } else { "task" };
        values.extend(row! { "item_kind": kind, "item_id": id });
    }
    change.update(ItemKind::Suggestion, &suggestion.id, values)?;
    let Some(item) = &suggestion.item else { return Ok(()) };
    let Some(now) = version(change.tx, item)? else { return Ok(()) };
    for mut other in fitting {
        other.versions.push(now.clone());
        change
            .tx
            .prepare_cached("UPDATE suggestion SET versions = ? WHERE id = ?")?
            .execute(params![serde_json::to_string(&other.versions)?, other.id])?;
    }
    Ok(())
}

pub(super) fn reject(change: &Change, ids: &[String]) -> Result<()> {
    for id in ids {
        if !waiting(change, "id", id)?.is_empty() {
            change.update(ItemKind::Suggestion, id, row! { "state": "rejected" })?;
        }
    }
    Ok(())
}

/// The oldest first, the order the agent made them in.
pub fn list(conn: &Connection, wanted: &SuggestionQuery) -> Result<Vec<Suggestion>> {
    let (test, runs) = match wanted {
        SuggestionQuery::Waiting => ("suggestion.state = 'waiting' AND ?1 IS NULL", None),
        SuggestionQuery::Runs(ids) => {
            ("suggestion.run_id IN (SELECT value FROM json_each(?1))", Some(serde_json::to_string(ids)?))
        }
    };
    let found = conn
        .prepare_cached(&format!(
            "SELECT {SAVED}, suggestion.run_id, conversation_id, suggestion.title, reason, suggestion.state, suggestion.created_at, position
             FROM suggestion JOIN agent_step ON agent_step.id = step_id
             JOIN agent_run ON agent_run.id = suggestion.run_id JOIN ai_conversation ON ai_conversation.id = conversation_id
             WHERE {test} AND ai_conversation.deleted_at IS NULL AND suggestion.deleted_at IS NULL
             ORDER BY suggestion.id"
        ))?
        .query_map([runs], |row| {
            let told = Told {
                run: row.get(5)?,
                conversation: row.get(6)?,
                title: row.get(7)?,
                reason: row.get(8)?,
                state: from_word(row.get(9)?)?,
                created_at: row.get(10)?,
                position: row.get(11)?,
            };
            Ok((saved(row)?, told))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    found
        .into_iter()
        .map(|(cells, told)| {
            let suggestion = Saved::read(cells)?;
            let out_of_date = match told.state {
                SuggestionState::Waiting => suggestion.out_of_date(conn)?,
                _ => None,
            };
            Ok(Suggestion {
                id: suggestion.id,
                action: suggestion.action,
                item: suggestion.item,
                out_of_date,
                sources: sources(conn, &told.run, told.position)?,
                run: told.run,
                conversation: told.conversation,
                title: told.title,
                reason: told.reason,
                state: told.state,
                created_at: told.created_at,
            })
        })
        .collect()
}

/// The part of a suggestion that is only shown.
struct Told {
    run: String,
    conversation: String,
    title: String,
    reason: String,
    state: SuggestionState,
    created_at: String,
    position: i64,
}

/// What the agent had opened by then. When it opened nothing, what it had found.
fn sources(conn: &Connection, run: &str, position: i64) -> Result<Vec<ItemRef>> {
    let mut opened = Vec::new();
    let mut found = Vec::new();
    let mut query = conn.prepare_cached(
        "SELECT tool, items FROM agent_step WHERE run_id = ? AND position < ? AND items != '[]' ORDER BY position",
    )?;
    for row in query.query_map(params![run, position], |row| Ok((row.get(0)?, row.get(1)?)))? {
        let (tool, items): (Option<String>, String) = row?;
        let into = if tool.is_some_and(|tool| tool.starts_with("get_")) { &mut opened } else { &mut found };
        for (item, _) in serde_json::from_str::<Vec<(ItemRef, String)>>(&items)? {
            if !into.contains(&item) {
                into.push(item);
            }
        }
    }
    Ok(if opened.is_empty() { found } else { opened })
}

/// The name of what a suggestion is about: the item it changes, or the new one.
pub(crate) fn title_of(conn: &Connection, action: &Action) -> Result<String> {
    let named = |kind, id: &String| -> Result<String> {
        Ok(links::title(conn, &ItemRef { kind, id: id.clone() })?.unwrap_or_default())
    };
    match action {
        Action::CreateTask { title, .. }
        | Action::MessageToTask { title, .. }
        | Action::CreateDoc { title, .. } => Ok(title.trim().into()),
        Action::EditTasks { ids, .. } => {
            ids.first().map_or(Ok(String::new()), |id| named(ItemKind::Task, id))
        }
        Action::AppendToDoc { id, .. } | Action::MessageToDoc { doc_id: id, .. } => {
            docs::detail(conn, id)?;
            named(ItemKind::Doc, id)
        }
        _ => Ok(String::new()),
    }
}
