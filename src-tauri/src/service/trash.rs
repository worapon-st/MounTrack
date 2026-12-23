//! Deleting moves to Trash, and only the item itself: what is inside it hides with
//! it and comes back with it. Emptying Trash is the one thing that removes rows.

use rusqlite::Connection;
use serde_json::Value;

use super::change::{Change, Row, from_word, gone, row, table, word};
use super::{agent, read, search, tags, time};
use crate::error::{AppError, Result};
use crate::model::{ItemKind, ItemRef, LogAction, TrashItem};

pub(super) fn delete(change: &Change, items: &[ItemRef]) -> Result<()> {
    for item in items {
        if item.kind == ItemKind::Status {
            return Err(AppError::invalid("Choose which status its tasks get first."));
        }
        if item.kind == ItemKind::Suggestion {
            return Err(AppError::invalid("Approve or reject a suggestion."));
        }
        if item.kind == ItemKind::Conversation {
            agent::stop_all_in(change, &item.id)?;
        }
        if item.kind == ItemKind::View && change.text(ItemKind::View, &item.id, "name")?.is_none() {
            return Err(AppError::invalid("Every place keeps its first list and board."));
        }
        change.text(item.kind, &item.id, "id")?;
    }
    // All were here a moment ago. By now one of them can hide another that is in it.
    for item in items {
        change.update_even_in_trash(item.kind, &item.id, row! { "deleted_at": change.at })?;
    }
    time::stop_if_hidden(change)
}

/// Brings an item back, with the place it was in when that is in Trash too.
pub(super) fn restore(change: &Change, items: &[ItemRef]) -> Result<()> {
    for item in items {
        if item.kind == ItemKind::Status {
            return Err(AppError::invalid("A status comes back with Undo only."));
        }
        restore_one(change, item)?;
    }
    Ok(())
}

fn restore_one(change: &Change, item: &ItemRef) -> Result<()> {
    let row = change.row(item.kind, &item.id, "*")?.ok_or_else(gone)?;
    for place in places(item.kind, &row)? {
        restore_one(change, &place)?;
    }
    if row["deleted_at"].is_null() {
        return Ok(());
    }
    if item.kind == ItemKind::TimeEntry && row["ended_at"].is_null() {
        // Another timer may run by now, so this one ended when it was thrown away.
        let ended = row! { "ended_at": row["deleted_at"], "deleted_at": Value::Null };
        return change.update_even_in_trash(item.kind, &item.id, ended);
    }
    if item.kind == ItemKind::Tag {
        tags::check_free(change, row["name"].as_str().unwrap_or_default(), &item.id)?;
    }
    change.update_even_in_trash(item.kind, &item.id, row! { "deleted_at": Value::Null })
}

/// What an item is in.
fn places(kind: ItemKind, row: &Row) -> Result<Vec<ItemRef>> {
    let at = |kind: ItemKind, column: &str| {
        row.get(column).and_then(|id| id.as_str()).map(|id| ItemRef { kind, id: id.into() })
    };
    let named = |kind: &str, id: &str| -> Result<Option<ItemRef>> {
        Ok(at(from_word(row[kind].as_str().unwrap_or_default().into())?, id))
    };
    let found = match kind {
        ItemKind::Space
        | ItemKind::Tag
        | ItemKind::Message
        | ItemKind::Suggestion
        | ItemKind::Conversation => vec![],
        ItemKind::Doc => vec![at(ItemKind::Doc, "parent_id")],
        ItemKind::Folder => vec![at(ItemKind::Space, "space_id")],
        ItemKind::List => vec![at(ItemKind::Space, "space_id"), at(ItemKind::Folder, "folder_id")],
        ItemKind::Status | ItemKind::Field => {
            vec![at(ItemKind::Space, "space_id"), at(ItemKind::List, "list_id")]
        }
        ItemKind::Task => vec![at(ItemKind::List, "list_id"), at(ItemKind::Task, "parent_id")],
        ItemKind::ChecklistItem | ItemKind::TimeEntry | ItemKind::Comment => {
            vec![at(ItemKind::Task, "task_id")]
        }
        ItemKind::FieldOption => vec![at(ItemKind::Field, "field_id")],
        ItemKind::Resource => vec![named("item_kind", "item_id")?],
        ItemKind::View => vec![named("scope_kind", "scope_id")?],
    };
    Ok(found.into_iter().flatten().collect())
}

