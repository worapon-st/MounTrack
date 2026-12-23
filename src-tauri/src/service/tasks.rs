//! Tasks, subtasks and checklists.

use serde_json::Value;

use super::change::{Change, Row, gone, row, word};
use super::places::{check_dates, checked_day};
use super::{blockers, check, fields, order, repeat, statuses, tags, time};
use crate::day::Day;
use crate::error::{AppError, Result};
use crate::model::{ItemKind, ItemRef, Status, StatusCategory, TaskEdit};

pub(super) fn create(
    change: &Change,
    list: &str,
    parent: Option<&str>,
    title: &str,
    edits: &[TaskEdit],
) -> Result<String> {
    // A subtask is always in the list of its task.
    let list = match parent {
        Some(parent) => {
            if change.text(ItemKind::Task, parent, "parent_id")?.is_some() {
                return Err(AppError::invalid("A subtask cannot have subtasks of its own."));
            }
            change.text(ItemKind::Task, parent, "list_id")?.ok_or_else(gone)?
        }
        None => change.text(ItemKind::List, list, "id")?.ok_or_else(gone)?,
    };
    let set = statuses::used_by(change.tx, &list)?;
    let first = set.iter().find(|status| status.category == StatusCategory::NotStarted).or(set.first());
    let values = row! {
        "list_id": list,
        "parent_id": parent,
        "title": valid_title(title)?,
        "status_id": first.ok_or_else(gone)?.id,
        "sort_key": order::last(change, ItemKind::Task)?,
    };
    let id = change.insert_with(ItemKind::Task, values, |id| edit_all(change, &[id.into()], edits))?;
    if category_of(change, &id)? == StatusCategory::Done {
        repeat::finished(change, &id)?;
    }
    Ok(id)
}

fn valid_title(title: &str) -> Result<String> {
    check::line(title, "Give the task a title.", 500)
}

/// Makes the same edits to every task. Moving several keeps them in the given order.
pub(super) fn edit(change: &Change, ids: &[String], edits: &[TaskEdit]) -> Result<()> {
    let mut before = Vec::new();
    if edits.iter().any(|edit| matches!(edit, TaskEdit::Status(_) | TaskEdit::Category(_))) {
        for id in ids {
            if !before.iter().any(|(known, _)| *known == id) {
                before.push((id, category_of(change, id)?));
            }
        }
    }
    edit_all(change, ids, edits)?;
    for (id, before) in before {
        let now = category_of(change, id)?;
        if now == before {
            continue;
        }
        if now == StatusCategory::Done {
            repeat::finished(change, id)?;
        }
        if matches!(now, StatusCategory::Done | StatusCategory::Cancelled) {
            time::stop_on(change, id)?;
        }
    }
    Ok(())
}

fn category_of(change: &Change, task: &str) -> Result<StatusCategory> {
    let status = change.text(ItemKind::Task, task, "status_id")?.ok_or_else(gone)?;
    Ok(statuses::one(change.tx, &status)?.category)
}

fn edit_all(change: &Change, ids: &[String], edits: &[TaskEdit]) -> Result<()> {
    // Tasks move before subtasks, so a subtask that is chosen too goes along and stays one.
    for edit in edits {
        let TaskEdit::List(list) = edit else { continue };
        for subtasks in [false, true] {
            for id in ids {
                if change.text(ItemKind::Task, id, "parent_id")?.is_some() == subtasks {
                    move_to(change, id, list)?;
                }
            }
        }
    }
    let mut previous: Option<&str> = None;
    for id in ids {
        change.text(ItemKind::Task, id, "id")?;
        let own: Vec<TaskEdit> = edits
            .iter()
            .map(|edit| match (edit, previous) {
                (TaskEdit::After(_), Some(previous)) => TaskEdit::After(Some(previous.into())),
                _ => edit.clone(),
            })
            .collect();
        edit_one(change, id, &own)?;
        previous = Some(id);
    }
    Ok(())
}

