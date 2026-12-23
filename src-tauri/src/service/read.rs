//! Everything the UI loads. Only what is not in Trash, directly or through the
//! place it is in.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use rusqlite::{Connection, OptionalExtension, Row, params};

use super::change::{from_word, gone, word};
use super::{docs, statuses, time};
use crate::error::{AppError, Result};
use crate::model::{
    ChangeLine, ChecklistItem, Field, FieldOption, FieldType, FieldValue, Folder, ItemKind, ItemRef, List,
    NewStatus, Project, Repeat, Resource, SavedView, Space, Structure, Tag, Task, TaskDetail,
};

pub fn structure(conn: &Connection) -> Result<Structure> {
    let mut tags = item_tags(conn, &[ItemKind::Folder, ItemKind::List], None)?;
    let mut options: HashMap<String, Vec<FieldOption>> = HashMap::new();
    let all_options = rows(
        conn,
        "SELECT field_id, id, name, sort_key FROM field_option WHERE deleted_at IS NULL ORDER BY sort_key, id",
        |row| Ok((row.get(0)?, FieldOption { id: row.get(1)?, name: row.get(2)?, sort_key: row.get(3)? })),
    )?;
    for (field, option) in all_options {
        let field: String = field;
        options.entry(field).or_default().push(option);
    }

    Ok(Structure {
        spaces: rows(
            conn,
            "SELECT id, name, sort_key, created_at FROM space WHERE deleted_at IS NULL ORDER BY sort_key, id",
            |row| {
                Ok(Space {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    sort_key: row.get(2)?,
                    created_at: row.get(3)?,
                })
            },
        )?,
        folders: rows(
            conn,
            &format!("SELECT id, space_id, name, sort_key, {PROJECT} FROM live_folder ORDER BY sort_key, id"),
            |row| {
                let id: String = row.get(0)?;
                Ok(Folder {
                    space_id: row.get(1)?,
                    name: row.get(2)?,
                    sort_key: row.get(3)?,
                    project: project(row, 4, tags.remove(&id))?,
                    id,
                })
            },
        )?,
        lists: rows(
            conn,
            &format!(
                "SELECT id, space_id, folder_id, name, sort_key, {PROJECT} FROM live_list ORDER BY sort_key, id"
            ),
            |row| {
                let id: String = row.get(0)?;
                Ok(List {
                    space_id: row.get(1)?,
                    folder_id: row.get(2)?,
                    name: row.get(3)?,
                    sort_key: row.get(4)?,
                    project: project(row, 5, tags.remove(&id))?,
                    id,
                })
            },
        )?,
        statuses: rows(
            conn,
            &format!(
                "SELECT {} FROM status
                 WHERE deleted_at IS NULL AND space_id IN (SELECT id FROM space WHERE deleted_at IS NULL)
                   AND (list_id IS NULL OR list_id IN (SELECT id FROM live_list))
                 ORDER BY sort_key, id",
                statuses::COLUMNS
            ),
            statuses::from_row,
        )?,
        tags: rows(
            conn,
            "SELECT id, name FROM tag WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE, id",
            |row| Ok(Tag { id: row.get(0)?, name: row.get(1)? }),
        )?,
        fields: rows(
            conn,
            "SELECT id, space_id, list_id, name, type, sort_key FROM custom_field
             WHERE deleted_at IS NULL AND space_id IN (SELECT id FROM space WHERE deleted_at IS NULL)
               AND (list_id IS NULL OR list_id IN (SELECT id FROM live_list))
             ORDER BY sort_key, id",
            |row| {
                let id: String = row.get(0)?;
                Ok(Field {
                    space_id: row.get(1)?,
                    list_id: row.get(2)?,
                    name: row.get(3)?,
                    field_type: from_word(row.get(4)?)?,
                    sort_key: row.get(5)?,
                    options: options.remove(&id).unwrap_or_default(),
                    id,
                })
            },
        )?,
        resources: rows(
            conn,
            "SELECT id, item_kind, item_id, name, url, sort_key FROM resource
             WHERE deleted_at IS NULL
               AND (item_id IN (SELECT id FROM live_list) OR item_id IN (SELECT id FROM live_folder))
             ORDER BY sort_key, id",
            |row| {
                Ok(Resource {
                    id: row.get(0)?,
                    item: ItemRef { kind: from_word(row.get(1)?)?, id: row.get(2)? },
                    name: row.get(3)?,
                    url: row.get(4)?,
                    sort_key: row.get(5)?,
                })
            },
        )?,
        views: views(conn)?,
        docs: docs::tree(conn)?,
        timer: time::running(conn)?,
    })
}

