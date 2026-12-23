//! Custom fields and their values. Each type of value has its own column.

use rusqlite::params;
use serde_json::Value;

use super::change::{Change, Row, gone, row, word};
use super::{check, order, owner_columns, read};
use crate::error::{AppError, Result};
use crate::model::{FieldType, FieldValue, ItemKind, ItemRef};

/// In the log, a value is a column of its task with this in front of the field's id.
pub(super) const LOG_PREFIX: &str = "field:";

pub(super) fn create(
    change: &Change,
    owner: &ItemRef,
    name: &str,
    field_type: FieldType,
    options: &[String],
) -> Result<String> {
    let name = check::name(name, "field")?;
    let (space, list) = owner_columns(change, owner)?;
    let key = order::last(change, ItemKind::Field)?;
    let values = row! {
        "space_id": space, "list_id": list, "name": name, "type": word(field_type)?, "sort_key": key,
    };
    let field = change.insert(ItemKind::Field, values)?;
    for option in options {
        create_option(change, &field, option)?;
    }
    Ok(field)
}

pub(super) fn create_option(change: &Change, field: &str, name: &str) -> Result<String> {
    if !matches!(read::field_type(change.tx, field)?, FieldType::Select | FieldType::MultiSelect) {
        return Err(AppError::invalid("Only a select field has options."));
    }
    let key = order::last(change, ItemKind::FieldOption)?;
    change.insert(
        ItemKind::FieldOption,
        row! { "field_id": field, "name": check::name(name, "option")?, "sort_key": key },
    )
}

/// Sets or clears one value after checking that it fits the field.
pub(super) fn set(change: &Change, task: &str, field: &str, value: Option<&FieldValue>) -> Result<()> {
    let applies: bool = change.tx.query_row(
        "SELECT EXISTS (
           SELECT 1 FROM task JOIN list ON list.id = task.list_id JOIN custom_field AS f ON f.space_id = list.space_id
           WHERE task.id = ?1 AND f.id = ?2 AND (f.list_id IS NULL OR f.list_id = list.id))",
        [task, field],
        |row| row.get(0),
    )?;
    if !applies {
        return Err(AppError::invalid("The task's list does not have that field."));
    }
    let value = value.map(|value| fitting(change, field, value)).transpose()?.flatten();
    write(change, task, field, value.as_ref())
}

/// The value in its stored shape. An empty value clears the field.
fn fitting(change: &Change, field: &str, value: &FieldValue) -> Result<Option<FieldValue>> {
    let field_type = read::field_type(change.tx, field)?;
    Ok(match (field_type, value) {
        (_, FieldValue::Text(text)) if text.trim().is_empty() => None,
        (FieldType::Text, FieldValue::Text(text)) => Some(FieldValue::Text(check::line(text, "", 2000)?)),
        (FieldType::Url, FieldValue::Text(text)) => Some(FieldValue::Text(check::url(text)?)),
        (FieldType::Date, FieldValue::Text(day)) => {
            check::day(change.tx, day)?;
            Some(value.clone())
        }
        (FieldType::Number, FieldValue::Number(number)) if number.is_finite() => Some(value.clone()),
        (FieldType::Checkbox, FieldValue::Checkbox(_)) => Some(value.clone()),
        (FieldType::Select | FieldType::MultiSelect, FieldValue::Choices(options)) => {
            if field_type == FieldType::Select && options.len() > 1 {
                return Err(AppError::invalid("That field holds one option."));
            }
            for option in options {
                if change.text(ItemKind::FieldOption, option, "field_id")?.as_deref() != Some(field) {
                    return Err(gone());
                }
            }
            (!options.is_empty()).then(|| value.clone())
        }
        _ => return Err(AppError::invalid("That value does not fit the field.")),
    })
}

/// Undo writes old values back with this, also for a task or field in Trash.
pub(super) fn write(change: &Change, task: &str, field: &str, value: Option<&FieldValue>) -> Result<()> {
    let before = read::field_value(change.tx, task, field)?;
    if before.as_ref() == value {
        return Ok(());
    }
    for table in ["field_value", "field_choice"] {
        change
            .tx
            .execute(&format!("DELETE FROM {table} WHERE task_id = ? AND field_id = ?"), [task, field])?;
    }
    let is_date = matches!(value, Some(FieldValue::Text(_)))
        && change.row(ItemKind::Field, field, "type")?.is_some_and(|row| row["type"] == "date");
    let (mut text, mut day, mut number, mut checkbox) = (None, None, None, None);
    match value {
        Some(FieldValue::Text(value)) if is_date => day = Some(value),
        Some(FieldValue::Text(value)) => text = Some(value),
        Some(FieldValue::Number(value)) => number = Some(value),
        Some(FieldValue::Checkbox(value)) => checkbox = Some(value),
        Some(FieldValue::Choices(options)) => {
            for option in options {
                change.tx.execute(
                    "INSERT INTO field_choice (task_id, field_id, option_id) VALUES (?, ?, ?)",
                    [task, field, option],
                )?;
            }
        }
        None => {}
    }
    if text.is_some() || day.is_some() || number.is_some() || checkbox.is_some() {
        change.tx.execute(
            "INSERT INTO field_value (task_id, field_id, text_value, date_value, number_value, checkbox_value)
             VALUES (?, ?, ?, ?, ?, ?)",
            params![task, field, text, day, number, checkbox],
        )?;
    }
    let entry = |value: Option<&FieldValue>| -> Result<Row> {
        Ok(Row::from_iter([(
            format!("{LOG_PREFIX}{field}"),
            value.map_or(Ok(Value::Null), serde_json::to_value)?,
        )]))
    };
    change.log_values(ItemKind::Task, task, entry(before.as_ref())?, entry(value)?)
}
