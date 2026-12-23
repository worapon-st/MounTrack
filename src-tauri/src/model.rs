//! Types shared with the UI. `npm run types` writes them to `src/api/types.gen.ts`.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Space {
    pub id: String,
    pub name: String,
    pub sort_key: String,
    pub created_at: String,
    pub updated_at: String,
}

/// What a tab shows.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum TabTarget {
    Today,
    Projects,
    Docs,
    Graph,
    Chat,
    Trash,
    Settings,
    Components,
    Space { id: String },
}

/// `active` is a position in `tabs`. Both are empty and zero before the first save.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
pub struct OpenTabs {
    pub tabs: Vec<TabTarget>,
    pub active: u32,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum Theme {
    #[default]
    Dark,
    Light,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub theme: Theme,
    pub sidebar_collapsed: bool,
}
