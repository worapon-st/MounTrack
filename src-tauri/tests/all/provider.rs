//! A model that says what the test wants, behind a real address on this computer.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use rusqlite::Connection;
use serde_json::{Value, json};
use workbench_lib::ai::{Engine, Host};
use workbench_lib::error::Result;
use workbench_lib::model::*;
use workbench_lib::service::{self, Actor, agent, suggestions};

use super::common::App;

/// What the model does next.
#[derive(Clone)]
pub enum Say {
    Text(&'static str),
    /// Uses tools: their names and what goes in.
    Use(Vec<(&'static str, Value)>),
    /// Begins to write and never goes on.
    Hang(&'static str),
    Fail(u16, Value),
    /// Sends the request on to another address.
    Elsewhere(String),
}

pub fn uses(tool: &'static str, input: Value) -> Say {
    Say::Use(vec![(tool, input)])
}

#[derive(Clone)]
pub struct Asked {
    pub path: String,
    pub headers: String,
    pub body: Value,
}

impl Asked {
    /// Everything that was sent, as one text.
    pub fn text(&self) -> String {
        self.body.to_string()
    }
}

type Script = Arc<Mutex<Vec<Say>>>;

pub struct Provider {
    pub origin: String,
    pub asked: Arc<Mutex<Vec<Asked>>>,
    script: Script,
}

impl Provider {
    pub fn new() -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        let (asked, script): (Arc<Mutex<Vec<Asked>>>, Script) = Default::default();
        let (known, says) = (asked.clone(), script.clone());
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let (known, says) = (known.clone(), says.clone());
                std::thread::spawn(move || answer(stream.unwrap(), &known, &says));
            }
        });
        Self { origin, asked, script }
    }

    pub fn will(&self, says: impl IntoIterator<Item = Say>) {
        self.script.lock().unwrap().extend(says);
    }

    pub fn count(&self) -> usize {
        self.asked.lock().unwrap().len()
    }

    pub fn last(&self) -> Asked {
        self.asked.lock().unwrap().last().unwrap().clone()
    }
}