fn edit_one(change: &Change, id: &str, edits: &[TaskEdit]) -> Result<()> {
    // Everything that is a plain column is saved and logged as one change.
    let mut values = Row::new();
    for edit in edits {
        let item = || ItemRef { kind: ItemKind::Task, id: id.into() };
        match edit {
            TaskEdit::Title(title) => values.extend(row! { "title": valid_title(title)? }),
            TaskEdit::Description(text) => values.extend(row! { "description": text }),
            TaskEdit::Priority(priority) => values.extend(row! { "priority": word(priority)? }),
            TaskEdit::Start(day) => {
                values.extend(row! { "start_date": checked_day(change, day.as_deref())? })
            }
            TaskEdit::Due(day) => {
                values.extend(row! { "due_date": checked_day(change, day.as_deref())? });
                if day.is_none() {
                    values.extend(row! { "due_time": Value::Null });
                }
            }
            TaskEdit::Shift(days) => {
                let dates = change.row(ItemKind::Task, id, "start_date, due_date")?.ok_or_else(gone)?;
                for (column, day) in dates {
                    let Some(day) = day.as_str().and_then(Day::read) else { continue };
                    let moved = Day(day.0 + i64::from(*days)).to_string();
                    values.insert(column, checked_day(change, Some(&moved))?.into());
                }
            }
            TaskEdit::DueTime(time) => {
                time.as_deref().map(check::time).transpose()?;
                values.extend(row! { "due_time": time });
            }
            TaskEdit::Estimate(minutes) => values.extend(row! { "estimate_minutes": minutes }),
            TaskEdit::Status(status) => {
                let wanted = statuses::one(change.tx, status)?;
                values.extend(
                    row! { "status_id": status_in_list(change, id, |set| statuses::nearest(set, &wanted))? },
                );
            }
            TaskEdit::Category(category) => {
                if let Some(status) = in_category(change, id, *category)? {
                    values.extend(row! { "status_id": status });
                }
            }
            TaskEdit::AddTag(name) => tags::add(change, &item(), name)?,
            TaskEdit::RemoveTag(tag) => tags::remove(change, &item(), tag)?,
            TaskEdit::AddBlocker(blocker) => blockers::add(change, id, blocker)?,
            TaskEdit::RemoveBlocker(blocker) => blockers::remove(change, id, blocker)?,
            TaskEdit::Field { id: field, value } => fields::set(change, id, field, value.as_ref())?,
            // Done before all else: the list decides which statuses and fields there are.
            TaskEdit::List(_) => {}
            // Done after all else, because it needs the due date.
            TaskEdit::Repeat(_) => {}
            TaskEdit::After(after) => order::place(change, ItemKind::Task, id, after.as_deref())?,
        }
    }
    let dates = change.row(ItemKind::Task, id, "title, start_date, due_date, due_time")?.ok_or_else(gone)?;
    let final_value = |column: &str| values.get(column).unwrap_or(&dates[column]).as_str();
    let of = format!(" of “{}”", final_value("title").unwrap_or_default());
    check_dates(final_value("start_date"), final_value("due_date"), &of)?;
    if final_value("due_time").is_some() && final_value("due_date").is_none() {
        return Err(AppError::invalid("Choose a due date before a time."));
    }
    let no_date = values.contains_key("due_date") && final_value("due_date").is_none();
    if !values.is_empty() {
        change.update(ItemKind::Task, id, values)?;
    }
    let rule = edits.iter().rev().find_map(|edit| match edit {
        TaskEdit::Repeat(rule) => Some(rule.as_ref()),
        _ => None,
    });
    match rule {
        Some(rule) => repeat::set(change, id, rule),
        // Without a date there is nothing to count from.
        None if no_date => repeat::set(change, id, None),
        None => Ok(()),
    }
}

fn status_in_list(
    change: &Change,
    task: &str,
    choose: impl for<'a> FnOnce(&'a [Status]) -> Option<&'a Status>,
) -> Result<String> {
    let list = change.text(ItemKind::Task, task, "list_id")?.ok_or_else(gone)?;
    let set = statuses::used_by(change.tx, &list)?;
    Ok(choose(&set).ok_or_else(gone)?.id.clone())
}

/// None when the task is already in that category, so Review stays Review.
fn in_category(change: &Change, task: &str, category: StatusCategory) -> Result<Option<String>> {
    let now = statuses::one(change.tx, &change.text(ItemKind::Task, task, "status_id")?.ok_or_else(gone)?)?;
    if now.category == category {
        return Ok(None);
    }
    let list = change.text(ItemKind::Task, task, "list_id")?.ok_or_else(gone)?;
    let set = statuses::used_by(change.tx, &list)?;
    match set.iter().find(|status| status.category == category) {
        Some(status) => Ok(Some(status.id.clone())),
        None => {
            let name = change.text(ItemKind::List, &list, "name")?.unwrap_or_default();
            let what = match category {
                StatusCategory::NotStarted => "not started",
                StatusCategory::Active => "active",
                StatusCategory::Done => "done",
                StatusCategory::Cancelled => "cancelled",
            };
            Err(AppError::invalid(format!(
                "“{name}” has no status for {what} tasks. Add one in its statuses."
            )))
        }
    }
}

/// A task takes its subtasks along. A subtask leaves its task and stands alone.
fn move_to(change: &Change, id: &str, list: &str) -> Result<()> {
    change.text(ItemKind::List, list, "id")?;
    if change.text(ItemKind::Task, id, "list_id")?.as_deref() == Some(list) {
        return Ok(());
    }
    let set = statuses::used_by(change.tx, list)?;
    let mut query =
        change.tx.prepare_cached("SELECT id, status_id FROM task WHERE id = ?1 OR parent_id = ?1")?;
    let family = query
        .query_map([id], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect::<rusqlite::Result<Vec<(String, String)>>>()?;
    for (member, status) in family {
        let fitting = statuses::nearest(&set, &statuses::one(change.tx, &status)?).ok_or_else(gone)?;
        let mut values = row! { "list_id": list, "status_id": fitting.id };
        if member == id {
            values.extend(row! { "parent_id": Value::Null });
        }
        change.update_even_in_trash(ItemKind::Task, &member, values)?;
    }
    Ok(())
}

pub(super) fn add_step(change: &Change, task: &str, text: &str) -> Result<String> {
    change.text(ItemKind::Task, task, "id")?;
    let key = order::last(change, ItemKind::ChecklistItem)?;
    change
        .insert(ItemKind::ChecklistItem, row! { "task_id": task, "text": valid_step(text)?, "sort_key": key })
}

fn valid_step(text: &str) -> Result<String> {
    check::line(text, "Write what the step is.", 500)
}

pub(super) fn edit_step(change: &Change, id: &str, text: &str, done: bool) -> Result<()> {
    change.update(ItemKind::ChecklistItem, id, row! { "text": valid_step(text)?, "done": done })
}
