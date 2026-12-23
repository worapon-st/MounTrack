//! The agent. It only works on what I asked for, on one request at a time, and only while the
//! app is open. It reads through its tools and writes nothing but suggestions.

mod address;
mod anthropic;
mod client;
pub mod keys;
mod openai;
mod prompt;
mod sight;
mod sse;
mod tools;
mod turn;

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use rusqlite::Connection;
use tokio::sync::Notify;
use tokio::time::{sleep, timeout};

use address::Address;
use client::Server;
use turn::{End, Failure, Opening, Reply};

use crate::error::{AppError, Result};
use crate::model::{AiApi, AiEvent, AiModel, AiPlace, AiServer, RunState};
use crate::service::agent::{self, Entry, Job};

/// What the engine needs from the app around it.
pub trait Host: Send + Sync + 'static {
    fn with<T>(&self, work: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T>;
    fn tell(&self, event: AiEvent);
    /// The key for the scheme, host and port of a server.
    fn key(&self, origin: &str) -> Result<Option<String>>;
}

/// How often the window hears about more text.
const OFTEN: Duration = Duration::from_millis(60);
const TRIES: u32 = 3;

#[derive(Default)]
pub struct Engine {
    changed: Notify,
}

/// How a run ends when nobody stops it.
enum Outcome {
    Answer(String),
    /// It used every step it was allowed.
    Steps,
    NoTools,
    /// What went wrong, and what was already written.
    Problem(String, String),
}

impl Engine {
    /// Call this after anything that starts or stops a run. What counts is what the database says.
    pub fn look(&self) {
        self.changed.notify_one();
    }

    /// Takes one request after the other, for as long as the app is open.
    pub async fn work<H: Host>(&self, host: &H) {
        loop {
            match host.with(agent::take_next) {
                Ok(Some(job)) => self.run(host, &job).await,
                _ => self.changed.notified().await,
            }
        }
    }

    async fn run<H: Host>(&self, host: &H, job: &Job) {
        let news = || host.tell(AiEvent::Run { id: job.id.clone() });
        news();
        let written = Mutex::new(String::new());
        // When I stop it, the work is dropped where it is, and the connection with it.
        let ended = tokio::select! {
            biased;
            () = self.until_left(host, &job.id) => None,
            ended = timeout(Duration::from_millis(job.left_ms), work_on(host, job, &written)) => Some(ended),
        };
        let written = written.into_inner().unwrap_or_else(PoisonError::into_inner);
        let _ = host.with(|conn| {
            let mut finish = |state, answer: &str, problem: Option<&str>, no_tools| {
                agent::finish(conn, &job.id, state, answer, problem, no_tools)
            };
            match &ended {
                None => agent::keep_partial(conn, &job.id, &written),
                Some(Err(_)) => {
                    finish(RunState::Stopped, &written, Some("It reached the time limit."), false)
                }
                Some(Ok(Err(error))) => finish(RunState::Failed, &written, Some(&error.message), false),
                Some(Ok(Ok(outcome))) => match outcome {
                    Outcome::Answer(answer) => finish(RunState::Done, answer, None, false),
                    Outcome::Steps => {
                        let limit = format!("It reached the limit of {} steps.", job.max_steps);
                        finish(RunState::Stopped, "", Some(&limit), false)
                    }
                    Outcome::NoTools => {
                        let why =
                            format!("{} cannot use tools, so it cannot look at your work.", job.model.model);
                        finish(RunState::Failed, "", Some(&why), true)
                    }
                    Outcome::Problem(problem, answer) => {
                        finish(RunState::Failed, answer, Some(problem), false)
                    }
                },
            }
        });
        news();
    }

    /// Ends when the run is no longer running, because I stopped or paused it.
    async fn until_left<H: Host>(&self, host: &H, run: &str) {
        loop {
            self.changed.notified().await;
            if matches!(host.with(|conn| agent::is_running(conn, run)), Ok(false)) {
                return;
            }
        }
    }
}

fn server<H: Host>(host: &H, place: AiPlace, api: AiApi, address: Address) -> Result<Server> {
    let key = match place {
        AiPlace::Local => None,
        AiPlace::Cloud => host.key(&address.origin)?,
    };
    Server::new(place, api, address, key)
}

