//! One list of tags for everything that can have them.

use rusqlite::{OptionalExtension, params};

use super::change::{Change, Row, row, word};
use super::{check, messages};
use crate::error::{AppError, Result};
use crate::model::{ItemKind, ItemRef};

/// Written as in text: without the `#`, and with dashes for spaces.
fn valid(name: &str) -> Result<String> {
    let name = check::line(name.trim().trim_start_matches('#'), "Give the tag a name.", 50)?;
    Ok(name.replace(' ', "-"))
}

fn find(change: &Change, name: &str) -> Result<Option<String>> {
    let sql = "SELECT id FROM tag WHERE name = ? COLLATE NOCASE AND deleted_at IS NULL";
    Ok(change.tx.prepare_cached(sql)?.query_row([name], |row| row.get(0)).optional()?)
}

pub(super) fn check_free(change: &Change, name: &str, except: &str) -> Result<()> {
    match find(change, name)? {
        Some(id) if id != except => Err(AppError::invalid(format!("There is already a tag called {name}."))),
        _ => Ok(()),
    }
}

pub(super) fn rename(change: &Change, id: &str, name: &str) -> Result<()> {
    let name = valid(name)?;
    check_free(change, &name, id)?;
    let before = change.text(ItemKind::Tag, id, "name")?.unwrap_or_default();
    messages::rename_tag(change, id, &before, &name)?;
    change.update(ItemKind::Tag, id, row! { "name": name })
}

/// The tag with this name. A new name makes a new tag.
pub(super) fn named(change: &Change, name: &str) -> Result<String> {
    let name = valid(name)?;
    match find(change, &name)? {
        Some(tag) => Ok(tag),
        None => change.insert(ItemKind::Tag, row! { "name": name }),
    }
}

pub(super) fn add(change: &Change, item: &ItemRef, name: &str) -> Result<()> {
    let tag = named(change, name)?;
    let mut tags = of(change, item)?;
    if !tags.contains(&tag) {
        tags.push(tag);
    }
    set(change, item, &tags)
}

pub(super) fn remove(change: &Change, item: &ItemRef, tag: &str) -> Result<()> {
    let mut tags = of(change, item)?;
    tags.retain(|id| id != tag);
    set(change, item, &tags)
}

pub(super) fn of(change: &Change, item: &ItemRef) -> Result<Vec<String>> {
    change.text(item.kind, &item.id, "id")?;
    let sql = "SELECT tag_id FROM item_tag WHERE item_kind = ? AND item_id = ? ORDER BY tag_id";
    let mut query = change.tx.prepare_cached(sql)?;
    Ok(query
        .query_map(params![word(item.kind)?, item.id], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?)
}

/// The tags of an item are logged on the item, as one value.
pub(super) fn set(change: &Change, item: &ItemRef, tags: &[String]) -> Result<()> {
    let before = of(change, item)?;
    let mut after = tags.to_vec();
    after.sort();
    if before == after {
        return Ok(());
    }
    let kind = word(item.kind)?;
    change.tx.execute("DELETE FROM item_tag WHERE item_kind = ? AND item_id = ?", params![kind, item.id])?;
    let mut insert =
        change.tx.prepare_cached("INSERT INTO item_tag (item_kind, item_id, tag_id) VALUES (?, ?, ?)")?;
    for tag in &after {
        insert.execute(params![kind, item.id, tag])?;
    }
    let values = |tags: Vec<String>| -> Row {
        row! { "tags": tags }
    };
    change.log_values(item.kind, &item.id, values(before), values(after))
}
