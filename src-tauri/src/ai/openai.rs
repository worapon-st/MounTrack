//! `/chat/completions`, the way OpenAI, Ollama, LM Studio and many others have it.

use serde_json::{Map, Value, json};

use super::turn::{End, Failure, Opening, Reply, calls_in, without_thoughts};
use crate::service::agent::Entry;

pub fn tool(name: &str, description: &str, schema: Value) -> Value {
    json!({ "type": "function", "function": { "name": name, "description": description, "parameters": schema } })
}

pub fn body(model: &str, opening: &Opening, since: &[Entry]) -> Value {
    let mut messages = vec![json!({ "role": "system", "content": opening.system })];
    messages.extend(opening.messages.iter().cloned());
    messages.extend(since.iter().map(|entry| match entry {
        Entry::Reply(message) => message.clone(),
        Entry::Use { call_id, output, .. } => {
            json!({ "role": "tool", "tool_call_id": call_id, "content": output })
        }
    }));
    let mut body = json!({ "model": model, "messages": messages, "stream": true });
    if !opening.tools.is_empty() {
        body["tools"] = json!(opening.tools);
    }
    body
}

/// Puts the pieces of a streamed answer together.
#[derive(Default)]
pub struct Reading {
    text: String,
    reasoning: String,
    calls: Vec<(Option<i64>, Map<String, Value>, String)>,
    end: Option<String>,
}

impl Reading {
    pub fn text(&self) -> &str {
        without_thoughts(&self.text)
    }

    pub fn take(&mut self, data: &str) -> Result<(), Failure> {
        if data.trim() == "[DONE]" {
            return Ok(());
        }
        let Ok(event) = serde_json::from_str::<Value>(data) else { return Ok(()) };
        if let Some(error) = event.get("error").filter(|error| !error.is_null()) {
            let message = error["message"].as_str().or(error.as_str()).unwrap_or("It gave no reason.");
            return Err(Failure::Other(message.into()));
        }
        let choice = &event["choices"][0];
        let delta = &choice["delta"];
        self.text.push_str(delta["content"].as_str().unwrap_or_default());
        self.reasoning.push_str(delta["reasoning_content"].as_str().unwrap_or_default());
        for piece in delta["tool_calls"].as_array().into_iter().flatten() {
            self.piece(piece);
        }
        if let Some(reason) = choice["finish_reason"].as_str() {
            self.end = Some(reason.into());
        }
        Ok(())
    }

    /// A call comes in pieces with the same number. Some servers leave the number out and
    /// send every call whole.
    fn piece(&mut self, piece: &Value) {
        let index = piece["index"].as_i64();
        let id = piece["id"].as_str().filter(|id| !id.is_empty());
        let known = self.calls.iter_mut().rev().find(|(known, call, _)| match index {
            // Some send every call with number 0, each with an id of its own.
            Some(_) => *known == index && id.is_none_or(|id| call["id"].as_str() == Some(id)),
            None => id.is_none(),
        });
        let words = piece["function"]["arguments"].clone();
        let words = words
            .as_str()
            .map_or_else(|| if words.is_object() { words.to_string() } else { String::new() }, String::from);
        match known {
            Some((_, _, input)) => input.push_str(&words),
            None => {
                let mut call = piece.as_object().cloned().unwrap_or_default();
                call.remove("index");
                call.insert("type".into(), "function".into());
                if id.is_none() {
                    call.insert("id".into(), format!("call_{}", self.calls.len() + 1).into());
                }
                self.calls.push((index, call, words));
            }
        }
    }

