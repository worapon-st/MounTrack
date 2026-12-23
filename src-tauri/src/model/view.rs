use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::ItemRef;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum Layout {
    List,
    Board,
    Calendar,
    Timeline,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum FilterTest {
    Is,
    IsNot,
    Contains,
    Before,
    After,
    Less,
    Greater,
    Empty,
    NotEmpty,
}

/// `by` names a property of a task: `status`, `priority`, `due` and so on, or
/// `field:` and the id of a custom field.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
pub struct Filter {
    pub by: String,
    pub test: FilterTest,
    pub values: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
pub struct Sort {
    pub by: String,
    pub descending: bool,
}

/// No sort means the order I dragged tasks into. No group means one long list.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
pub struct ViewConfig {
    pub filters: Vec<Filter>,
    pub sort: Option<Sort>,
    pub group: Option<String>,
    /// The properties shown on every row or card.
    pub show: Vec<String>,
}

/// Without a name it is the view a place starts with.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct SavedView {
    pub id: String,
    pub scope: ItemRef,
    pub layout: Layout,
    pub name: Option<String>,
    pub config: ViewConfig,
    pub sort_key: String,
}