fn answer(stream: TcpStream, asked: &Mutex<Vec<Asked>>, script: &Mutex<Vec<Say>>) {
    let mut reader = BufReader::new(stream);
    loop {
        let mut head = String::new();
        while !head.ends_with("\r\n\r\n") {
            if reader.read_line(&mut head).unwrap_or(0) == 0 {
                return;
            }
        }
        let length = head
            .lines()
            .find_map(|line| {
                line.to_lowercase().strip_prefix("content-length:").map(|n| n.trim().parse().unwrap())
            })
            .unwrap_or(0);
        let mut body = vec![0; length];
        reader.read_exact(&mut body).unwrap();
        let path = head.split(' ').nth(1).unwrap().to_string();
        let anthropic = path.ends_with("/messages");
        asked.lock().unwrap().push(Asked {
            path: path.clone(),
            headers: head,
            body: serde_json::from_slice(&body).unwrap_or_default(),
        });
        let out = reader.get_mut();
        if path.contains("/models") {
            send(
                out,
                200,
                "application/json",
                &json!({ "data": [{ "id": "small" }, { "id": "Big" }] }).to_string(),
            );
            continue;
        }
        let say = {
            let mut script = script.lock().unwrap();
            if script.is_empty() { Say::Text("Nothing more.") } else { script.remove(0) }
        };
        match say {
            Say::Fail(status, body) => send(out, status, "application/json", &body.to_string()),
            Say::Elsewhere(to) => {
                let _ = write!(out, "HTTP/1.1 302 Found\r\nLocation: {to}\r\nContent-Length: 0\r\n\r\n");
            }
            Say::Text(text) => send(out, 200, "text/event-stream", &stream_of(anthropic, text, &[], true)),
            Say::Use(calls) => send(out, 200, "text/event-stream", &stream_of(anthropic, "", &calls, true)),
            Say::Hang(text) => {
                let events = stream_of(anthropic, text, &[], false);
                let _ = write!(out, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\n\r\n{events}");
                let _ = out.flush();
                // Ends when the app hangs up.
                let _ = reader.read(&mut [0; 1]);
                asked.lock().unwrap().push(Asked {
                    path: "hung up".into(),
                    headers: String::new(),
                    body: Value::Null,
                });
                return;
            }
        }
    }
}

fn send(out: &mut TcpStream, status: u16, kind: &str, body: &str) {
    let _ = write!(
        out,
        "HTTP/1.1 {status} X\r\nContent-Type: {kind}\r\nRetry-After: 0\r\nContent-Length: {}\r\n\r\n{body}",
        body.len()
    );
}

fn stream_of(anthropic: bool, text: &str, calls: &[(&str, Value)], whole: bool) -> String {
    let mut events = Vec::new();
    if anthropic {
        events.push(json!({ "type": "content_block_start", "index": 0, "content_block": { "type": "thinking", "thinking": "", "signature": "" } }));
        events.push(json!({ "type": "content_block_delta", "index": 0, "delta": { "type": "signature_delta", "signature": "signed" } }));
        if !text.is_empty() {
            events.push(json!({ "type": "content_block_start", "index": 1, "content_block": { "type": "text", "text": "" } }));
            events.push(json!({ "type": "content_block_delta", "index": 1, "delta": { "type": "text_delta", "text": text } }));
        }
        for (n, (name, input)) in calls.iter().enumerate() {
            let index = n + 1;
            events.push(json!({ "type": "content_block_start", "index": index, "content_block": { "type": "tool_use", "id": format!("t{n}"), "name": name, "input": {} } }));
            events.push(json!({ "type": "content_block_delta", "index": index, "delta": { "type": "input_json_delta", "partial_json": input.to_string() } }));
        }
        if whole {
            let reason = if calls.is_empty() { "end_turn" } else { "tool_use" };
            events.push(json!({ "type": "message_delta", "delta": { "stop_reason": reason } }));
            events.push(json!({ "type": "message_stop" }));
        }
    } else {
        if !text.is_empty() {
            events.push(json!({ "choices": [{ "delta": { "role": "assistant", "content": text } }] }));
        }
        for (n, (name, input)) in calls.iter().enumerate() {
            let call = json!({ "index": n, "id": format!("c{n}"), "type": "function", "function": { "name": name, "arguments": input.to_string() } });
            events.push(json!({ "choices": [{ "delta": { "tool_calls": [call] } }] }));
        }
        if whole {
            let reason = if calls.is_empty() { "stop" } else { "tool_calls" };
            events.push(json!({ "choices": [{ "delta": {}, "finish_reason": reason }] }));
        }
    }
    events.iter().map(|event| format!("data: {event}\n\n")).collect()
}

/// The app around the engine, without a window.
pub struct Desk {
    app: Mutex<App>,
    pub told: Mutex<Vec<AiEvent>>,
    pub keys: Mutex<Vec<(String, String)>>,
}

impl Host for Desk {
    fn with<T>(&self, work: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T> {
        work(&mut self.app.lock().unwrap().conn)
    }

    fn tell(&self, event: AiEvent) {
        self.told.lock().unwrap().push(event);
    }

    fn key(&self, origin: &str) -> Result<Option<String>> {
        let keys = self.keys.lock().unwrap();
        Ok(keys.iter().find(|(known, _)| known == origin).map(|(_, key)| key.clone()))
    }
}

/// An app with an agent in it that asks a scripted model.
pub struct Office {
    pub desk: Arc<Desk>,
    pub provider: Provider,
    pub engine: Arc<Engine>,
    pub settings: AiSettings,
    pub scope: AiScope,
}

impl Office {
    /// Starts to work right away. The agent may see everything.
    pub fn new(app: App) -> Self {
        let provider = Provider::new();
        let desk = Arc::new(Desk { app: Mutex::new(app), told: Mutex::default(), keys: Mutex::default() });
        let engine = Arc::new(Engine::default());
        let mut settings = AiSettings::default();
        settings.local.model = "test".into();
        settings.local.url = format!("{}/v1", provider.origin);
        let scope = AiScope { items: vec![], projects: true, docs: true, notes: true };
        let office = Self { desk, provider, engine, settings, scope };
        office.start();
        office
    }

    pub fn start(&self) {
        let (engine, desk) = (self.engine.clone(), self.desk.clone());
        tokio::spawn(async move { engine.work(&*desk).await });
    }

    pub fn app<T>(&self, work: impl FnOnce(&mut App) -> T) -> T {
        work(&mut self.desk.app.lock().unwrap())
    }

    pub fn request(&self, text: &str) -> AiRequest {
        AiRequest {
            conversation: None,
            text: text.into(),
            scope: self.scope.clone(),
            here: None,
            selection: vec![],
            plain: false,
        }
    }

    pub fn send(&self, request: &AiRequest) -> String {
        let id = self.app(|app| agent::ask(&mut app.conn, request, &self.settings)).unwrap();
        self.engine.look();
        id
    }

    pub fn steer(&self, run: &str, order: RunOrder) {
        self.app(|app| agent::steer(&mut app.conn, run, order)).unwrap();
        self.engine.look();
    }

    pub fn run(&self, id: &str) -> AgentRun {
        self.app(|app| agent::run(&app.conn, id)).unwrap()
    }

    /// Lets the engine work until something is so.
    pub async fn until(&self, what: &str, is: impl Fn(&Self) -> bool) {
        for _ in 0..1000 {
            if is(self) {
                return;
            }
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        panic!("It never happened: {what}");
    }

    pub async fn end_of(&self, run: &str) -> AgentRun {
        self.until("the run ends", |office| {
            !matches!(office.run(run).state, RunState::Queued | RunState::Running)
        })
        .await;
        self.run(run)
    }

    /// Asks, and waits for the end.
    pub async fn ask(&self, text: &str) -> AgentRun {
        let id = self.send(&self.request(text));
        self.end_of(&id).await
    }

    pub fn suggestions(&self) -> Vec<Suggestion> {
        self.app(|app| suggestions::list(&app.conn, &SuggestionQuery::Waiting)).unwrap()
    }

    pub fn act(&self, action: Action) -> Result<Delta> {
        self.app(|app| service::apply(&mut app.conn, Actor::Me, &action))
    }

    /// The tasks, docs and notes, to compare before and after.
    pub fn everything(&self) -> (Vec<Task>, Structure, String) {
        self.app(|app| {
            let texts: String = app
                .conn
                .query_row(
                    "SELECT (SELECT group_concat(description, '|') FROM task) || (SELECT coalesce(group_concat(body, '|'), '') FROM doc)
                         || (SELECT coalesce(group_concat(body, '|'), '') FROM message) || (SELECT count(*) FROM activity)",
                    [],
                    |row| row.get(0),
                )
                .unwrap();
            (app.tasks(), app.structure(), texts)
        })
    }
}
