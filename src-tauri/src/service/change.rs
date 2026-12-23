//! One user action: a transaction, a log entry for everything it touched, and the
//! answer to the UI. Nothing else writes to my data, so none of it can be skipped.

use std::cell::{Cell, RefCell};
use std::collections::BTreeSet;

use rusqlite::types::{Value as Sql, ValueRef};
use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior, params, params_from_iter};
use serde_json::{Map, Value, json};
use uuid::Uuid;

use super::{read, search, time};
use crate::error::{AppError, Result};
use crate::model::{Delta, ItemKind, ItemRef, LogAction};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Actor {
    Me,
    Ai,
}

impl Actor {
    fn word(self) -> &'static str {
        match self {
            Actor::Me => "me",
            Actor::Ai => "ai",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Mode {
    Do,
    Undo,
    Redo,
}

/// Column names and their values.
pub(super) type Row = Map<String, Value>;

pub(super) struct Change<'a> {
    pub tx: &'a Transaction<'a>,
    pub at: String,
    id: String,
    actor: Actor,
    mode: Mode,
    reverts: Option<String>,
    /// Items of this kind are not logged for now.
    quiet: Cell<Option<ItemKind>>,
    tasks: RefCell<BTreeSet<String>>,
    docs: RefCell<BTreeSet<String>>,
    messages: Cell<bool>,
    structure: Cell<bool>,
    reload: Cell<bool>,
    agent: Cell<bool>,
    pub skipped: Cell<u32>,
}

/// Runs `work` in one transaction and reports what changed. An error rolls
/// everything back. `work` returns the id of what it made, if anything.
pub(super) fn write(
    conn: &mut Connection,
    actor: Actor,
    work: impl FnOnce(&Change) -> Result<Option<String>>,
) -> Result<Delta> {
    revert(conn, actor, Mode::Do, None, work)
}

/// The same for Undo and Redo, which also name the change they take back.
pub(super) fn revert(
    conn: &mut Connection,
    actor: Actor,
    mode: Mode,
    reverts: Option<String>,
    work: impl FnOnce(&Change) -> Result<Option<String>>,
) -> Result<Delta> {
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let at = tx.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", [], |row| row.get(0))?;
    let change = Change {
        tx: &tx,
        at,
        id: new_id(),
        actor,
        mode,
        reverts,
        quiet: Cell::default(),
        tasks: RefCell::default(),
        docs: RefCell::default(),
        messages: Cell::default(),
        structure: Cell::default(),
        reload: Cell::default(),
        agent: Cell::default(),
        skipped: Cell::default(),
    };
    let id = work(&change)?;
    let delta = change.delta(id)?;
    tx.commit()?;
    Ok(delta)
}

pub(super) fn table(kind: ItemKind) -> &'static str {
    match kind {
        ItemKind::Space => "space",
        ItemKind::Folder => "folder",
        ItemKind::List => "list",
        ItemKind::Status => "status",
        ItemKind::Task => "task",
        ItemKind::ChecklistItem => "checklist_item",
        ItemKind::Tag => "tag",
        ItemKind::Field => "custom_field",
        ItemKind::FieldOption => "field_option",
        ItemKind::Resource => "resource",
        ItemKind::View => "saved_view",
        ItemKind::Doc => "doc",
        ItemKind::TimeEntry => "time_entry",
        ItemKind::Message => "message",
        ItemKind::Comment => "comment",
        ItemKind::Suggestion => "suggestion",
        ItemKind::Conversation => "ai_conversation",
    }
}

/// The name of a plain enum value as JSON, SQL and the UI spell it.
pub(super) fn word(value: impl serde::Serialize) -> Result<String> {
    match serde_json::to_value(value)? {
        Value::String(word) => Ok(word),
        other => Err(AppError::storage(format!("{other} is not a word."))),
    }
}

/// Reads a word back. A word this version does not know is an error.
pub(super) fn from_word<T: serde::de::DeserializeOwned>(word: String) -> rusqlite::Result<T> {
    serde_json::from_value(Value::String(word))
        .map_err(|e| rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e)))
}

pub(super) fn new_id() -> String {
    Uuid::now_v7().to_string()
}

