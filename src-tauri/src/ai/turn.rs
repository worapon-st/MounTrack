//! One question to a model and its answer, whichever language the server speaks.

use serde_json::Value;

/// How the conversation began. It is sent the same way every time, because a server may
/// refuse an answer that is put after another beginning.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Opening {
    pub system: String,
    /// In the words of the server.
    pub tools: Vec<Value>,
    pub messages: Vec<Value>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Call {
    pub id: String,
    pub name: String,
    pub input: Value,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum End {
    Complete,
    /// It ran into the longest answer it may give.
    CutOff,
    Refused,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Reply {
    /// The message exactly as it has to be sent back.
    pub message: Value,
    pub text: String,
    pub calls: Vec<Call>,
    pub end: End,
}

/// Why there is no answer.
#[derive(Debug, Clone, PartialEq)]
pub enum Failure {
    /// The model cannot use tools.
    NoTools,
    /// Worth another try in a moment. After so many seconds, if the server said so.
    Busy(String, Option<u64>),
    Other(String),
}

/// The tools that an answer asks for, in either language. Arguments that were not JSON are
/// empty, and then the tool says what is missing.
pub fn calls_in(message: &Value) -> Vec<Call> {
    let text = |value: &Value| value.as_str().unwrap_or_default().to_string();
    if let Some(calls) = message["tool_calls"].as_array() {
        let input = |call: &Value| serde_json::from_str(call["function"]["arguments"].as_str()?).ok();
        return calls
            .iter()
            .map(|call| Call {
                id: text(&call["id"]),
                name: text(&call["function"]["name"]),
                input: input(call).unwrap_or_default(),
            })
            .collect();
    }
    let blocks = message["content"].as_array().map(Vec::as_slice).unwrap_or_default();
    blocks
        .iter()
        .filter(|block| block["type"] == "tool_use")
        .map(|block| Call {
            id: text(&block["id"]),
            name: text(&block["name"]),
            input: block["input"].clone(),
        })
        .collect()
}

/// Some models write down what they think before they answer.
pub fn without_thoughts(text: &str) -> &str {
    match text.trim_start().strip_prefix("<think>") {
        Some(rest) => rest.split_once("</think>").map_or("", |(_, answer)| answer.trim_start()),
        None => text,
    }
}