    pub fn finish(self) -> Result<Reply, Failure> {
        let Self { text, reasoning, calls: found, end } = self;
        if end.is_none() && found.is_empty() && text.is_empty() {
            return Err(Failure::Busy("It stopped before it said anything.".into(), None));
        }
        let mut sent = Vec::new();
        for (_, mut call, words) in found {
            let words = if words.trim().is_empty() { "{}".into() } else { words };
            // What is not JSON is not sent back: some servers then refuse everything.
            let is_json = serde_json::from_str::<Value>(&words).is_ok_and(|words| words.is_object());
            let mut function = call.get("function").cloned().unwrap_or_default();
            function["arguments"] = if is_json { words } else { "{}".into() }.into();
            call.insert("function".into(), function);
            sent.push(Value::Object(call));
        }
        let end = match end.as_deref() {
            Some("length") => End::CutOff,
            Some("content_filter") => End::Refused,
            // The connection ended in the middle of the answer.
            None => End::CutOff,
            _ => End::Complete,
        };
        let shown = without_thoughts(&text).to_string();
        let mut message = json!({ "role": "assistant", "content": text });
        if !sent.is_empty() {
            message["tool_calls"] = sent.into();
        }
        if !reasoning.is_empty() {
            message["reasoning_content"] = reasoning.into();
        }
        let calls = calls_in(&message);
        Ok(Reply { message, text: shown, calls, end })
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::super::turn::Call;
    use super::*;

    fn read(events: &[Value]) -> Reply {
        let mut reading = Reading::default();
        for event in events {
            reading.take(&event.to_string()).unwrap();
        }
        reading.take("[DONE]").unwrap();
        reading.finish().unwrap()
    }

    fn piece(calls: Value) -> Value {
        json!({ "choices": [{ "delta": { "tool_calls": calls } }] })
    }

    #[test]
    fn a_call_in_pieces_is_one_call() {
        let reply = read(&[
            json!({ "choices": [{ "delta": { "role": "assistant", "content": "Let me " } }] }),
            json!({ "choices": [{ "delta": { "content": "look." } }] }),
            piece(
                json!([{ "index": 0, "id": "a", "type": "function", "extra": 1, "function": { "name": "search", "arguments": "" } }]),
            ),
            piece(json!([{ "index": 0, "function": { "arguments": "{\"query\":" } }])),
            piece(
                json!([{ "index": 1, "id": "b", "function": { "name": "get_doc", "arguments": "{\"id\"" } }]),
            ),
            piece(json!([{ "index": 0, "function": { "arguments": "\"x\"}" } }])),
            piece(json!([{ "index": 1, "function": { "arguments": ": oops" } }])),
            json!({ "choices": [{ "delta": {}, "finish_reason": "tool_calls" }] }),
            json!({ "choices": [], "usage": {} }),
        ]);
        assert_eq!(reply.text, "Let me look.");
        assert_eq!(
            reply.calls[0],
            Call { id: "a".into(), name: "search".into(), input: json!({ "query": "x" }) }
        );
        assert_eq!(reply.calls[1], Call { id: "b".into(), name: "get_doc".into(), input: json!({}) });
        assert_eq!(reply.message["tool_calls"][0]["extra"], 1);
        assert_eq!(reply.message["tool_calls"][1]["function"]["arguments"], "{}");
        assert!(reply.message["tool_calls"][0].get("index").is_none());
    }

    #[test]
    fn whole_calls_without_numbers_or_with_the_same_one_stay_apart() {
        for numbered in [false, true] {
            let call = |id: &str, name: &str| {
                let mut call = json!({ "id": id, "function": { "name": name, "arguments": { "a": 1 } } });
                if numbered {
                    call["index"] = 0.into();
                }
                piece(json!([call]))
            };
            let reply = read(&[
                call("1", "search"),
                call("2", "list_tasks"),
                json!({ "choices": [{ "delta": {}, "finish_reason": "stop" }] }),
            ]);
            let names: Vec<_> = reply.calls.iter().map(|call| call.name.as_str()).collect();
            assert_eq!(names, ["search", "list_tasks"]);
            assert_eq!(reply.calls[0].input, json!({ "a": 1 }));
        }
    }

    #[test]
    fn thoughts_are_not_the_answer() {
        let reply = read(&[
            json!({ "choices": [{ "delta": { "content": "<think>Hm.</think>\n\nYes." } }] }),
            json!({ "choices": [{ "delta": {}, "finish_reason": "stop" }] }),
        ]);
        assert_eq!((reply.text.as_str(), reply.end), ("Yes.", End::Complete));
        assert_eq!(without_thoughts("<think>Still"), "");
    }

    #[test]
    fn an_answer_that_breaks_off_is_not_complete() {
        assert_eq!(read(&[json!({ "choices": [{ "delta": { "content": "Half" } }] })]).end, End::CutOff);
        assert!(matches!(Reading::default().finish(), Err(Failure::Busy(..))));
        let failed = Reading::default().take(&json!({ "error": { "message": "out of memory" } }).to_string());
        assert_eq!(failed, Err(Failure::Other("out of memory".into())));
    }
}