impl Change<'_> {
    /// Adds a row. `created_at` and `updated_at` are filled in.
    pub fn insert(&self, kind: ItemKind, mut values: Row) -> Result<String> {
        let id = new_id();
        for (column, value) in [("id", &id), ("created_at", &self.at), ("updated_at", &self.at)] {
            values.insert(column.into(), value.as_str().into());
        }
        let marks = vec!["?"; values.len()].join(", ");
        self.tx
            .prepare_cached(&format!("INSERT INTO {} ({}) VALUES ({marks})", table(kind), names(&values)))?
            .execute(params_from_iter(values.values().map(to_sql).collect::<Result<Vec<_>>>()?))?;
        self.log(kind, &id, LogAction::Create, None, Some(values))?;
        Ok(id)
    }

    /// Fills in the new item with `work`, then logs it once, as created the way it
    /// ended up.
    pub fn insert_with(
        &self,
        kind: ItemKind,
        values: Row,
        work: impl FnOnce(&str) -> Result<()>,
    ) -> Result<String> {
        self.quiet.set(Some(kind));
        let made = self.insert(kind, values).and_then(|id| work(&id).map(|()| id));
        self.quiet.set(None);
        let id = made?;
        self.log(kind, &id, LogAction::Create, None, Some(self.row(kind, &id, "*")?.unwrap_or_default()))?;
        Ok(id)
    }

    /// Changes columns of a row that is not in Trash. Only real differences are saved.
    pub fn update(&self, kind: ItemKind, id: &str, values: Row) -> Result<()> {
        self.text(kind, id, "id")?;
        self.update_even_in_trash(kind, id, values)
    }

    pub fn update_even_in_trash(&self, kind: ItemKind, id: &str, values: Row) -> Result<()> {
        let mut wanted = Row::new();
        for (column, value) in values {
            wanted.insert(column, from_sql((&to_sql(&value)?).into())?);
        }
        let mut current = self.row(kind, id, &names(&wanted))?.ok_or_else(gone)?;
        wanted.retain(|column, value| current.get(column) != Some(value));
        current.retain(|column, _| wanted.contains_key(column));
        if wanted.is_empty() {
            return Ok(());
        }
        let sets =
            wanted.keys().map(|column| format!("{} = ?", quoted(column))).collect::<Vec<_>>().join(", ");
        let mut parameters = wanted.values().map(to_sql).collect::<Result<Vec<_>>>()?;
        parameters.extend([Sql::Text(self.at.clone()), Sql::Text(id.into())]);
        self.tx
            .prepare_cached(&format!("UPDATE {} SET {sets}, updated_at = ? WHERE id = ?", table(kind)))?
            .execute(params_from_iter(parameters))?;
        let action = match wanted.get("deleted_at") {
            Some(Value::Null) => LogAction::Restore,
            Some(_) => LogAction::Delete,
            None => LogAction::Update,
        };
        self.log(kind, id, action, Some(current), Some(wanted))
    }

    /// Saves a long text while it is being written. It goes on with the last change
    /// when that was the same text, so Undo takes back a stretch of writing and
    /// not every pause in it.
    pub fn write_text(&self, kind: ItemKind, id: &str, column: &str, text: &str) -> Result<()> {
        let after = |text: &str| Row::from_iter([(column.to_string(), Value::from(text))]);
        let going_on: Option<(i64, String)> = self
            .tx
            .prepare_cached(
                "SELECT seq, before ->> ?5 FROM activity AS a
                 WHERE seq = (SELECT max(seq) FROM activity) AND mode = 'do' AND action = 'update'
                   AND entity = ?1 AND entity_id = ?2 AND actor = ?3
                   AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', ?4, '-10 minutes')
                   AND (SELECT group_concat(key) FROM json_each(a.after)) = ?5
                   AND (SELECT count(*) FROM activity WHERE change_id = a.change_id) = 1",
            )?
            .query_row(params![word(kind)?, id, self.actor.word(), self.at, column], |row| {
                Ok((row.get(0)?, row.get(1)?))
            })
            .optional()?;
        let Some((entry, before)) = going_on else { return self.update(kind, id, after(text)) };
        if self.text(kind, id, column)?.as_deref() == Some(text) {
            return Ok(());
        }
        self.tx
            .prepare_cached(&format!(
                "UPDATE {} SET {} = ?, updated_at = ? WHERE id = ?",
                table(kind),
                quoted(column)
            ))?
            .execute(params![text, self.at, id])?;
        if before == text {
            // Written and taken back again, so there is nothing left to undo.
            self.tx.execute("DELETE FROM activity WHERE seq = ?", [entry])?;
        } else {
            self.tx
                .prepare_cached("UPDATE activity SET after = ? WHERE seq = ?")?
                .execute(params![Value::Object(after(text)).to_string(), entry])?;
        }
        self.show(kind, id, LogAction::Update, Some(&after(text)))
    }

    /// The columns of one row, in Trash or not. None when there is no such row.
    pub fn row(&self, kind: ItemKind, id: &str, columns: &str) -> Result<Option<Row>> {
        let mut query =
            self.tx.prepare_cached(&format!("SELECT {columns} FROM {} WHERE id = ?", table(kind)))?;
        let names: Vec<String> = query.column_names().map(String::from).collect();
        let row = query
            .query_row([id], |row| {
                let cells = names.iter().enumerate().map(|(i, name)| Ok((name.clone(), row.get(i)?)));
                cells.collect::<rusqlite::Result<Vec<(String, Sql)>>>()
            })
            .optional()?;
        let Some(cells) = row else { return Ok(None) };
        cells
            .into_iter()
            .map(|(name, cell)| Ok((name, from_sql((&cell).into())?)))
            .collect::<Result<_>>()
            .map(Some)
    }

    /// One text column of an item that must exist and not be in Trash, directly or
    /// through the place it is in.
    pub fn text(&self, kind: ItemKind, id: &str, column: &str) -> Result<Option<String>> {
        let live = match kind {
            ItemKind::Folder => "live_folder",
            ItemKind::List => "live_list",
            ItemKind::Task => "live_task",
            ItemKind::Doc => "live_doc",
            ItemKind::Comment => "live_comment",
            _ => table(kind),
        };
        self.tx
            .prepare_cached(&format!("SELECT {column} FROM {live} WHERE id = ? AND deleted_at IS NULL"))?
            .query_row([id], |row| row.get(0))
            .optional()?
            .ok_or_else(gone)
    }

    /// Brings search up to date, and notes what the UI has to show again.
    fn show(&self, kind: ItemKind, id: &str, action: LogAction, after: Option<&Row>) -> Result<()> {
        let changed = |column: &str| after.is_some_and(|row| row.contains_key(column));
        if search::has_text(kind) && (changed("title") || changed("description") || changed("body")) {
            search::refresh(
                self.tx,
                &ItemRef { kind, id: id.into() },
                action == LogAction::Update && changed("title"),
            )?;
        }
        let moved_in_or_out = matches!(action, LogAction::Delete | LogAction::Restore);
        match kind {
            ItemKind::Task => {
                let mut tasks = self.tasks.borrow_mut();
                tasks.insert(id.into());
                if moved_in_or_out {
                    let mut children = self.tx.prepare_cached("SELECT id FROM task WHERE parent_id = ?")?;
                    for child in children.query_map([id], |row| row.get(0))? {
                        tasks.insert(child?);
                    }
                }
            }
            ItemKind::ChecklistItem | ItemKind::Comment => {
                let sql = format!("SELECT task_id FROM {} WHERE id = ?", table(kind));
                let task = self.tx.prepare_cached(&sql)?.query_row([id], |row| row.get(0))?;
                self.tasks.borrow_mut().insert(task);
            }
            // Its task shows the total, and the timer is part of the structure.
            ItemKind::TimeEntry => {
                self.tasks.borrow_mut().insert(time::task_of(self, id)?);
                self.structure.set(true);
            }
            ItemKind::Message => self.messages.set(true),
            ItemKind::Suggestion | ItemKind::Conversation => self.agent.set(true),
            // The text of a doc is loaded apart from the tree.
            ItemKind::Doc if action == LogAction::Update && changed("body") => {
                self.docs.borrow_mut().insert(id.into());
            }
            _ => {
                self.structure.set(true);
                let shows_on_tasks = match action {
                    LogAction::Delete | LogAction::Restore => !matches!(
                        kind,
                        ItemKind::Status | ItemKind::Resource | ItemKind::View | ItemKind::Doc
                    ),
                    // A task lists its tags by name and its choices in the order of the options.
                    LogAction::Update => matches!(kind, ItemKind::Tag | ItemKind::FieldOption),
                    // Tasks may have waited for one that is gone for good.
                    LogAction::Purge => true,
                    _ => false,
                };
                if shows_on_tasks {
                    self.reload.set(true);
                }
            }
        }
        Ok(())
    }

    /// Notes what happened to an item.
    pub fn log(
        &self,
        kind: ItemKind,
        id: &str,
        action: LogAction,
        before: Option<Row>,
        after: Option<Row>,
    ) -> Result<()> {
        self.show(kind, id, action, after.as_ref())?;
        if self.quiet.get() == Some(kind) {
            return Ok(());
        }
        let mode = match self.mode {
            Mode::Do => "do",
            Mode::Undo => "undo",
            Mode::Redo => "redo",
        };
        let text = |row: Option<Row>| row.map(|row| Value::Object(row).to_string());
        self.tx
            .prepare_cached(
                "INSERT INTO activity (id, change_id, mode, reverts, actor, entity, entity_id, action, before, after, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            )?
            .execute(params![
                new_id(),
                self.id,
                mode,
                self.reverts,
                self.actor.word(),
                word(kind)?,
                id,
                word(action)?,
                text(before),
                text(after),
                self.at
            ])?;
        Ok(())
    }

    /// Logs a change to values that are kept outside the item's own row.
    pub fn log_values(&self, kind: ItemKind, id: &str, before: Row, after: Row) -> Result<()> {
        self.tx
            .prepare_cached(&format!("UPDATE {} SET updated_at = ? WHERE id = ?", table(kind)))?
            .execute(params![self.at, id])?;
        self.log(kind, id, LogAction::Update, Some(before), Some(after))
    }

    /// Does `work`, and takes it back when it fails or when it is only a rehearsal.
    /// What was done before it stays.
    pub fn attempt<T>(&self, keep: bool, work: impl FnOnce() -> Result<T>) -> Result<T> {
        self.tx.execute_batch("SAVEPOINT attempt")?;
        let result = work();
        if !keep || result.is_err() {
            self.tx.execute_batch("ROLLBACK TO attempt")?;
        }
        self.tx.execute_batch("RELEASE attempt")?;
        result
    }

    /// For a change that has no log entry but does change what the UI holds.
    pub fn touch_structure(&self) {
        self.structure.set(true);
    }

    fn delta(&self, id: Option<String>) -> Result<Delta> {
        let touched = self.tasks.borrow();
        let tasks = read::tasks(self.tx, Some(&touched))?;
        let shown: BTreeSet<&str> = tasks.iter().map(|task| task.id.as_str()).collect();
        let removed = touched.iter().filter(|id| !shown.contains(id.as_str())).cloned().collect();
        let structure = self.structure.get().then(|| read::structure(self.tx)).transpose()?;
        let docs = self.docs.borrow().iter().cloned().collect();
        Ok(Delta {
            id,
            structure,
            tasks,
            removed,
            docs,
            messages: self.messages.get(),
            reload: self.reload.get(),
            agent: self.agent.get(),
            skipped: self.skipped.get(),
        })
    }
}

