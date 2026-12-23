use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{
    DocEdit, FieldType, FieldValue, ItemKind, ItemRef, Layout, Priority, RepeatRule, StatusCategory,
    Structure, Task, ViewConfig,
};

/// Everything that can change my data. One action is one step for Undo.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Action {
    CreateSpace {
        name: String,
    },
    CreateFolder {
        space_id: String,
        name: String,
    },
    CreateList {
        space_id: String,
        folder_id: Option<String>,
        name: String,
    },
    /// Anything with a name: not a task, which has a title.
    Rename {
        item: ItemRef,
        name: String,
    },
    /// Puts an item right after another of its kind, or first.
    Place {
        item: ItemRef,
        after: Option<String>,
    },
    MoveList {
        id: String,
        space_id: String,
        folder_id: Option<String>,
    },
    /// `item` is a folder or a list.
    EditProject {
        item: ItemRef,
        edits: Vec<ProjectEdit>,
    },
    AddResource {
        item: ItemRef,
        name: String,
        url: String,
    },
    CreateTask {
        list_id: String,
        parent_id: Option<String>,
        title: String,
        edits: Vec<TaskEdit>,
    },
    EditTasks {
        ids: Vec<String>,
        edits: Vec<TaskEdit>,
    },
    AddChecklistItem {
        task_id: String,
        text: String,
    },
    EditChecklistItem {
        id: String,
        text: String,
        done: bool,
    },
    /// Stops the timer that runs, because there is only one.
    StartTimer {
        task_id: String,
    },
    StopTimer,
    /// Time that was not tracked with the timer. The moments are in UTC.
    AddTime {
        task_id: String,
        started_at: String,
        ended_at: String,
    },
    /// The timer that runs has no end.
    EditTime {
        id: String,
        started_at: String,
        ended_at: Option<String>,
    },
    /// `owner` is a space, or a list with its own statuses.
    CreateStatus {
        owner: ItemRef,
        name: String,
        category: StatusCategory,
    },
    SetStatusCategory {
        id: String,
        category: StatusCategory,
    },
    /// Its tasks move to `replacement`.
    DeleteStatus {
        id: String,
        replacement: String,
    },
    SetOwnStatuses {
        list_id: String,
        own: bool,
    },
    /// `owner` is a space or a list.
    CreateField {
        owner: ItemRef,
        name: String,
        field_type: FieldType,
        options: Vec<String>,
    },
    CreateFieldOption {
        field_id: String,
        name: String,
    },
    CreateView {
        scope: ItemRef,
        layout: Layout,
        name: String,
        config: ViewConfig,
    },
    /// Without an id it changes the view the place starts with. It is not a step for Undo.
    SaveView {
        id: Option<String>,
        scope: ItemRef,
        layout: Layout,
        config: ViewConfig,
    },
    CreateDoc {
        parent_id: Option<String>,
        title: String,
        body: String,
    },
    EditDoc {
        id: String,
        edits: Vec<DocEdit>,
    },
    AppendToDoc {
        id: String,
        text: String,
    },
    CreateMessage {
        body: String,
    },
    EditMessage {
        id: String,
        body: String,
    },
    /// The message then links to the task, and the task to the message.
    MessageToTask {
        id: String,
        list_id: String,
        title: String,
        edits: Vec<TaskEdit>,
    },
    /// Adds the text at the end of a doc. The message then links to it.
    MessageToDoc {
        id: String,
        doc_id: String,
    },
    AddComment {
        task_id: String,
        body: String,
    },
    EditComment {
        id: String,
        body: String,
    },
    Delete {
        items: Vec<ItemRef>,
    },
    Restore {
        items: Vec<ItemRef>,
    },
    EmptyTrash,
    /// Makes the changes that the agent suggested. One that no longer fits is left as it is.
    Approve {
        ids: Vec<String>,
    },
    Reject {
        ids: Vec<String>,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "set", content = "to", rename_all = "camelCase")]
pub enum TaskEdit {
    Title(String),
    Description(String),
    /// A status id. A task whose list does not have it gets the nearest one.
    Status(String),
    /// The first status of this category that the task's list has.
    Category(StatusCategory),
    Priority(Priority),
    Start(Option<String>),
    Due(Option<String>),
    DueTime(Option<String>),
    /// Moves the dates that are set by so many days, so the task takes as long as before.
    Shift(i32),
    Estimate(Option<u32>),
    /// Without a due date the task gets the first day of the rule.
    Repeat(Option<RepeatRule>),
    /// By name. A new name makes a new tag.
    AddTag(String),
    /// By id.
    RemoveTag(String),
    /// This task waits for another one, by id. A circle is refused.
    AddBlocker(String),
    RemoveBlocker(String),
    List(String),
    #[serde(rename_all = "camelCase")]
    Field {
        id: String,
        value: Option<FieldValue>,
    },
    /// Right after this task, or first.
    After(Option<String>),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "set", content = "to", rename_all = "camelCase")]
pub enum ProjectEdit {
    Summary(String),
    Description(String),
    Status(Option<StatusCategory>),
    Priority(Priority),
    Start(Option<String>),
    Due(Option<String>),
    AddTag(String),
    RemoveTag(String),
}

/// What an action changed, so the UI never has to load everything again.
#[derive(Debug, Clone, Default, PartialEq, Serialize, TS)]
pub struct Delta {
    /// The item that was made, if any.
    pub id: Option<String>,
    /// Present when anything other than a task changed.
    pub structure: Option<Structure>,
    /// New and changed tasks.
    pub tasks: Vec<Task>,
    /// Tasks that are no longer shown.
    pub removed: Vec<String>,
    /// Docs whose text changed.
    pub docs: Vec<String>,
    /// A message is new, changed or gone.
    pub messages: bool,
    /// A whole space, folder or list left or came back, so load the tasks again.
    pub reload: bool,
    /// A suggestion or a conversation with the agent changed.
    pub agent: bool,
    /// Suggestions that were not approved, because they no longer fit.
    pub skipped: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum LogAction {
    Create,
    Update,
    Delete,
    Restore,
    Purge,
}

/// What Undo or Redo took back.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct Reverted {
    /// What the original change did.
    pub action: LogAction,
    pub kind: ItemKind,
    pub name: String,
    pub count: u32,
    pub delta: Delta,
}

/// One line in Latest changes, about one task.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ChangeLine {
    /// One of its own for every line, also when one change made several.
    pub id: String,
    pub at: String,
    pub by_ai: bool,
    pub task_id: String,
    pub title: String,
    pub action: LogAction,
    /// The status it moved to, when that is what changed.
    pub status: Option<NewStatus>,
}

/// How many tasks a project had by the end of a day. A started one can be finished too.
#[derive(Debug, Clone, Default, PartialEq, Serialize, TS)]
pub struct ProgressDay {
    pub day: String,
    pub scope: i32,
    pub started: i32,
    pub completed: i32,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct NewStatus {
    pub name: String,
    pub category: StatusCategory,
}
