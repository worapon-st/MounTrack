//! Open tabs, favourites and settings. This is how the window looks, not my data, so it has
//! no activity entry and `Ctrl+Z` never undoes it.

use rusqlite::{Connection, params};
use serde_json::{Map, Value};

use crate::error::{AppError, Result};
use crate::model::{OpenTabs, Settings, TabTarget};

pub fn load_tabs(conn: &Connection) -> Result<OpenTabs> {
    let mut query = conn.prepare_cached("SELECT kind, target_id, active FROM open_tab ORDER BY position")?;
    let mut rows = query.query([])?;
    let mut open = OpenTabs::default();
    while let Some(row) = rows.next()? {
        // A kind this version does not know is dropped, so one bad tab cannot lock the app.
        let Some(target) = target_from(&row.get::<_, String>(0)?, row.get(1)?) else { continue };
        if row.get(2)? {
            open.active = open.tabs.len() as u32;
        }
        open.tabs.push(target);
    }
    Ok(open)
}

pub fn save_tabs(conn: &mut Connection, open: &OpenTabs) -> Result<()> {
    if open.active as usize >= open.tabs.len().max(1) {
        return Err(AppError::invalid("The active tab is not open."));
    }
    let tx = conn.transaction()?;
    tx.execute("DELETE FROM open_tab", [])?;
    for (position, target) in (0_u32..).zip(&open.tabs) {
        let (kind, target_id) = target_to(target);
        tx.execute(
            "INSERT INTO open_tab (position, kind, target_id, active) VALUES (?1, ?2, ?3, ?4)",
            params![position, kind, target_id, position == open.active],
        )?;
    }
    tx.commit()?;
    Ok(())
}

pub fn load_favourites(conn: &Connection) -> Result<Vec<TabTarget>> {
    let mut query = conn.prepare_cached("SELECT kind, target_id FROM favourite ORDER BY position")?;
    let saved = query.query_map([], |row| Ok(target_from(&row.get::<_, String>(0)?, row.get(1)?)))?;
    Ok(saved.collect::<rusqlite::Result<Vec<_>>>()?.into_iter().flatten().collect())
}

pub fn save_favourites(conn: &mut Connection, favourites: &[TabTarget]) -> Result<()> {
    let tx = conn.transaction()?;
    tx.execute("DELETE FROM favourite", [])?;
    for (position, target) in (0_u32..).zip(favourites) {
        let (kind, Some(id)) = target_to(target) else {
            return Err(AppError::invalid("Only an item can be a favourite."));
        };
        tx.execute(
            "INSERT INTO favourite (position, kind, target_id) VALUES (?1, ?2, ?3)",
            params![position, kind, id],
        )?;
    }
    tx.commit()?;
    Ok(())
}

pub fn load_settings(conn: &Connection) -> Result<Settings> {
    let mut query = conn.prepare_cached("SELECT key, value FROM setting")?;
    let mut rows = query.query([])?;
    let mut saved = Map::new();
    while let Some(row) = rows.next()? {
        saved.insert(row.get(0)?, serde_json::from_str(&row.get::<_, String>(1)?)?);
    }
    Ok(serde_json::from_value(Value::Object(saved))?)
}

pub fn save_settings(conn: &mut Connection, settings: &Settings) -> Result<()> {
    let Value::Object(values) = serde_json::to_value(settings)? else { return Ok(()) };
    let tx = conn.transaction()?;
    for (key, value) in values {
        tx.execute(
            "INSERT INTO setting (key, value) VALUES (?1, ?2)
             ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            params![key, value.to_string()],
        )?;
    }
    tx.commit()?;
    Ok(())
}

fn target_to(target: &TabTarget) -> (&'static str, Option<&str>) {
    match target {
        TabTarget::Today => ("today", None),
        TabTarget::Projects => ("projects", None),
        TabTarget::Docs => ("docs", None),
        TabTarget::Graph => ("graph", None),
        TabTarget::Chat => ("chat", None),
        TabTarget::Time => ("time", None),
        TabTarget::Trash => ("trash", None),
        TabTarget::Settings => ("settings", None),
        TabTarget::Components => ("components", None),
        TabTarget::Space { id } => ("space", Some(id)),
        TabTarget::Folder { id } => ("folder", Some(id)),
        TabTarget::List { id } => ("list", Some(id)),
        TabTarget::Task { id } => ("task", Some(id)),
        TabTarget::Doc { id } => ("doc", Some(id)),
        TabTarget::Tag { id } => ("tag", Some(id)),
    }
}

fn target_from(kind: &str, id: Option<String>) -> Option<TabTarget> {
    Some(match (kind, id) {
        ("today", _) => TabTarget::Today,
        ("projects", _) => TabTarget::Projects,
        ("docs", _) => TabTarget::Docs,
        ("graph", _) => TabTarget::Graph,
        ("chat", _) => TabTarget::Chat,
        ("time", _) => TabTarget::Time,
        ("trash", _) => TabTarget::Trash,
        ("settings", _) => TabTarget::Settings,
        ("components", _) => TabTarget::Components,
        ("space", Some(id)) => TabTarget::Space { id },
        ("folder", Some(id)) => TabTarget::Folder { id },
        ("list", Some(id)) => TabTarget::List { id },
        ("task", Some(id)) => TabTarget::Task { id },
        ("doc", Some(id)) => TabTarget::Doc { id },
        ("tag", Some(id)) => TabTarget::Tag { id },
        _ => return None,
    })
}