const PROJECT: &str = "summary, description, status, priority, start_date, due_date";

fn project(row: &Row, first: usize, tags: Option<Vec<String>>) -> rusqlite::Result<Project> {
    Ok(Project {
        summary: row.get(first)?,
        description: row.get(first + 1)?,
        status: row.get::<_, Option<String>>(first + 2)?.map(from_word).transpose()?,
        priority: from_word(row.get(first + 3)?)?,
        start_date: row.get(first + 4)?,
        due_date: row.get(first + 5)?,
        tags: tags.unwrap_or_default(),
    })
}

fn views(conn: &Connection) -> Result<Vec<SavedView>> {
    let saved = rows(
        conn,
        "SELECT id, scope_kind, scope_id, layout, name, config, sort_key FROM saved_view
         WHERE deleted_at IS NULL
           AND (scope_id IN (SELECT id FROM live_list) OR scope_id IN (SELECT id FROM live_folder)
                OR scope_id IN (SELECT id FROM space WHERE deleted_at IS NULL))
         ORDER BY sort_key, id",
        |row| {
            let view =
                (row.get(0)?, from_word(row.get(1)?)?, row.get(2)?, from_word(row.get(3)?)?, row.get(4)?);
            Ok((view, row.get::<_, String>(5)?, row.get(6)?))
        },
    )?;
    // A view this version cannot read starts over. It must never keep the app from opening.
    let read = |((id, kind, scope, layout, name), config, sort_key): ((_, ItemKind, _, _, _), String, _)| {
        let config = serde_json::from_str(&config).ok()?;
        Some(SavedView { id, scope: ItemRef { kind, id: scope }, layout, name, config, sort_key })
    };
    Ok(saved.into_iter().filter_map(read).collect())
}

/// The tasks that show, all of them or only some.
pub fn tasks(conn: &Connection, only: Option<&BTreeSet<String>>) -> Result<Vec<Task>> {
    if only.is_some_and(BTreeSet::is_empty) {
        return Ok(Vec::new());
    }
    let ids = only.map(serde_json::to_string).transpose()?;
    let some = |column: &str| match ids {
        Some(_) => format!("WHERE {column} IN (SELECT value FROM json_each(?1))"),
        None => "WHERE ?1 IS NULL".into(),
    };

    let mut tags = item_tags(conn, &[ItemKind::Task], ids.as_deref())?;
    let options = "(SELECT * FROM field_option WHERE deleted_at IS NULL)";
    let mut fields = field_values(conn, options, &some("task_id"), ids.as_deref())?;
    let mut checklists: HashMap<String, (u32, u32)> = HashMap::new();
    let mut query = conn.prepare_cached(&format!(
        "SELECT task_id, sum(done), count(*) FROM checklist_item {} AND deleted_at IS NULL GROUP BY task_id",
        some("task_id")
    ))?;
    for row in query.query_map([&ids], |row| Ok((row.get(0)?, (row.get(1)?, row.get(2)?))))? {
        let (task, counts) = row?;
        checklists.insert(task, counts);
    }

    let mut repeats: HashMap<String, Repeat> = HashMap::new();
    let mut query =
        conn.prepare_cached(&format!("SELECT task_id, rule, date FROM recurrence {}", some("task_id")))?;
    for row in query.query_map([&ids], |row| Ok((row.get(0)?, row.get::<_, String>(1)?, row.get(2)?)))? {
        let (task, rule, date) = row?;
        repeats.insert(task, Repeat { rule: serde_json::from_str(&rule)?, date });
    }

    let mut tracked: HashMap<String, u32> = HashMap::new();
    let mut query = conn.prepare_cached(&format!(
        "SELECT task_id, CAST(round(sum(unixepoch(ended_at, 'subsec') - unixepoch(started_at, 'subsec'))) AS INTEGER)
         FROM time_entry {} AND ended_at IS NOT NULL AND deleted_at IS NULL GROUP BY task_id",
        some("task_id")
    ))?;
    for row in query.query_map([&ids], |row| Ok((row.get(0)?, row.get(1)?)))? {
        let (task, seconds) = row?;
        tracked.insert(task, seconds);
    }

    let mut blockers: HashMap<String, Vec<String>> = HashMap::new();
    let mut query = conn.prepare_cached(&format!(
        "SELECT blocked_id, blocker_id FROM dependency {} ORDER BY blocker_id",
        some("blocked_id")
    ))?;
    for row in query.query_map([&ids], |row| Ok((row.get::<_, String>(0)?, row.get(1)?)))? {
        let (task, blocker) = row?;
        blockers.entry(task).or_default().push(blocker);
    }

    let mut query = conn.prepare_cached(&format!(
        "SELECT id, list_id, parent_id, title, status_id, priority, start_date, due_date, due_time, estimate_minutes,
                sort_key, created_at, updated_at
         FROM live_task {} ORDER BY sort_key, id",
        some("id")
    ))?;
    let found = query.query_map([&ids], |row| {
        let id: String = row.get(0)?;
        let (checklist_done, checklist_total) = checklists.remove(&id).unwrap_or_default();
        Ok(Task {
            list_id: row.get(1)?,
            parent_id: row.get(2)?,
            title: row.get(3)?,
            status_id: row.get(4)?,
            priority: from_word(row.get(5)?)?,
            start_date: row.get(6)?,
            due_date: row.get(7)?,
            due_time: row.get(8)?,
            estimate_minutes: row.get(9)?,
            sort_key: row.get(10)?,
            created_at: row.get(11)?,
            updated_at: row.get(12)?,
            tracked_seconds: tracked.remove(&id).unwrap_or_default(),
            repeat: repeats.remove(&id),
            tags: tags.remove(&id).unwrap_or_default(),
            blocked_by: blockers.remove(&id).unwrap_or_default(),
            fields: fields.remove(&id).unwrap_or_default(),
            checklist_done,
            checklist_total,
            id,
        })
    })?;
    Ok(found.collect::<rusqlite::Result<_>>()?)
}

