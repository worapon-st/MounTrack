use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::ItemRef;

/// A doc in the tree. Its text is loaded when it opens.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Doc {
    pub id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub sort_key: String,
    /// Tag ids.
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DocDetail {
    /// Markdown. A link is `[[task:ID|label]]` or `[[doc:ID|label]]`.
    pub body: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "set", content = "to", rename_all = "camelCase")]
pub enum DocEdit {
    Title(String),
    Body(String),
    /// Puts it inside another doc, or at the top.
    Parent(Option<String>),
    AddTag(String),
    RemoveTag(String),
}

/// The text as it was before a stretch of writing.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DocVersion {
    pub id: String,
    /// When it was replaced.
    pub until: String,
    pub body: String,
}

/// A task or doc whose text links here, or a message that became this. A message has no title.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct Backlink {
    pub from: ItemRef,
    pub title: String,
    /// The line with the link in it.
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct Link {
    pub from: ItemRef,
    pub to: ItemRef,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct SearchHit {
    pub item: ItemRef,
    pub title: String,
    /// The text around what was found, or nothing when only the title has it.
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct Exported {
    pub folder: String,
    pub docs: u32,
    pub tasks: u32,
}
