//! Tasks that come back. Finishing one makes the next, never more than one.

use rusqlite::{OptionalExtension, params};
use serde_json::{Value, json};

use super::change::{Change, Row, gone, row};
use super::{fields, order, read, statuses, tags};
use crate::day::Day;
use crate::error::{AppError, Result};
use crate::model::{ItemKind, ItemRef, Repeat, RepeatRule, StatusCategory};
use crate::recurrence;

/// In the log these are columns of the task: its rule, and the task that came after it.
pub(super) const RULE: &str = "repeat";
pub(super) const NEXT: &str = "repeatNext";

/// Sets or clears the rule. A task without a due date gets the first day of the rule.
pub(super) fn set(change: &Change, task: &str, rule: Option<&RepeatRule>) -> Result<()> {
    let Some(rule) = rule else { return write(change, task, RULE, &Value::Null) };
    let rule = valid(rule)?;
    if change.text(ItemKind::Task, task, "parent_id")?.is_some() {
        return Err(AppError::invalid("A subtask comes back with its task. Set the repeat there."));
    }
    let date = match change.text(ItemKind::Task, task, "due_date")? {
        Some(due) => due,
        None => {
            let today = today(change)?;
            let first = recurrence::next(&rule, today, Day(today.0 - 1)).ok_or_else(gone)?.to_string();
            if let Some(start) =
                change.text(ItemKind::Task, task, "start_date")?.filter(|start| *start > first)
            {
                return Err(AppError::invalid(format!("It starts on {start}. Choose a due date first.")));
            }
            change.update(ItemKind::Task, task, row! { "due_date": first })?;
            first
        }
    };
    if saved(change, task)?.is_some_and(|now| now.rule == rule) {
        return Ok(());
    }
    write(change, task, RULE, &serde_json::to_value(Repeat { rule, date })?)
}

fn valid(rule: &RepeatRule) -> Result<RepeatRule> {
    let (RepeatRule::Day { interval }
    | RepeatRule::Week { interval, .. }
    | RepeatRule::Month { interval, .. }
    | RepeatRule::Year { interval, .. }) = rule;
    if !(1..=999).contains(interval) {
        return Err(AppError::invalid("Repeat every 1 to 999."));
    }
    let mut rule = rule.clone();
    let fits = match &mut rule {
        RepeatRule::Day { .. } => true,
        RepeatRule::Week { days, .. } => {
            days.sort_unstable();
            days.dedup();
            if days.is_empty() {
                return Err(AppError::invalid("Choose at least one day of the week."));
            }
            days.iter().all(|day| *day < 7)
        }
        RepeatRule::Month { day, .. } => (1..=31).contains(day),
        // 2028 is a leap year, so 29 February counts.
        RepeatRule::Year { month, day, .. } => Day::read(&format!("2028-{month:02}-{day:02}")).is_some(),
    };
    if fits { Ok(rule) } else { Err(AppError::invalid("That day is not on the calendar.")) }
}

/// Today on my own clock.
pub(super) fn today(change: &Change) -> Result<Day> {
    let text: String = change.tx.query_row("SELECT date('now', 'localtime')", [], |row| row.get(0))?;
    Day::read(&text).ok_or_else(gone)
}

fn saved(change: &Change, task: &str) -> Result<Option<Repeat>> {
    let mut query = change.tx.prepare_cached("SELECT rule, date FROM recurrence WHERE task_id = ?")?;
    let found = query.query_row([task], |row| Ok((row.get::<_, String>(0)?, row.get(1)?))).optional()?;
    found.map(|(rule, date)| Ok(Repeat { rule: serde_json::from_str(&rule)?, date })).transpose()
}

/// Saves the rule or the next task, and logs what it was. Undo comes here too.
pub(super) fn write(change: &Change, task: &str, key: &str, value: &Value) -> Result<()> {
    let next: Option<String> = change
        .tx
        .prepare_cached("SELECT next_id FROM recurrence WHERE task_id = ?")?
        .query_row([task], |row| row.get(0))
        .optional()?
        .flatten();
    let rule = serde_json::to_value(saved(change, task)?)?;
    let before = if key == RULE { rule } else { json!(next) };
    if before == *value {
        return Ok(());
    }
    if key == NEXT {
        change
            .tx
            .prepare_cached("UPDATE recurrence SET next_id = ? WHERE task_id = ?")?
            .execute(params![value.as_str(), task])?;
    } else if value.is_null() {
        // Forgetting the next one is a step of its own, or Undo would not bring it back.
        write(change, task, NEXT, &Value::Null)?;
        change.tx.execute("DELETE FROM recurrence WHERE task_id = ?", [task])?;
    } else {
        let Repeat { rule, date } = serde_json::from_value(value.clone())?;
        change
            .tx
            .prepare_cached(
                "INSERT INTO recurrence (task_id, rule, date) VALUES (?1, ?2, ?3)
                 ON CONFLICT (task_id) DO UPDATE SET rule = ?2, date = ?3",
            )?
            .execute(params![task, serde_json::to_string(&rule)?, date])?;
    }
    let entry = |value: &Value| Row::from_iter([(key.to_string(), value.clone())]);
    change.log_values(ItemKind::Task, task, entry(&before), entry(value))
}

