use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum ItemKind {
    Space,
    Folder,
    List,
    Status,
    Task,
    ChecklistItem,
    Tag,
    Field,
    FieldOption,
    Resource,
    View,
    Doc,
    TimeEntry,
    Message,
    Comment,
    /// A change the agent wants to make.
    Suggestion,
    /// With the agent.
    Conversation,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct ItemRef {
    pub kind: ItemKind,
    pub id: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum StatusCategory {
    NotStarted,
    Active,
    Done,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum Priority {
    Urgent,
    High,
    Normal,
    Low,
    None,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum FieldType {
    Text,
    Number,
    Select,
    MultiSelect,
    Date,
    Checkbox,
    Url,
}

/// A select holds one option id in `Choices`, a multi-select any number.
/// Text, dates and addresses are all `Text`. The field's type says which.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(untagged)]
pub enum FieldValue {
    Checkbox(bool),
    Number(f64),
    Text(String),
    Choices(Vec<String>),
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Space {
    pub id: String,
    pub name: String,
    pub sort_key: String,
    pub created_at: String,
}

/// What a folder or a list says about itself on its Overview.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub summary: String,
    pub description: String,
    pub status: Option<StatusCategory>,
    pub priority: Priority,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    /// Tag ids.
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub space_id: String,
    pub name: String,
    pub sort_key: String,
    pub project: Project,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct List {
    pub id: String,
    pub space_id: String,
    pub folder_id: Option<String>,
    pub name: String,
    pub sort_key: String,
    pub project: Project,
}

/// With a `list_id` it belongs to that list alone. A list that has any of its own
/// does not use the ones of its space.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub id: String,
    pub space_id: String,
    pub list_id: Option<String>,
    pub name: String,
    pub category: StatusCategory,
    pub sort_key: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct Tag {
    pub id: String,
    pub name: String,
}

/// A custom field. Without a `list_id` every list in the space has it.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Field {
    pub id: String,
    pub space_id: String,
    pub list_id: Option<String>,
    pub name: String,
    #[serde(rename = "type")]
    pub field_type: FieldType,
    pub options: Vec<FieldOption>,
    pub sort_key: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct FieldOption {
    pub id: String,
    pub name: String,
    pub sort_key: String,
}

/// An address kept with a folder or a list.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Resource {
    pub id: String,
    pub item: ItemRef,
    pub name: String,
    pub url: String,
    pub sort_key: String,
}

/// Everything except the tasks. It is small, so a change to it returns all of it.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Structure {
    pub spaces: Vec<Space>,
    pub folders: Vec<Folder>,
    pub lists: Vec<List>,
    pub statuses: Vec<Status>,
    pub tags: Vec<Tag>,
    pub fields: Vec<Field>,
    pub resources: Vec<Resource>,
    pub views: Vec<super::SavedView>,
    pub docs: Vec<super::Doc>,
    /// The timer that runs, if any.
    pub timer: Option<super::TimeEntry>,
}

/// One task as every list, board and search shows it.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub list_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub status_id: String,
    pub priority: Priority,
    /// `YYYY-MM-DD`, never converted between time zones.
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    /// `HH:MM` on my own clock.
    pub due_time: Option<String>,
    pub estimate_minutes: Option<u32>,
    /// Without the timer that runs.
    pub tracked_seconds: u32,
    pub repeat: Option<super::Repeat>,
    pub sort_key: String,
    pub created_at: String,
    pub updated_at: String,
    /// Tag ids.
    pub tags: Vec<String>,
    /// The ids of the tasks it waits for. One of them can be in Trash.
    pub blocked_by: Vec<String>,
    /// Custom field values by field id.
    pub fields: BTreeMap<String, FieldValue>,
    pub checklist_done: u32,
    pub checklist_total: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ChecklistItem {
    pub id: String,
    pub text: String,
    pub done: bool,
    pub sort_key: String,
}

/// The parts of a task that only its own page needs.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct TaskDetail {
    pub description: String,
    pub checklist: Vec<ChecklistItem>,
    /// The newest first, with the timer that runs.
    pub time: Vec<super::TimeEntry>,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct TrashItem {
    pub item: ItemRef,
    pub name: String,
    /// Where it was, for example `Personal / Side projects`.
    pub place: String,
    pub deleted_at: String,
}
