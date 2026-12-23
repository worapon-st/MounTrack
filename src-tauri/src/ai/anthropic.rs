//! The Messages API of Anthropic.

use serde_json::{Value, json};

use super::turn::{End, Failure, Opening, Reply, calls_in};
use crate::service::agent::Entry;

/// The answers this file was written for.
pub const VERSION: &str = "2026-10-21";

/// Room for an answer with a long doc in it.
const LONGEST: u32 = 16_000;

pub fn tool(name: &str, description: &str, schema: Value) -> Value {
    json!({ "name": name, "description": description, "input_schema": schema })
}

pub fn body(model: &str, opening: &Opening, since: &[Entry]) -> Value {
    let mut messages = opening.messages.clone();
    // The results of one answer go back together.
    let mut results: Vec<Value> = Vec::new();
    for entry in since {
        match entry {
            Entry::Reply(message) => {
                if !results.is_empty() {
                    messages.push(json!({ "role": "user", "content": std::mem::take(&mut results) }));
                }
                messages.push(message.clone());
            }
            Entry::Use { call_id, output, failed } => results.push(json!({
                "type": "tool_result", "tool_use_id": call_id, "content": output, "is_error": failed,
            })),
        }
    }
    if !results.is_empty() {
        messages.push(json!({ "role": "user", "content": results }));
    }
    let mut body = json!({
        "model": model, "max_tokens": LONGEST, "system": opening.system, "messages": messages, "stream": true,
        // Every step sends what came before again. The server then knows it already.
        "cache_control": { "type": "ephemeral" },
    });
    if !opening.tools.is_empty() {
        body["tools"] = json!(opening.tools);
    }
    body
}

/// Puts the pieces of a streamed answer together. Every block is kept as it is, because the
/// server checks them when they come back.
#[derive(Default)]
pub struct Reading {
    blocks: Vec<Value>,
    /// The input of the tool in each block, as far as it was written.
    inputs: Vec<String>,
    text: String,
    end: Option<String>,
}

impl Reading {
    pub fn text(&self) -> &str {
        &self.text
    }

    pub fn take(&mut self, data: &str) -> Result<(), Failure> {
        let Ok(event) = serde_json::from_str::<Value>(data) else { return Ok(()) };
        let index = event["index"].as_u64().unwrap_or_default() as usize;
        match event["type"].as_str().unwrap_or_default() {
            "content_block_start" => {
                let block = event["content_block"].clone();
                if block["type"] == "text" {
                    if !self.text.is_empty() {
                        self.text.push_str("\n\n");
                    }
                    self.text.push_str(block["text"].as_str().unwrap_or_default());
                }
                self.blocks.push(block);
                self.inputs.push(String::new());
            }
            "content_block_delta" if index < self.blocks.len() => {
                let delta = &event["delta"];
                let block = &mut self.blocks[index];
                let mut add = |key: &str| {
                    let more = delta[key].as_str().unwrap_or_default();
                    block[key] = format!("{}{more}", block[key].as_str().unwrap_or_default()).into();
                };
                match delta["type"].as_str().unwrap_or_default() {
                    "text_delta" => {
                        add("text");
                        self.text.push_str(delta["text"].as_str().unwrap_or_default());
                    }
                    "thinking_delta" => add("thinking"),
                    "signature_delta" => add("signature"),
                    "input_json_delta" => {
                        self.inputs[index].push_str(delta["partial_json"].as_str().unwrap_or_default());
                    }
                    _ => {}
                }
            }
            "message_delta" => {
                self.end = event["delta"]["stop_reason"].as_str().map(String::from).or(self.end.take())
            }
            "error" => {
                let message = event["error"]["message"].as_str().unwrap_or("It gave no reason.").to_string();
                return Err(if event["error"]["type"] == "overloaded_error" {
                    Failure::Busy(message, None)
                } else {
                    Failure::Other(message)
                });
            }
            _ => {}
        }
        Ok(())
    }