pub fn task_detail(conn: &Connection, id: &str) -> Result<TaskDetail> {
    let description = conn
        .query_row("SELECT description FROM live_task WHERE id = ?", [id], |row| row.get(0))
        .optional()?
        .ok_or_else(gone)?;
    let mut query = conn.prepare_cached(
        "SELECT id, text, done, sort_key FROM checklist_item WHERE task_id = ? AND deleted_at IS NULL ORDER BY sort_key, id",
    )?;
    let checklist = query
        .query_map([id], |row| {
            Ok(ChecklistItem { id: row.get(0)?, text: row.get(1)?, done: row.get(2)?, sort_key: row.get(3)? })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(TaskDetail { description, checklist, time: time::of_task(conn, id)? })
}

/// The last ten things that happened to the tasks of a folder or a list. What was
/// undone is left out, and so is dragging, which only changes the order.
pub fn changes(conn: &Connection, item: &ItemRef) -> Result<Vec<ChangeLine>> {
    let within = match item.kind {
        ItemKind::Folder => "task.list_id IN (SELECT id FROM live_list WHERE folder_id = ?)",
        ItemKind::List => "task.list_id = ?",
        _ => return Err(AppError::invalid("Only a folder or a list has latest changes.")),
    };
    // CROSS JOIN makes SQLite start with these tasks. It would read the whole log.
    let mut query = conn.prepare_cached(&format!(
        "SELECT a.id, a.created_at, actor = 'ai', task.id, task.title, a.action, status.name, status.category
         FROM task CROSS JOIN activity AS a ON a.entity = 'task' AND a.entity_id = task.id
         LEFT JOIN status ON a.action = 'update' AND status.id = json_extract(a.after, '$.status_id')
         WHERE {within} AND mode != 'undo'
           AND NOT EXISTS (SELECT 1 FROM activity AS later WHERE later.reverts = a.change_id)
           AND NOT (a.action = 'update' AND (SELECT count(*) FROM json_each(a.after) WHERE key NOT IN ('sort_key', 'repeatNext')) = 0)
         ORDER BY seq DESC LIMIT 10"
    ))?;
    let lines = query.query_map([&item.id], |row| {
        let status: Option<String> = row.get(6)?;
        Ok(ChangeLine {
            id: row.get(0)?,
            at: row.get(1)?,
            by_ai: row.get(2)?,
            task_id: row.get(3)?,
            title: row.get(4)?,
            action: from_word(row.get(5)?)?,
            status: match status {
                Some(name) => Some(NewStatus { name, category: from_word(row.get(7)?)? }),
                None => None,
            },
        })
    })?;
    Ok(lines.collect::<rusqlite::Result<_>>()?)
}

/// Tag ids by item. `ids` is a JSON list, or none for every item of these kinds.
pub(super) fn item_tags(
    conn: &Connection,
    kinds: &[ItemKind],
    ids: Option<&str>,
) -> Result<HashMap<String, Vec<String>>> {
    let mut found: HashMap<String, Vec<String>> = HashMap::new();
    let some = if ids.is_some() { "item_id IN (SELECT value FROM json_each(?2))" } else { "?2 IS NULL" };
    let mut query = conn.prepare_cached(&format!(
        "SELECT item_id, tag_id FROM item_tag JOIN tag ON tag.id = tag_id
         WHERE item_kind = ?1 AND {some} AND deleted_at IS NULL ORDER BY name COLLATE NOCASE"
    ))?;
    for kind in kinds {
        for row in query.query_map(params![word(kind)?, ids], |row| Ok((row.get(0)?, row.get(1)?)))? {
            let (item, tag) = row?;
            found.entry(item).or_default().push(tag);
        }
    }
    Ok(found)
}

type Values = HashMap<String, BTreeMap<String, FieldValue>>;

fn field_values(conn: &Connection, options: &str, some: &str, ids: Option<&str>) -> Result<Values> {
    let mut found: Values = HashMap::new();
    let mut query = conn.prepare_cached(&format!(
        "SELECT task_id, field_id, coalesce(text_value, date_value), number_value, checkbox_value FROM field_value {some}"
    ))?;
    let mut saved = query.query([ids])?;
    while let Some(row) = saved.next()? {
        let value = if let Some(text) = row.get(2)? {
            FieldValue::Text(text)
        } else if let Some(number) = row.get(3)? {
            FieldValue::Number(number)
        } else {
            FieldValue::Checkbox(row.get::<_, Option<bool>>(4)?.unwrap_or_default())
        };
        found.entry(row.get(0)?).or_default().insert(row.get(1)?, value);
    }

    let mut query = conn.prepare_cached(&format!(
        "SELECT task_id, field_choice.field_id, option_id FROM field_choice JOIN {options} AS option ON option.id = option_id
         {some} ORDER BY sort_key"
    ))?;
    let mut chosen = query.query([ids])?;
    while let Some(row) = chosen.next()? {
        let fields = found.entry(row.get(0)?).or_default();
        let choices = fields.entry(row.get(1)?).or_insert_with(|| FieldValue::Choices(Vec::new()));
        if let FieldValue::Choices(options) = choices {
            options.push(row.get(2)?);
        }
    }
    Ok(found)
}

/// The stored value of one custom field on one task. It includes options in Trash,
/// or undoing a change of the value would lose them.
pub(super) fn field_value(conn: &Connection, task: &str, field: &str) -> Result<Option<FieldValue>> {
    let ids = serde_json::to_string(&[task])?;
    let some = "WHERE task_id IN (SELECT value FROM json_each(?1))";
    Ok(field_values(conn, "field_option", some, Some(&ids))?
        .remove(task)
        .and_then(|mut fields| fields.remove(field)))
}

pub(super) fn field_type(conn: &Connection, field: &str) -> Result<FieldType> {
    conn.query_row("SELECT type FROM custom_field WHERE id = ? AND deleted_at IS NULL", [field], |row| {
        from_word(row.get(0)?)
    })
    .optional()?
    .ok_or_else(|| AppError::invalid("That field is no longer here."))
}

pub(super) fn rows<T>(
    conn: &Connection,
    sql: &str,
    read: impl FnMut(&Row) -> rusqlite::Result<T>,
) -> Result<Vec<T>> {
    Ok(conn.prepare_cached(sql)?.query_map([], read)?.collect::<rusqlite::Result<_>>()?)
}
