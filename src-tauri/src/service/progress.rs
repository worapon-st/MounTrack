//! How far a project was on each day, read from the activity log.

use std::collections::{BTreeMap, HashMap};

use rusqlite::Connection;

use super::change::from_word;
use crate::error::{AppError, Result};
use crate::model::{ItemKind, ItemRef, LogAction, ProgressDay, StatusCategory};

/// What the log said about a task so far.
#[derive(Default)]
struct Known {
    list: String,
    status: String,
    subtask: bool,
    trashed: bool,
}

/// How many tasks there were, by the end of every day on which that changed. Subtasks
/// and cancelled tasks do not count. A folder has the lists that are in it now.
pub fn progress(conn: &Connection, item: &ItemRef) -> Result<Vec<ProgressDay>> {
    let within = match item.kind {
        ItemKind::Folder => "folder_id = ?",
        ItemKind::List => "id = ?",
        _ => return Err(AppError::invalid("Only a folder or a list has progress.")),
    };
    let lists: Vec<String> = conn
        .prepare_cached(&format!("SELECT id FROM live_list WHERE {within}"))?
        .query_map([&item.id], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    let categories: HashMap<String, StatusCategory> = conn
        .prepare_cached("SELECT id, category FROM status")?
        .query_map([], |row| Ok((row.get(0)?, from_word(row.get(1)?)?)))?
        .collect::<rusqlite::Result<_>>()?;

    // A task gets into a list by an entry that says so, and may have left it since.
    let mut query = conn.prepare_cached(
        "WITH ever AS (
           SELECT DISTINCT entity_id FROM activity
           WHERE entity = 'task' AND after ->> 'list_id' IN (SELECT value FROM json_each(?))
         )
         SELECT a.entity_id, a.action, date(a.created_at, 'localtime'), a.after ->> 'list_id', a.after ->> 'status_id',
                json_type(a.after, '$.parent_id')
         FROM ever CROSS JOIN activity AS a ON a.entity = 'task' AND a.entity_id = ever.entity_id
         WHERE a.action != 'update' OR a.after ->> 'list_id' IS NOT NULL OR a.after ->> 'status_id' IS NOT NULL
            OR json_type(a.after, '$.parent_id') IS NOT NULL
         ORDER BY a.seq",
    )?;
    let mut entries = query.query([serde_json::to_string(&lists)?])?;
    let mut known: HashMap<String, Known> = HashMap::new();
    let mut now = ProgressDay::default();
    let mut days: BTreeMap<String, ProgressDay> = BTreeMap::new();
    while let Some(entry) = entries.next()? {
        let task = known.entry(entry.get(0)?).or_default();
        let counts = |task: &Known| {
            let here = !task.trashed && !task.subtask && lists.contains(&task.list);
            here.then(|| categories.get(&task.status).copied()).flatten()
        };
        let before = counts(task);
        match from_word(entry.get(1)?)? {
            LogAction::Create | LogAction::Restore => task.trashed = false,
            LogAction::Delete | LogAction::Purge => task.trashed = true,
            LogAction::Update => {}
        }
        if let Some(list) = entry.get(3)? {
            task.list = list;
        }
        if let Some(status) = entry.get(4)? {
            task.status = status;
        }
        if let Some(parent) = entry.get::<_, Option<String>>(5)? {
            task.subtask = parent != "null";
        }
        let after = counts(task);
        if before != after {
            now.add(before, -1);
            now.add(after, 1);
            let day: String = entry.get(2)?;
            days.insert(day.clone(), ProgressDay { day, ..now });
        }
    }
    Ok(days.into_values().collect())
}

impl ProgressDay {
    fn add(&mut self, category: Option<StatusCategory>, one: i32) {
        let (scope, started, completed) = match category {
            None | Some(StatusCategory::Cancelled) => (0, 0, 0),
            Some(StatusCategory::NotStarted) => (one, 0, 0),
            Some(StatusCategory::Active) => (one, one, 0),
            Some(StatusCategory::Done) => (one, one, one),
        };
        self.scope += scope;
        self.started += started;
        self.completed += completed;
    }
}
