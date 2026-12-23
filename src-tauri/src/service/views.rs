//! Saved filters, sorting, grouping and visible fields.

use rusqlite::{OptionalExtension, params};

use super::change::{Change, new_id, row, word};
use super::{check, order};
use crate::error::Result;
use crate::model::{ItemKind, ItemRef, Layout, ViewConfig};

pub(super) fn create(
    change: &Change,
    scope: &ItemRef,
    layout: Layout,
    name: &str,
    config: &ViewConfig,
) -> Result<String> {
    change.text(scope.kind, &scope.id, "id")?;
    let values = row! {
        "scope_kind": word(scope.kind)?,
        "scope_id": scope.id,
        "layout": word(layout)?,
        "name": check::name(name, "view")?,
        "config": serde_json::to_string(config)?,
        "sort_key": order::last(change, ItemKind::View)?,
    };
    change.insert(ItemKind::View, values)
}

/// Changing a filter is how the window looks, not my data, so it is not logged.
pub(super) fn save(
    change: &Change,
    id: Option<&str>,
    scope: &ItemRef,
    layout: Layout,
    config: &ViewConfig,
) -> Result<()> {
    change.text(scope.kind, &scope.id, "id")?;
    let (kind, layout, config) = (word(scope.kind)?, word(layout)?, serde_json::to_string(config)?);
    let saved: Option<String> = match id {
        Some(id) => change.text(ItemKind::View, id, "id")?,
        None => change
            .tx
            .query_row(
                "SELECT id FROM saved_view WHERE scope_kind = ? AND scope_id = ? AND layout = ? AND name IS NULL",
                params![kind, scope.id, layout],
                |row| row.get(0),
            )
            .optional()?,
    };
    change.touch_structure();
    match saved {
        Some(id) => change.tx.execute(
            "UPDATE saved_view SET config = ?, updated_at = ? WHERE id = ?",
            params![config, change.at, id],
        )?,
        None => change.tx.execute(
            "INSERT INTO saved_view (id, scope_kind, scope_id, layout, config, sort_key, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
            params![new_id(), kind, scope.id, layout, config, order::last(change, ItemKind::View)?, change.at],
        )?,
    };
    Ok(())
}
