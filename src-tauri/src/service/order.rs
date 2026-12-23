//! The order I drag things into. Every kind of item has one long order, so items
//! from different lists can be compared, and a move changes only what moved.

use rusqlite::OptionalExtension;

use super::change::{Change, row, table};
use crate::error::{AppError, Result};
use crate::model::ItemKind;
use crate::sort_key;

/// The key for a new item at the end.
pub(super) fn last(change: &Change, kind: ItemKind) -> Result<String> {
    let last: Option<String> =
        change.tx.query_row(&format!("SELECT max(sort_key) FROM {}", table(kind)), [], |row| row.get(0))?;
    sort_key::between(last.as_deref(), None)
}

/// Moves an item right after another, or to the front. Hidden and deleted items
/// keep their place, so two items never share a key.
pub(super) fn place(change: &Change, kind: ItemKind, id: &str, after: Option<&str>) -> Result<()> {
    match kind {
        ItemKind::Tag => return Err(AppError::invalid("Tags are always sorted by name.")),
        ItemKind::TimeEntry => return Err(AppError::invalid("Time is always sorted by when it was.")),
        _ => {}
    }
    if after == Some(id) {
        return Ok(());
    }
    let key = |id: &str| change.text(kind, id, "sort_key");
    let before = after.map(key).transpose()?.flatten();
    let next: Option<(String, String)> = change
        .tx
        .prepare_cached(&format!(
            "SELECT id, sort_key FROM {} WHERE sort_key > ? ORDER BY sort_key LIMIT 1",
            table(kind)
        ))?
        .query_row([before.as_deref().unwrap_or("")], |row| Ok((row.get(0)?, row.get(1)?)))
        .optional()?;
    if next.as_ref().is_some_and(|(next, _)| next == id) {
        return Ok(());
    }
    let new = sort_key::between(before.as_deref(), next.as_ref().map(|(_, key)| key.as_str()))?;
    change.update(kind, id, row! { "sort_key": new })
}
