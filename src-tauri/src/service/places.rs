//! Spaces, folders and lists, and what a folder or list says about itself.

use super::change::{Change, gone, row, word};
use super::{check, order, statuses, tags};
use crate::error::{AppError, Result};
use crate::model::{ItemKind, ItemRef, ProjectEdit};

pub(super) fn create_space(change: &Change, name: &str) -> Result<String> {
    let name = check::name(name, "space")?;
    let space = change
        .insert(ItemKind::Space, row! { "name": name, "sort_key": order::last(change, ItemKind::Space)? })?;
    statuses::add_defaults(change, &space)?;
    Ok(space)
}

pub(super) fn create_folder(change: &Change, space: &str, name: &str) -> Result<String> {
    let name = check::name(name, "folder")?;
    change.text(ItemKind::Space, space, "id")?;
    let key = order::last(change, ItemKind::Folder)?;
    change.insert(ItemKind::Folder, row! { "space_id": space, "name": name, "sort_key": key })
}

pub(super) fn create_list(change: &Change, space: &str, folder: Option<&str>, name: &str) -> Result<String> {
    let name = check::name(name, "list")?;
    check_folder(change, space, folder)?;
    let key = order::last(change, ItemKind::List)?;
    change.insert(
        ItemKind::List,
        row! { "space_id": space, "folder_id": folder, "name": name, "sort_key": key },
    )
}

fn check_folder(change: &Change, space: &str, folder: Option<&str>) -> Result<()> {
    change.text(ItemKind::Space, space, "id")?;
    match folder.map(|folder| change.text(ItemKind::Folder, folder, "space_id")).transpose()? {
        Some(Some(owner)) if owner != space => Err(AppError::invalid("That folder is in another space.")),
        _ => Ok(()),
    }
}

/// A list that goes to another space takes its tasks, and each gets the nearest
/// status there. Its own statuses and fields go with it.
pub(super) fn move_list(change: &Change, id: &str, space: &str, folder: Option<&str>) -> Result<()> {
    check_folder(change, space, folder)?;
    let from = change.text(ItemKind::List, id, "space_id")?.ok_or_else(gone)?;
    if from != space {
        for kind in [ItemKind::Status, ItemKind::Field] {
            let own: Vec<String> = change
                .tx
                .prepare(&format!("SELECT id FROM {} WHERE list_id = ?", super::change::table(kind)))?
                .query_map([id], |row| row.get(0))?
                .collect::<rusqlite::Result<_>>()?;
            for item in own {
                change.update_even_in_trash(kind, &item, row! { "space_id": space })?;
            }
        }
    }
    change.update(ItemKind::List, id, row! { "space_id": space, "folder_id": folder })?;
    statuses::fit_tasks(change, id)
}

pub(super) fn edit(change: &Change, item: &ItemRef, edits: &[ProjectEdit]) -> Result<()> {
    check_project(item)?;
    for edit in edits {
        let values = match edit {
            ProjectEdit::Summary(text) => {
                row! { "summary": text.split_whitespace().collect::<Vec<_>>().join(" ") }
            }
            ProjectEdit::Description(text) => row! { "description": text },
            ProjectEdit::Status(status) => row! { "status": status.map(word).transpose()? },
            ProjectEdit::Priority(priority) => row! { "priority": word(priority)? },
            ProjectEdit::Start(day) => row! { "start_date": checked_day(change, day.as_deref())? },
            ProjectEdit::Due(day) => row! { "due_date": checked_day(change, day.as_deref())? },
            ProjectEdit::AddTag(name) => {
                tags::add(change, item, name)?;
                continue;
            }
            ProjectEdit::RemoveTag(tag) => {
                tags::remove(change, item, tag)?;
                continue;
            }
        };
        change.update(item.kind, &item.id, values)?;
    }
    let dates = change.row(item.kind, &item.id, "start_date, due_date")?.ok_or_else(gone)?;
    check_dates(dates["start_date"].as_str(), dates["due_date"].as_str(), "")
}

pub(super) fn checked_day<'a>(change: &Change, day: Option<&'a str>) -> Result<Option<&'a str>> {
    if let Some(day) = day {
        check::day(change.tx, day)?;
    }
    Ok(day)
}

/// `of` names the task when several are changed at once.
pub(super) fn check_dates(start: Option<&str>, due: Option<&str>, of: &str) -> Result<()> {
    match (start, due) {
        (Some(start), Some(due)) if start > due => {
            Err(AppError::invalid(format!("The start date{of} would be after the due date.")))
        }
        _ => Ok(()),
    }
}

fn check_project(item: &ItemRef) -> Result<()> {
    match item.kind {
        ItemKind::Folder | ItemKind::List => Ok(()),
        _ => Err(AppError::invalid("Only a folder or a list has these properties.")),
    }
}

/// `url` is a web address, or `doc:ID` for a doc of mine.
pub(super) fn add_resource(change: &Change, item: &ItemRef, name: &str, url: &str) -> Result<String> {
    check_project(item)?;
    change.text(item.kind, &item.id, "id")?;
    let url = match url.strip_prefix("doc:") {
        Some(doc) => {
            change.text(ItemKind::Doc, doc, "id")?;
            url.into()
        }
        None => check::url(url)?,
    };
    let name = if name.trim().is_empty() { url.clone() } else { name.into() };
    change.insert(
        ItemKind::Resource,
        row! {
            "item_kind": word(item.kind)?,
            "item_id": item.id,
            "name": check::line(&name, "Give the link a name.", 2000)?,
            "url": url,
            "sort_key": order::last(change, ItemKind::Resource)?,
        },
    )
}
