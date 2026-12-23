use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// When a task comes back. `interval` is the N of “every N”.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "every", rename_all = "camelCase")]
pub enum RepeatRule {
    Day {
        interval: u32,
    },
    /// 0 for Monday to 6 for Sunday, at least one. A week starts on Monday.
    Week {
        interval: u32,
        days: Vec<u8>,
    },
    /// A shorter month uses its last day.
    Month {
        interval: u32,
        day: u8,
    },
    Year {
        interval: u32,
        month: u8,
        day: u8,
    },
}

/// The rule of one task.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Repeat {
    pub rule: RepeatRule,
    /// The day of the rule that this task stands for. The due date can be moved away
    /// from it for once, and the next task still follows the rule.
    pub date: String,
}