async fn work_on<H: Host>(host: &H, job: &Job, written: &Mutex<String>) -> Result<Outcome> {
    let server = server(host, job.place, job.model.api, address::of(job.place, &job.model)?)?;
    let opening: Opening = match &job.opening {
        Some(saved) => serde_json::from_value(saved.clone())?,
        None => host.with(|conn| {
            let opening = prompt::opening(conn, job)?;
            agent::save_opening(conn, &job.id, &serde_json::to_value(&opening)?)?;
            Ok(opening)
        })?,
    };
    loop {
        let since = host.with(|conn| agent::entries(conn, &job.id))?;
        // Tools that the last answer asked for and that were not used yet.
        let last = since.iter().rposition(|entry| matches!(entry, Entry::Reply(_)));
        let open = match last.map(|at| (at, &since[at])) {
            Some((at, Entry::Reply(message))) => turn::calls_in(message).split_off(since.len() - at - 1),
            _ => Vec::new(),
        };
        if let Some(call) = open.first() {
            let used = since.iter().filter(|entry| matches!(entry, Entry::Use { .. })).count();
            if used >= job.max_steps as usize {
                return Ok(Outcome::Steps);
            }
            let made = host.with(|conn| tools::run(conn, job, call))?;
            host.tell(AiEvent::Run { id: job.id.clone() });
            if let Some(id) = made {
                host.tell(AiEvent::Suggested { id });
            }
            // Gives a Stop its turn.
            tokio::task::yield_now().await;
            continue;
        }
        let reply = match ask(host, job, &server, &opening, &since, written).await {
            Ok(reply) => reply,
            Err(Failure::NoTools) => return Ok(Outcome::NoTools),
            Err(Failure::Busy(problem, _) | Failure::Other(problem)) => {
                return Ok(Outcome::Problem(problem, take(written)));
            }
        };
        match reply.end {
            End::Refused => {
                return Ok(Outcome::Problem("The model declined this request.".into(), reply.text));
            }
            End::CutOff => {
                return Ok(Outcome::Problem(
                    "The answer broke off before it was complete.".into(),
                    reply.text,
                ));
            }
            End::Complete if reply.calls.is_empty() => return Ok(Outcome::Answer(reply.text)),
            End::Complete => {
                host.with(|conn| agent::save_reply(conn, &job.id, &reply.message))?;
                // What it said on the way is not the answer.
                take(written);
                host.tell(AiEvent::Text { id: job.id.clone(), text: String::new() });
            }
        }
    }
}

fn take(written: &Mutex<String>) -> String {
    std::mem::take(&mut *written.lock().unwrap_or_else(PoisonError::into_inner))
}

/// Asks, and asks again when the server only needs a moment.
async fn ask<H: Host>(
    host: &H,
    job: &Job,
    server: &Server,
    opening: &Opening,
    since: &[Entry],
    written: &Mutex<String>,
) -> std::result::Result<Reply, Failure> {
    let mut tries = 1;
    loop {
        let mut told: Option<Instant> = None;
        let heard = |text: &str| {
            *written.lock().unwrap_or_else(PoisonError::into_inner) = text.into();
            if told.is_none_or(|told| told.elapsed() >= OFTEN) {
                told = Some(Instant::now());
                host.tell(AiEvent::Text { id: job.id.clone(), text: text.into() });
            }
        };
        match server.ask(&job.model, opening, since, heard).await {
            Err(Failure::Busy(_, wait)) if tries < TRIES => {
                sleep(Duration::from_secs(wait.unwrap_or(1 << tries).min(30))).await;
                tries += 1;
            }
            answer => return answer,
        }
    }
}

/// What can be said about a server without asking it anything.
pub fn about<H: Host>(host: &H, place: AiPlace, model: &AiModel) -> AiServer {
    match Address::read(place, &model.url) {
        Ok(address) => {
            let key = if place == AiPlace::Cloud { host.key(&address.origin) } else { Ok(None) };
            let problem = match &key {
                Err(error) => Some(error.message.clone()),
                // Without a name yet there is nothing wrong with the address.
                Ok(_) if model.model.trim().is_empty() => None,
                Ok(_) => address::of(place, model).err().map(|error| error.message),
            };
            AiServer { host: address.host, problem, has_key: matches!(key, Ok(Some(_))) }
        }
        Err(error) => AiServer { host: String::new(), problem: Some(error.message), has_key: false },
    }
}

/// The place where the key of a server is kept.
pub fn key_origin(model: &AiModel) -> Result<String> {
    Ok(Address::read(AiPlace::Cloud, &model.url)?.origin)
}

/// Asks a server which models it has. Only when I click on it.
pub async fn models<H: Host>(host: &H, place: AiPlace, model: &AiModel) -> Result<Vec<String>> {
    let server = server(host, place, model.api, Address::read(place, &model.url)?)?;
    server.models().await.map_err(|failure| match failure {
        Failure::Busy(why, _) | Failure::Other(why) => AppError::invalid(why),
        Failure::NoTools => AppError::invalid("This server has no list of models."),
    })
}
