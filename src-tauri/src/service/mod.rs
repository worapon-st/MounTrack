//! The only code that writes to the database. The UI and the AI assistant both
//! come through here, so validation, the transaction and the activity entry
//! cannot be skipped.

pub mod spaces;
pub mod workspace;

use rusqlite::{Connection, Transaction, TransactionBehavior, params};
use serde::Serialize;
use uuid::Uuid;

use crate::error::Result;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Actor {
    Me,
    Ai,
}

impl Actor {
    fn as_str(self) -> &'static str {
        match self {
            Self::Me => "me",
            Self::Ai => "ai",
        }
    }
}

/// One user action. Everything written through it is saved together or not at all.
pub struct Change<'a> {
    tx: &'a Transaction<'a>,
    id: String,
    actor: Actor,
    at: String,
}

/// Runs `work` in one transaction. An error rolls everything back.
fn write<T>(conn: &mut Connection, actor: Actor, work: impl FnOnce(&Change) -> Result<T>) -> Result<T> {
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let at = tx.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", [], |row| row.get(0))?;
    let result = work(&Change { tx: &tx, id: new_id(), actor, at })?;
    tx.commit()?;
    Ok(result)
}

impl Change<'_> {
    fn record_create<T: Serialize>(&self, entity: &str, id: &str, after: &T) -> Result<()> {
        self.tx.execute(
            "INSERT INTO activity (id, change_id, actor, entity, entity_id, action, after, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 'create', ?6, ?7)",
            params![
                new_id(),
                self.id,
                self.actor.as_str(),
                entity,
                id,
                serde_json::to_string(after)?,
                self.at
            ],
        )?;
        Ok(())
    }
}

fn new_id() -> String {
    Uuid::now_v7().to_string()
}
