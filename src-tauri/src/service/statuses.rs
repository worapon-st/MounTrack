//! Statuses belong to a space. A list may have its own instead.

use rusqlite::{Connection, OptionalExtension, Row};

use super::change::{Change, from_word, gone, row, word};
use super::{check, order, owner_columns};
use crate::error::{AppError, Result};
use crate::model::{ItemKind, ItemRef, Status, StatusCategory};

pub(super) fn add_defaults(change: &Change, space: &str) -> Result<()> {
    use StatusCategory::{Active, Done, NotStarted};
    for (name, category) in
        [("To do", NotStarted), ("In progress", Active), ("Review", Active), ("Done", Done)]
    {
        insert(change, space, None, name, category)?;
    }
    Ok(())
}

fn insert(
    change: &Change,
    space: &str,
    list: Option<&str>,
    name: &str,
    category: StatusCategory,
) -> Result<String> {
    let key = order::last(change, ItemKind::Status)?;
    let values = row! {
        "space_id": space, "list_id": list, "name": name, "category": word(category)?, "sort_key": key,
    };
    change.insert(ItemKind::Status, values)
}

/// The statuses a list uses, in order: its own if it has any, or its space's.
pub(super) fn used_by(conn: &Connection, list: &str) -> Result<Vec<Status>> {
    let own = found(conn, "list_id = ?", list)?;
    if !own.is_empty() {
        return Ok(own);
    }
    found(conn, "list_id IS NULL AND space_id = (SELECT space_id FROM list WHERE id = ?)", list)
}

/// One status, also when it is in Trash.
pub(super) fn one(conn: &Connection, id: &str) -> Result<Status> {
    find(conn, id)?.ok_or_else(gone)
}

pub(super) fn find(conn: &Connection, id: &str) -> Result<Option<Status>> {
    let mut query = conn.prepare_cached(&format!("SELECT {COLUMNS} FROM status WHERE id = ?"))?;
    Ok(query.query_row([id], from_row).optional()?)
}

fn found(conn: &Connection, which: &str, list: &str) -> Result<Vec<Status>> {
    let sql =
        format!("SELECT {COLUMNS} FROM status WHERE {which} AND deleted_at IS NULL ORDER BY sort_key, id");
    Ok(conn.prepare_cached(&sql)?.query_map([list], from_row)?.collect::<rusqlite::Result<_>>()?)
}

pub(super) const COLUMNS: &str = "id, space_id, list_id, name, category, sort_key";

pub(super) fn from_row(row: &Row) -> rusqlite::Result<Status> {
    Ok(Status {
        id: row.get(0)?,
        space_id: row.get(1)?,
        list_id: row.get(2)?,
        name: row.get(3)?,
        category: from_word(row.get(4)?)?,
        sort_key: row.get(5)?,
    })
}

/// The status in `set` that is closest to `wanted`: itself, the same name, the
/// same category, or the first one.
pub(super) fn nearest<'a>(set: &'a [Status], wanted: &Status) -> Option<&'a Status> {
    set.iter()
        .find(|status| status.id == wanted.id)
        .or_else(|| {
            set.iter().find(|status| status.name == wanted.name && status.category == wanted.category)
        })
        .or_else(|| set.iter().find(|status| status.category == wanted.category))
        .or_else(|| set.first())
}

/// Gives every task in a list a status that the list has, also the tasks in Trash.
pub(super) fn fit_tasks(change: &Change, list: &str) -> Result<()> {
    let set = used_by(change.tx, list)?;
    for (task, status) in tasks_with_status(change, "list_id = ?", list)? {
        let fitting = nearest(&set, &one(change.tx, &status)?).ok_or_else(gone)?;
        change.update_even_in_trash(ItemKind::Task, &task, row! { "status_id": fitting.id })?;
    }
    Ok(())
}

fn tasks_with_status(change: &Change, which: &str, id: &str) -> Result<Vec<(String, String)>> {
    let mut query = change.tx.prepare_cached(&format!("SELECT id, status_id FROM task WHERE {which}"))?;
    Ok(query.query_map([id], |row| Ok((row.get(0)?, row.get(1)?)))?.collect::<rusqlite::Result<_>>()?)
}

pub(super) fn create(
    change: &Change,
    owner: &ItemRef,
    name: &str,
    category: StatusCategory,
) -> Result<String> {
    let name = check::name(name, "status")?;
    let (space, list) = owner_columns(change, owner)?;
    if let Some(list) = &list
        && !has_own(change, list)?
    {
        return Err(AppError::invalid("This list uses the statuses of its space. Give it its own first."));
    }
    insert(change, &space, list.as_deref(), &name, category)
}

fn has_own(change: &Change, list: &str) -> Result<bool> {
    Ok(change.tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM status WHERE list_id = ? AND deleted_at IS NULL)",
        [list],
        |row| row.get(0),
    )?)
}

pub(super) fn set_category(change: &Change, id: &str, category: StatusCategory) -> Result<()> {
    change.update(ItemKind::Status, id, row! { "category": word(category)? })
}

pub(super) fn delete(change: &Change, id: &str, replacement: &str) -> Result<()> {
    let owner = |id: &str| change.row(ItemKind::Status, id, "space_id, list_id, deleted_at");
    let (old, new) = (owner(id)?.ok_or_else(gone)?, owner(replacement)?.ok_or_else(gone)?);
    if id == replacement || old != new || !old["deleted_at"].is_null() {
        return Err(AppError::invalid("Choose another status of the same place for its tasks."));
    }
    for (task, _) in tasks_with_status(change, "status_id = ?", id)? {
        change.update_even_in_trash(ItemKind::Task, &task, row! { "status_id": replacement })?;
    }
    change.update(ItemKind::Status, id, row! { "deleted_at": change.at })
}

/// Turning it on copies the space's statuses, so nothing looks different until I
/// change them. Turning it off goes back to the nearest ones of the space.
pub(super) fn set_own(change: &Change, list: &str, own: bool) -> Result<()> {
    let space = change.text(ItemKind::List, list, "space_id")?.ok_or_else(gone)?;
    if has_own(change, list)? == own {
        return Ok(());
    }
    let current = used_by(change.tx, list)?;
    for status in &current {
        if own {
            insert(change, &space, Some(list), &status.name, status.category)?;
        } else {
            change.update(ItemKind::Status, &status.id, row! { "deleted_at": change.at })?;
        }
    }
    fit_tasks(change, list)
}
