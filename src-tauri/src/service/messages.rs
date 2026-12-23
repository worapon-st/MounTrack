//! Notes to self. A `#tag` in the text is a tag from the shared list.

use rusqlite::{Connection, OptionalExtension, named_params};
use serde_json::Value;

use super::change::{Change, gone, row};
use super::{docs, hashtags, read, tags, tasks};
use crate::error::{AppError, Result};
use crate::model::{ItemKind, ItemRef, Message, MessageQuery, Messages, TaskEdit};

/// Longer than any quick note. A longer text is a doc.
const LONGEST: usize = 20_000;

pub(super) fn valid_body(body: &str) -> Result<&str> {
    let body = body.trim();
    if body.is_empty() {
        return Err(AppError::invalid("Write something first."));
    }
    if body.chars().count() > LONGEST {
        return Err(AppError::invalid("This is too long for a note. Make it a doc."));
    }
    Ok(body)
}

fn item(id: &str) -> ItemRef {
    ItemRef { kind: ItemKind::Message, id: id.into() }
}

pub(super) fn create(change: &Change, body: &str) -> Result<String> {
    let body = valid_body(body)?;
    change.insert_with(ItemKind::Message, row! { "body": body }, |id| tag(change, id, body))
}

pub(super) fn edit(change: &Change, id: &str, body: &str) -> Result<()> {
    let body = valid_body(body)?;
    change.update(ItemKind::Message, id, row! { "body": body })?;
    tag(change, id, body)
}

/// The text says which tags it has.
fn tag(change: &Change, id: &str, body: &str) -> Result<()> {
    let mut found = Vec::new();
    for name in hashtags::names(body) {
        let tag = tags::named(change, name)?;
        if !found.contains(&tag) {
            found.push(tag);
        }
    }
    tags::set(change, &item(id), &found)
}

/// A tag has a new name, so the notes that have it say the new one.
pub(super) fn rename_tag(change: &Change, tag: &str, from: &str, to: &str) -> Result<()> {
    let mut query = change.tx.prepare_cached(
        "SELECT id, body FROM message WHERE id IN (SELECT item_id FROM item_tag WHERE item_kind = 'message' AND tag_id = ?)",
    )?;
    let texts = query
        .query_map([tag], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect::<rusqlite::Result<Vec<(String, String)>>>()?;
    for (id, body) in texts {
        let body = hashtags::rename(&body, from, to);
        change.update_even_in_trash(ItemKind::Message, &id, row! { "body": body })?;
    }
    Ok(())
}

/// Makes a task of a note. Each links to the other.
pub(super) fn to_task(
    change: &Change,
    id: &str,
    list: &str,
    title: &str,
    edits: &[TaskEdit],
) -> Result<String> {
    if let Some(task) = change.text(ItemKind::Message, id, "task_id")?
        && change.text(ItemKind::Task, &task, "id").is_ok()
    {
        return Err(AppError::invalid("This note already is a task."));
    }
    let task = tasks::create(change, list, None, title, edits)?;
    change.update(ItemKind::Message, id, row! { "task_id": task })?;
    Ok(task)
}

/// Adds the text of a note to the end of a doc. Each links to the other.
pub(super) fn to_doc(change: &Change, id: &str, doc: &str) -> Result<()> {
    let body = change.text(ItemKind::Message, id, "body")?.ok_or_else(gone)?;
    docs::append(change, doc, &body)?;
    change.update(ItemKind::Message, id, row! { "doc_id": doc })
}

/// The newest messages.
pub fn list(conn: &Connection, wanted: &MessageQuery) -> Result<Messages> {
    let tagged = "(:tag IS NULL OR id IN (SELECT item_id FROM item_tag WHERE item_kind = 'message' AND tag_id = :tag))";
    let mut limit = i64::from(wanted.limit);
    if let Some(id) = &wanted.including {
        let newer: Option<i64> = conn
            .prepare_cached(&format!(
                "SELECT count(*) FROM live_message, (SELECT created_at AS at, id AS one FROM live_message WHERE id = :id)
                 WHERE (created_at, id) >= (at, one) AND {tagged}"
            ))?
            .query_row(named_params! { ":id": id, ":tag": wanted.tag }, |row| row.get(0))
            .optional()?;
        // With a few before it, so it does not stand at the very top.
        limit = limit.max(newer.unwrap_or_default() + 10);
    }
    let mut messages = conn
        .prepare_cached(&format!(
            "SELECT id, body, task_id, doc_id, created_at FROM live_message WHERE {tagged}
             ORDER BY created_at DESC, id DESC LIMIT :limit"
        ))?
        .query_map(named_params! { ":tag": wanted.tag, ":limit": limit + 1 }, |row| {
            Ok(Message {
                id: row.get(0)?,
                body: row.get(1)?,
                tags: Vec::new(),
                task_id: row.get(2)?,
                doc_id: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let earlier = messages.len() as i64 > limit;
    messages.truncate(limit as usize);
    messages.reverse();
    let ids: Value = messages.iter().map(|message| message.id.as_str()).collect();
    let mut tags = read::item_tags(conn, &[ItemKind::Message], Some(&ids.to_string()))?;
    for message in &mut messages {
        message.tags = tags.remove(&message.id).unwrap_or_default();
    }
    Ok(Messages { messages, earlier })
}