/// Removes everything in Trash for good, with its history. Undo stops here.
pub(super) fn empty(change: &Change) -> Result<()> {
    const KINDS: [ItemKind; 17] = [
        // What is in a conversation goes with it.
        ItemKind::Conversation,
        ItemKind::Suggestion,
        ItemKind::Message,
        ItemKind::Comment,
        ItemKind::Doc,
        ItemKind::ChecklistItem,
        ItemKind::TimeEntry,
        ItemKind::Task,
        ItemKind::FieldOption,
        ItemKind::Field,
        ItemKind::Tag,
        ItemKind::Resource,
        ItemKind::View,
        ItemKind::List,
        ItemKind::Folder,
        ItemKind::Space,
        ItemKind::Status,
    ];
    let mut removed = Row::new();
    for kind in KINDS {
        let count =
            change.tx.execute(&format!("DELETE FROM {} WHERE deleted_at IS NOT NULL", table(kind)), [])?;
        if count > 0 {
            removed.insert(word(kind)?, count.into());
        }
    }
    if removed.is_empty() {
        return Ok(());
    }
    // Rows that name an item by kind and id have no foreign key to clean up after them.
    for (rows, kind, id) in [
        ("item_tag", "item_kind", "item_id"),
        ("resource", "item_kind", "item_id"),
        ("saved_view", "scope_kind", "scope_id"),
    ] {
        for word in ["space", "folder", "list", "task", "doc", "message"] {
            change.tx.execute(
                &format!(
                    "DELETE FROM {rows} WHERE {kind} = '{word}' AND {id} NOT IN (SELECT id FROM {word})"
                ),
                [],
            )?;
        }
    }
    search::forget_removed(change.tx)?;
    for kind in KINDS {
        change.tx.execute(
            &format!(
                "DELETE FROM activity WHERE entity = ? AND entity_id NOT IN (SELECT id FROM {})",
                table(kind)
            ),
            [word(kind)?],
        )?;
    }
    // The entry is about all of Trash, so it names no item.
    change.log(ItemKind::Space, "", LogAction::Purge, None, Some(removed))
}

/// A text that has no name goes by how it begins.
pub(super) const FIRST_LINE: &str = "substr(body, 1, min(80, instr(body || char(10), char(10)) - 1))";

/// What I moved to Trash, newest first.
pub fn list(conn: &Connection) -> Result<Vec<TrashItem>> {
    const LIST: &str = "(SELECT space.name || ' / ' || list.name FROM list JOIN space ON space.id = list.space_id WHERE list.id = item.list_id)";
    const SPACE: &str = "(SELECT name FROM space WHERE id = item.space_id)";
    let queries = [
        (ItemKind::Space, "name", "''".into()),
        (ItemKind::Folder, "name", SPACE.into()),
        (
            ItemKind::List,
            "name",
            format!("concat_ws(' / ', {SPACE}, (SELECT name FROM folder WHERE id = item.folder_id))"),
        ),
        (
            ItemKind::Task,
            "title",
            format!("concat_ws(' / ', {LIST}, (SELECT title FROM task WHERE id = item.parent_id))"),
        ),
        (ItemKind::ChecklistItem, "text", "(SELECT title FROM task WHERE id = item.task_id)".into()),
        (
            ItemKind::TimeEntry,
            "(SELECT iif(s < 3600, '', (s / 3600) || 'h ') || (s / 60 % 60) || 'm' FROM (SELECT unixepoch(coalesce(ended_at, item.deleted_at)) - unixepoch(started_at) AS s))
             || ' on ' || date(started_at, 'localtime')",
            "(SELECT title FROM task WHERE id = item.task_id)".into(),
        ),
        (ItemKind::Tag, "name", "''".into()),
        (ItemKind::Doc, "title", "(SELECT title FROM doc WHERE id = item.parent_id)".into()),
        (ItemKind::Message, FIRST_LINE, "''".into()),
        (ItemKind::Conversation, "title", "''".into()),
        (ItemKind::Comment, FIRST_LINE, "(SELECT title FROM task WHERE id = item.task_id)".into()),
        (ItemKind::Field, "name", format!("coalesce({LIST}, {SPACE})")),
        (ItemKind::FieldOption, "name", "(SELECT name FROM custom_field WHERE id = item.field_id)".into()),
        (
            ItemKind::Resource,
            "name",
            "coalesce((SELECT name FROM list WHERE id = item.item_id), (SELECT name FROM folder WHERE id = item.item_id))".into(),
        ),
        (
            ItemKind::View,
            "name",
            "coalesce((SELECT name FROM list WHERE id = item.scope_id), (SELECT name FROM folder WHERE id = item.scope_id),
                      (SELECT name FROM space WHERE id = item.scope_id))"
                .into(),
        ),
    ];
    let mut found = Vec::new();
    for (kind, name, place) in queries {
        let sql = format!(
            "SELECT id, {name}, {place}, deleted_at FROM {} AS item WHERE deleted_at IS NOT NULL",
            table(kind)
        );
        found.extend(read::rows(conn, &sql, |row| {
            Ok(TrashItem {
                item: ItemRef { kind, id: row.get(0)? },
                name: row.get(1)?,
                place: row.get::<_, Option<String>>(2)?.unwrap_or_default(),
                deleted_at: row.get(3)?,
            })
        })?);
    }
    found.sort_by(|a, b| b.deleted_at.cmp(&a.deleted_at));
    Ok(found)
}