    pub fn finish(self) -> Result<Reply, Failure> {
        let Self { mut blocks, inputs, text, end } = self;
        for (block, words) in blocks.iter_mut().zip(inputs) {
            if block["type"] != "tool_use" {
                continue;
            }
            let input = if words.trim().is_empty() {
                Some(block["input"].clone()).filter(Value::is_object)
            } else {
                serde_json::from_str::<Value>(&words).ok().filter(Value::is_object)
            };
            block["input"] = input.unwrap_or_else(|| json!({}));
        }
        // The server refuses an empty text when it comes back.
        blocks.retain(|block| {
            block["type"] != "text" || block["text"].as_str().is_some_and(|text| !text.is_empty())
        });
        let asks = end.as_deref() == Some("tool_use");
        let end = match end.as_deref() {
            Some("refusal") => End::Refused,
            Some("max_tokens" | "model_context_window_exceeded") | None => End::CutOff,
            Some(_) => End::Complete,
        };
        let message = json!({ "role": "assistant", "content": blocks });
        let calls = if asks { calls_in(&message) } else { Vec::new() };
        Ok(Reply { message, text, calls, end })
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
        reading.finish().unwrap()
    }

    #[test]
    fn blocks_come_back_as_they_were() {
        let reply = read(&[
            json!({ "type": "message_start", "message": {} }),
            json!({ "type": "content_block_start", "index": 0, "content_block": { "type": "thinking", "thinking": "", "signature": "" } }),
            json!({ "type": "content_block_delta", "index": 0, "delta": { "type": "signature_delta", "signature": "sig" } }),
            json!({ "type": "content_block_stop", "index": 0 }),
            json!({ "type": "ping" }),
            json!({ "type": "content_block_start", "index": 1, "content_block": { "type": "text", "text": "" } }),
            json!({ "type": "content_block_delta", "index": 1, "delta": { "type": "text_delta", "text": "I will " } }),
            json!({ "type": "content_block_delta", "index": 1, "delta": { "type": "text_delta", "text": "look." } }),
            json!({ "type": "content_block_start", "index": 2, "content_block": { "type": "tool_use", "id": "t1", "name": "search", "input": {} } }),
            json!({ "type": "content_block_delta", "index": 2, "delta": { "type": "input_json_delta", "partial_json": "{\"query\": " } }),
            json!({ "type": "content_block_delta", "index": 2, "delta": { "type": "input_json_delta", "partial_json": "\"backup\"}" } }),
            json!({ "type": "something_new" }),
            json!({ "type": "message_delta", "delta": { "stop_reason": "tool_use" } }),
            json!({ "type": "message_stop" }),
        ]);
        assert_eq!(reply.text, "I will look.");
        assert_eq!(
            reply.calls,
            [Call { id: "t1".into(), name: "search".into(), input: json!({ "query": "backup" }) }]
        );
        assert_eq!(
            reply.message["content"],
            json!([
                { "type": "thinking", "thinking": "", "signature": "sig" },
                { "type": "text", "text": "I will look." },
                { "type": "tool_use", "id": "t1", "name": "search", "input": { "query": "backup" } },
            ])
        );
    }

    #[test]
    fn a_refusal_or_a_cut_never_runs_a_tool() {
        let start = json!({ "type": "content_block_start", "index": 0, "content_block": { "type": "tool_use", "id": "t", "name": "search", "input": {} } });
        let end = |reason: &str| json!({ "type": "message_delta", "delta": { "stop_reason": reason } });
        assert_eq!(read(&[start.clone(), end("refusal")]).end, End::Refused);
        assert_eq!(read(&[start.clone(), end("max_tokens")]).end, End::CutOff);
        assert_eq!(read(std::slice::from_ref(&start)).end, End::CutOff);
        assert_eq!(read(&[start, end("end_turn")]).calls, []);
    }

    #[test]
    fn the_results_of_one_answer_go_back_in_one_message() {
        let opening = Opening {
            system: "S".into(),
            tools: vec![],
            messages: vec![json!({ "role": "user", "content": "Hi" })],
        };
        let result = |id: &str, failed| Entry::Use { call_id: id.into(), output: "x".into(), failed };
        let reply = Entry::Reply(json!({ "role": "assistant", "content": [] }));
        let body = body(
            "m",
            &opening,
            &[reply.clone(), result("1", false), result("2", true), reply, result("3", false)],
        );
        let roles: Vec<_> =
            body["messages"].as_array().unwrap().iter().map(|m| m["role"].as_str().unwrap()).collect();
        assert_eq!(roles, ["user", "assistant", "user", "assistant", "user"]);
        assert_eq!(body["messages"][2]["content"][1]["is_error"], true);
        for never in ["temperature", "tool_choice", "thinking", "tools"] {
            assert!(body.get(never).is_none(), "{never}");
        }
    }
}
