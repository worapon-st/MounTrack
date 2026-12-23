use serde::Serialize;
use ts_rs::TS;

use super::{FieldValue, LogAction, Priority, RepeatRule, StatusCategory};

/// One line in the activity of a task: a comment, or something that was changed.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct TimelineEntry {
    /// Of the comment, or one of its own for every other line.
    pub id: String,
    pub at: String,
    pub by_ai: bool,
    pub what: Happened,
}

/// Names are the ones of now. None is a name that is gone for good, or no value.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Happened {
    Comment {
        body: String,
        edited: bool,
    },
    /// The task itself was made, deleted or brought back.
    Task {
        action: LogAction,
    },
    Title {
        from: String,
        to: String,
    },
    Description,
    Status {
        from: Option<String>,
        to: Option<String>,
        category: Option<StatusCategory>,
    },
    Priority {
        from: Priority,
        to: Priority,
    },
    Start {
        from: Option<String>,
        to: Option<String>,
    },
    Due {
        from: Option<String>,
        to: Option<String>,
    },
    DueTime {
        from: Option<String>,
        to: Option<String>,
    },
    Estimate {
        from: Option<u32>,
        to: Option<u32>,
    },
    Repeat {
        to: Option<RepeatRule>,
    },
    List {
        from: Option<String>,
        to: Option<String>,
    },
    Tag {
        name: Option<String>,
        added: bool,
    },
    /// A task this one waits for.
    Blocker {
        title: Option<String>,
        added: bool,
    },
    /// Choices are by name.
    Field {
        name: Option<String>,
        from: Option<FieldValue>,
        to: Option<FieldValue>,
    },
    /// `done` is set when it was finished.
    Subtask {
        title: String,
        action: LogAction,
        done: bool,
    },
    ChecklistItem {
        text: String,
        action: LogAction,
        done: bool,
    },
    TimerStarted,
    TimerStopped {
        seconds: u32,
    },
    /// Time that was added, changed or deleted by hand.
    Time {
        action: LogAction,
        seconds: u32,
    },
}
