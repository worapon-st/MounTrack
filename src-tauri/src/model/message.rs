use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// A note to myself in the chat.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    /// Markdown, with the `#tags` where I wrote them.
    pub body: String,
    /// Tag ids.
    pub tags: Vec<String>,
    /// The task it became. It can be in Trash.
    pub task_id: Option<String>,
    /// The doc it was added to. It can be in Trash.
    pub doc_id: Option<String>,
    pub created_at: String,
}

/// Which messages to load: the newest ones.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
pub struct MessageQuery {
    pub limit: u32,
    /// Only those with this tag, by id.
    pub tag: Option<String>,
    /// As many more as it takes to include this one.
    pub including: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct Messages {
    /// The oldest first, as they are read.
    pub messages: Vec<Message>,
    /// There are older ones.
    pub earlier: bool,
}
