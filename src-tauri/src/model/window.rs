//! How the window looks. It is remembered, but it is not my data: no history, no undo.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// What a tab shows.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum TabTarget {
    Today,
    Projects,
    Docs,
    Graph,
    Chat,
    Time,
    Trash,
    Settings,
    Components,
    Space { id: String },
    Folder { id: String },
    List { id: String },
    Task { id: String },
    Doc { id: String },
    Tag { id: String },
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

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub theme: Theme,
    pub sidebar_collapsed: bool,
    pub progress_hidden: bool,
    /// Spaces and folders that are closed in the sidebar.
    pub closed: Vec<String>,
    /// The view each space, folder and list was last shown in, by its id.
    pub last_view: BTreeMap<String, String>,
    /// Opens the capture window from any program, such as `Ctrl+Alt+KeyN`. Empty means no key.
    pub capture_key: String,
    pub ai: super::AiSettings,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: Theme::default(),
            sidebar_collapsed: false,
            progress_hidden: false,
            closed: Vec::new(),
            last_view: BTreeMap::new(),
            capture_key: "Ctrl+Alt+KeyN".into(),
            ai: super::AiSettings::default(),
        }
    }
}