/// The task was finished. Makes the next one, unless a later one of the same row is
/// still here from the last time it was finished.
pub(super) fn finished(change: &Change, task: &str) -> Result<()> {
    let Some(Repeat { rule, date }) = saved(change, task)? else { return Ok(()) };
    let has_later: bool = change
        .tx
        .prepare_cached(
            "WITH RECURSIVE later (id) AS (
               SELECT next_id FROM recurrence WHERE task_id = ?1
               UNION SELECT next_id FROM recurrence JOIN later ON task_id = later.id)
             SELECT EXISTS (SELECT 1 FROM live_task WHERE id IN (SELECT id FROM later))",
        )?
        .query_row([task], |row| row.get(0))?;
    if has_later {
        return Ok(());
    }
    let from = Day::read(&date).ok_or_else(gone)?;
    let due = change.text(ItemKind::Task, task, "due_date")?.and_then(|due| Day::read(&due)).unwrap_or(from);
    // The rule ends with the calendar.
    let Some(day) = recurrence::next(&rule, from, from.max(due).max(today(change)?)) else { return Ok(()) };

    let next = copy(change, task, None, day.0 - due.0, |next| {
        order::place(change, ItemKind::Task, next, Some(task))?;
        write(
            change,
            next,
            RULE,
            &serde_json::to_value(Repeat { rule: rule.clone(), date: day.to_string() })?,
        )
    })?;
    let mut query = change
        .tx
        .prepare_cached("SELECT id FROM task WHERE parent_id = ? AND deleted_at IS NULL ORDER BY sort_key")?;
    let subtasks = query.query_map([task], |row| row.get(0))?.collect::<rusqlite::Result<Vec<String>>>()?;
    for subtask in subtasks {
        copy(change, &subtask, Some(&next), day.0 - due.0, |_| Ok(()))?;
    }
    write(change, task, NEXT, &json!(next))
}

/// The same task not started yet, with its dates `days` later and its checklist open.
fn copy(
    change: &Change,
    task: &str,
    parent: Option<&str>,
    days: i64,
    and: impl FnOnce(&str) -> Result<()>,
) -> Result<String> {
    let columns =
        "list_id, title, description, priority, start_date, due_date, due_time, estimate_minutes, status_id";
    let mut values = change.row(ItemKind::Task, task, columns)?.ok_or_else(gone)?;
    for column in ["start_date", "due_date"] {
        let day = values[column].as_str().and_then(Day::read).map(|day| Day(day.0 + days));
        values
            .insert(column.into(), json!(day.filter(|day| day.parts().0 <= 9999).map(|day| day.to_string())));
    }
    if values["due_date"].is_null() {
        values.insert("due_time".into(), Value::Null);
    }
    let set = statuses::used_by(change.tx, values["list_id"].as_str().unwrap_or_default())?;
    if let Some(first) =
        set.iter().find(|status| status.category == StatusCategory::NotStarted).or(set.first())
    {
        values.insert("status_id".into(), json!(first.id));
    }
    values.extend(row! { "parent_id": parent, "sort_key": order::last(change, ItemKind::Task)? });

    let made = change.insert_with(ItemKind::Task, values, |made| {
        let item = |id: &str| ItemRef { kind: ItemKind::Task, id: id.into() };
        tags::set(change, &item(made), &tags::of(change, &item(task))?)?;
        let mut query = change.tx.prepare_cached(
            "SELECT field_id FROM field_value WHERE task_id = ?1 UNION SELECT field_id FROM field_choice WHERE task_id = ?1",
        )?;
        let with_value = query.query_map([task], |row| row.get(0))?.collect::<rusqlite::Result<Vec<String>>>()?;
        for field in with_value {
            fields::write(change, made, &field, read::field_value(change.tx, task, &field)?.as_ref())?;
        }
        and(made)
    })?;
    let mut query = change.tx.prepare_cached(
        "SELECT text FROM checklist_item WHERE task_id = ? AND deleted_at IS NULL ORDER BY sort_key",
    )?;
    for text in query.query_map([task], |row| row.get::<_, String>(0))? {
        let key = order::last(change, ItemKind::ChecklistItem)?;
        change.insert(ItemKind::ChecklistItem, row! { "task_id": made, "text": text?, "sort_key": key })?;
    }
    Ok(made)
}
