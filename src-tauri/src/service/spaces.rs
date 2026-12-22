use rusqlite::{Connection, OptionalExtension, Row, params};

use super::{Actor, new_id, write};
use crate::error::{AppError, Result};
use crate::model::Space;
use crate::sort_key;

const NAME_LIMIT: usize = 200;

pub fn list(conn: &Connection) -> Result<Vec<Space>> {
    let mut query = conn.prepare_cached(
        "SELECT id, name, sort_key, created_at, updated_at FROM space
         WHERE deleted_at IS NULL ORDER BY sort_key, id",
    )?;
    let spaces = query.query_map([], from_row)?.collect::<rusqlite::Result<_>>()?;
    Ok(spaces)
}

/// Adds a Space at the end of the list.
pub fn create(conn: &mut Connection, actor: Actor, name: &str) -> Result<Space> {
    let name = valid_name(name)?;
    write(conn, actor, |change| {
        let last: Option<String> = change
            .tx
            .query_row("SELECT sort_key FROM space ORDER BY sort_key DESC LIMIT 1", [], |row| row.get(0))
            .optional()?;
        let space = Space {
            id: new_id(),
            name,
            sort_key: sort_key::between(last.as_deref(), None)?,
            created_at: change.at.clone(),
            updated_at: change.at.clone(),
        };
        change.tx.execute(
            "INSERT INTO space (id, name, sort_key, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![space.id, space.name, space.sort_key, space.created_at, space.updated_at],
        )?;
        change.record_create("space", &space.id, &space)?;
        Ok(space)
    })
}

fn valid_name(name: &str) -> Result<String> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() {
        return Err(AppError::invalid("Give the space a name."));
    }
    if name.chars().count() > NAME_LIMIT {
        return Err(AppError::invalid(format!("Use {NAME_LIMIT} characters or fewer.")));
    }
    Ok(name)
}

fn from_row(row: &Row) -> rusqlite::Result<Space> {
    Ok(Space {
        id: row.get(0)?,
        name: row.get(1)?,
        sort_key: row.get(2)?,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
    })
}
