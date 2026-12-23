//! The agent: where it runs, what it may read, what it did and what it suggests.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{Action, ItemRef};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum AiPlace {
    /// A model on this computer. Nothing leaves it.
    #[default]
    Local,
    Cloud,
}

/// The language a server speaks.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum AiApi {
    /// `/chat/completions`, as OpenAI, Ollama and many others have it.
    #[default]
    OpenAi,
    Anthropic,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(default)]
pub struct AiModel {
    pub api: AiApi,
    pub url: String,
    /// The name the server knows it by. Empty until I choose one.
    pub model: String,
}

/// The key of a server is not here. It is in the keychain of the system.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", default)]
pub struct AiSettings {
    /// Only I change this. The app never moves from one to the other.
    pub place: AiPlace,
    pub local: AiModel,
    pub cloud: AiModel,
    pub max_steps: u32,
    pub max_minutes: u32,
}

impl Default for AiSettings {
    fn default() -> Self {
        Self {
            place: AiPlace::Local,
            local: AiModel {
                api: AiApi::OpenAi,
                url: "http://localhost:11434/v1".into(),
                model: String::new(),
            },
            cloud: AiModel {
                api: AiApi::Anthropic,
                url: "https://api.anthropic.com/v1".into(),
                model: String::new(),
            },
            max_steps: 25,
            max_minutes: 10,
        }
    }
}

/// What is known about a server without asking it.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AiServer {
    /// Such as `localhost:11434`.
    pub host: String,
    /// What is wrong with the address, if anything.
    pub problem: Option<String>,
    pub has_key: bool,
}

/// What the agent may read, and so also what it may suggest changes to.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
pub struct AiScope {
    /// Tasks, docs, lists, folders and spaces, each with what is in it.
    pub items: Vec<ItemRef>,
    /// Every task there is.
    pub projects: bool,
    pub docs: bool,
    pub notes: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AiConversation {
    pub id: String,
    pub title: String,
    pub scope: AiScope,
    /// It talks without tools, so it sees nothing of my work.
    pub plain: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AiRequest {
    /// None starts a new conversation.
    pub conversation: Option<String>,
    pub text: String,
    pub scope: AiScope,
    /// The item that is open.
    pub here: Option<ItemRef>,
    /// Ids of the tasks that are selected.
    pub selection: Vec<String>,
    pub plain: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum RunState {
    /// It waits for the ones before it.
    Queued,
    Running,
    Paused,
    Stopped,
    Failed,
    Done,
}

/// What I can tell a run to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum RunOrder {
    Pause,
    Stop,
    /// From where it was: paused, stopped or failed.
    Continue,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum AiTool {
    Search,
    ListTasks,
    GetTask,
    GetDoc,
    CreateTask,
    UpdateTask,
    CreateDoc,
    AppendToDoc,
}

/// One thing the agent did.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
pub struct AgentStep {
    pub id: String,
    /// None for a tool that does not exist.
    pub tool: Option<AiTool>,
    /// The words it searched for, or the name of what it suggested.
    pub about: String,
    /// What it read.
    pub items: Vec<ItemRef>,
    /// What went wrong, in the words the model got.
    pub problem: Option<String>,
    pub at: String,
}

/// One request and everything that came of it.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AgentRun {
    pub id: String,
    pub conversation: String,
    pub state: RunState,
    pub request: String,
    /// Markdown. Empty until it is done.
    pub answer: String,
    pub problem: Option<String>,
    /// The model cannot use tools, so only plain chat is possible.
    pub no_tools: bool,
    pub place: AiPlace,
    pub model: String,
    pub here: Option<ItemRef>,
    pub steps: Vec<AgentStep>,
    /// Without the stretch that goes on now.
    pub worked_ms: u32,
    pub running_since: Option<String>,
    pub max_steps: u32,
    pub created_at: String,
    pub updated_at: String,
}

/// Which runs to load. The newest ones, in the order I asked for them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
pub struct RunQuery {
    /// None for those of every conversation.
    pub conversation: Option<String>,
    pub limit: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum SuggestionState {
    Waiting,
    Approved,
    Rejected,
}

/// A change the agent wants to make. Approving does `action`.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    pub id: String,
    pub run: String,
    pub conversation: String,
    /// The name of the item it makes or changes.
    pub title: String,
    pub reason: String,
    pub action: Action,
    /// What it changes, or what it made once it was approved.
    pub item: Option<ItemRef>,
    pub state: SuggestionState,
    /// Why it cannot be approved any more: I changed the item since, or it is gone.
    pub out_of_date: Option<String>,
    /// What the agent read before it suggested this.
    pub sources: Vec<ItemRef>,
    pub created_at: String,
}

/// Which suggestions to load: those that wait, or all of some runs.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", content = "of", rename_all = "camelCase")]
pub enum SuggestionQuery {
    Waiting,
    Runs(Vec<String>),
}

/// News for the window while the agent works.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AiEvent {
    /// A run did a step or has another state.
    Run { id: String },
    /// The answer as far as it is written.
    Text { id: String, text: String },
    /// There is a new suggestion.
    Suggested { id: String },
}
