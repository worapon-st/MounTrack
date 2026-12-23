use serde::Serialize;
use ts_rs::TS;

/// A stretch of work on a task. The moments are in UTC.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct TimeEntry {
    pub id: String,
    pub task_id: String,
    pub started_at: String,
    /// None while the timer runs.
    pub ended_at: Option<String>,
}