/// `row! { "name": name }` builds the values of a row.
macro_rules! row {
    ($($column:literal: $value:expr),* $(,)?) => {{
        let mut row = $crate::service::change::Row::new();
        $(row.insert($column.into(), serde_json::json!($value));)*
        row
    }};
}
pub(super) use row;

pub(super) fn gone() -> AppError {
    AppError::invalid("That item is no longer here. It may be in Trash.")
}

fn quoted(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

fn names(row: &Row) -> String {
    row.keys().map(|column| quoted(column)).collect::<Vec<_>>().join(", ")
}

fn to_sql(value: &Value) -> Result<Sql> {
    Ok(match value {
        Value::Null => Sql::Null,
        Value::Bool(yes) => Sql::Integer((*yes).into()),
        Value::Number(number) => match number.as_i64() {
            Some(whole) => Sql::Integer(whole),
            None => Sql::Real(number.as_f64().unwrap_or_default()),
        },
        Value::String(text) => Sql::Text(text.clone()),
        other => return Err(AppError::storage(format!("{other} does not fit in one column."))),
    })
}

fn from_sql(value: ValueRef) -> Result<Value> {
    Ok(match value {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(whole) => json!(whole),
        ValueRef::Real(number) => json!(number),
        ValueRef::Text(_) => json!(value.as_str().map_err(|e| AppError::storage(e.to_string()))?),
        ValueRef::Blob(_) => return Err(AppError::storage("A saved value has an unknown shape.")),
    })
}
