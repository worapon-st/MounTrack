//! Docs, their tree and their text.

use rusqlite::Connection;

use super::change::{Change, gone, row};
use super::{check, order, read, tags};
use crate::error::{AppError, Result};
use crate::model::{Doc, DocDetail, DocEdit, DocVersion, ItemKind, ItemRef};

/// Far more than a person writes in one doc.
const LONGEST: usize = 2_000_000;

pub(super) fn create(change: &Change, parent: Option<&str>, title: &str, body: &str) -> Result<String> {
    if let Some(parent) = parent {
        change.text(ItemKind::Doc, parent, "id")?;
    }
    let key = order::last(change, ItemKind::Doc)?;
    let values = row! {
        "parent_id": parent, "title": valid_title(title)?, "body": valid_body(body)?, "sort_key": key,
    };
    change.insert(ItemKind::Doc, values)
}

fn valid_title(title: &str) -> Result<String> {
    check::line(title, "Give the doc a title.", 300)
}

fn valid_body(body: &str) -> Result<&str> {
    if body.len() > LONGEST {
        return Err(AppError::invalid("This doc is too long. Split it into several docs."));
    }
    Ok(body)
}

pub(super) fn edit(change: &Change, id: &str, edits: &[DocEdit]) -> Result<()> {
    change.text(ItemKind::Doc, id, "id")?;
    let item = ItemRef { kind: ItemKind::Doc, id: id.into() };
    for edit in edits {
        match edit {
            DocEdit::Title(title) => {
                change.update(ItemKind::Doc, id, row! { "title": valid_title(title)? })?;
            }
            DocEdit::Body(body) => change.write_text(ItemKind::Doc, id, "body", valid_body(body)?)?,
            DocEdit::Parent(parent) => {
                if let Some(parent) = parent {
                    check_outside(change, id, parent)?;
                }
                change.update(ItemKind::Doc, id, row! { "parent_id": parent })?;
            }
            DocEdit::AddTag(name) => tags::add(change, &item, name)?,
            DocEdit::RemoveTag(tag) => tags::remove(change, &item, tag)?,
        }
    }
    Ok(())
}

fn check_outside(change: &Change, id: &str, parent: &str) -> Result<()> {
    let mut at = Some(parent.to_string());
    while let Some(doc) = at {
        if doc == id {
            return Err(AppError::invalid("A doc cannot go inside itself."));
        }
        at = change.text(ItemKind::Doc, &doc, "parent_id")?;
    }
    Ok(())
}

/// Adds text at the end, as a paragraph of its own.
pub(super) fn append(change: &Change, id: &str, text: &str) -> Result<()> {
    let body = change.text(ItemKind::Doc, id, "body")?.ok_or_else(gone)?;
    let text = text.trim();
    if text.is_empty() {
        return Err(AppError::invalid("There is nothing to add."));
    }
    let start = if body.trim().is_empty() { String::new() } else { format!("{}\n\n", body.trim_end()) };
    let body = format!("{start}{text}\n");
    change.update(ItemKind::Doc, id, row! { "body": valid_body(&body)? })
}

pub(super) fn tree(conn: &Connection) -> Result<Vec<Doc>> {
    let mut tags = read::item_tags(conn, &[ItemKind::Doc], None)?;
    read::rows(conn, "SELECT id, parent_id, title, sort_key FROM live_doc ORDER BY sort_key, id", |row| {
        let id: String = row.get(0)?;
        Ok(Doc {
            parent_id: row.get(1)?,
            title: row.get(2)?,
            sort_key: row.get(3)?,
            tags: tags.remove(&id).unwrap_or_default(),
            id,
        })
    })
}

pub fn detail(conn: &Connection, id: &str) -> Result<DocDetail> {
    let found = conn.query_row("SELECT body, updated_at FROM live_doc WHERE id = ?", [id], |row| {
        Ok(DocDetail { body: row.get(0)?, updated_at: row.get(1)? })
    });
    rusqlite::OptionalExtension::optional(found)?.ok_or_else(gone)
}

/// What the text was before each stretch of writing, newest first. The log of
/// changes has it already.
pub fn versions(conn: &Connection, id: &str) -> Result<Vec<DocVersion>> {
    let mut query = conn.prepare_cached(
        "SELECT id, created_at, json_extract(before, '$.body') FROM activity
         WHERE entity = 'doc' AND entity_id = ? AND action = 'update' AND trim(json_extract(before, '$.body')) != ''
         ORDER BY seq DESC LIMIT 50",
    )?;
    let versions = query
        .query_map([id], |row| Ok(DocVersion { id: row.get(0)?, until: row.get(1)?, body: row.get(2)? }))?;
    Ok(versions.collect::<rusqlite::Result<_>>()?)
}
