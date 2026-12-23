//! Sends a question to a server and reads the answer while it is written. This is the only
//! code in the app that uses the network.

use std::time::Duration;

use reqwest::header::{ACCEPT, CONTENT_TYPE, HeaderMap, HeaderValue, RETRY_AFTER};
use reqwest::{Client, RequestBuilder, Response, redirect::Policy};
use serde_json::Value;

use super::address::Address;
use super::sse::Events;
use super::turn::{Failure, Opening, Reply};
use super::{anthropic, openai};
use crate::error::{AppError, Result};
use crate::model::{AiApi, AiModel, AiPlace};
use crate::service::agent::Entry;

/// A model on this computer may first have to be read from the disk.
const SILENCE: Duration = Duration::from_secs(300);
/// Longer than any answer. A broken server must not fill the memory.
const LARGEST: usize = 20_000_000;

pub struct Server {
    client: Client,
    address: Address,
    place: AiPlace,
    api: AiApi,
    key: Option<String>,
}

impl Server {
    pub fn new(place: AiPlace, api: AiApi, address: Address, key: Option<String>) -> Result<Self> {
        let builder = Client::builder()
            .user_agent("Workbench")
            // A key never follows to another address, and a local question never leaves.
            .redirect(Policy::none())
            .connect_timeout(Duration::from_secs(15))
            .read_timeout(SILENCE);
        let builder = if place == AiPlace::Local { builder.no_proxy() } else { builder };
        let client = builder
            .build()
            .map_err(|error| AppError::storage(format!("The connection could not be made. {error}")))?;
        Ok(Self { client, address, place, api, key })
    }

    fn headers(&self) -> std::result::Result<HeaderMap, Failure> {
        let mut headers = HeaderMap::new();
        if self.api == AiApi::Anthropic {
            headers.insert("anthropic-version", HeaderValue::from_static(anthropic::VERSION));
        }
        if let Some(key) = &self.key {
            let (name, value) = match self.api {
                AiApi::OpenAi => ("authorization", format!("Bearer {key}")),
                AiApi::Anthropic => ("x-api-key", key.clone()),
            };
            let mut value = HeaderValue::from_str(&value).map_err(|_| {
                Failure::Other("The saved key is not a key. Type it again in Settings.".into())
            })?;
            value.set_sensitive(true);
            headers.insert(name, value);
        }
        Ok(headers)
    }

    async fn send(&self, request: RequestBuilder) -> std::result::Result<Response, Failure> {
        let host = &self.address.host;
        let response = request.headers(self.headers()?).send().await.map_err(|error| {
            if error.is_connect() || error.is_timeout() {
                let hint = match self.place {
                    AiPlace::Local => "Start it, or check the address in Settings.",
                    AiPlace::Cloud => "Check the internet connection, or the address in Settings.",
                };
                Failure::Other(format!("Nothing answers at {host}. {hint}"))
            } else {
                Failure::Other(format!("The connection to {host} broke off."))
            }
        })?;
        let status = response.status();
        if status.is_success() {
            return Ok(response);
        }
        let wait = response.headers().get(RETRY_AFTER).and_then(|value| value.to_str().ok()?.parse().ok());
        let text = self.all(response).await.unwrap_or_default();
        Err(self.explain(status.as_u16(), &text, wait))
    }

    async fn all(&self, mut response: Response) -> std::result::Result<String, Failure> {
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| self.broken())? {
            bytes.extend_from_slice(&chunk);
            if bytes.len() > LARGEST {
                return Err(self.broken());
            }
        }
        Ok(String::from_utf8_lossy(&bytes).into_owned())
    }

    fn broken(&self) -> Failure {
        Failure::Busy(format!("The connection to {} broke off.", self.address.host), None)
    }

    fn explain(&self, status: u16, body: &str, wait: Option<u64>) -> Failure {
        let host = &self.address.host;
        let said = serde_json::from_str::<Value>(body).ok().and_then(|body| {
            let error = &body["error"];
            error["message"].as_str().or(error.as_str()).or(body["message"].as_str()).map(String::from)
        });
        let said = said.unwrap_or_default();
        let lower = said.to_lowercase();
        if matches!(status, 400 | 404 | 422 | 501) && lower.contains("tool") && lower.contains("support") {
            return Failure::NoTools;
        }
        let mut short: String = said.chars().take(300).collect();
        if let Some(key) = &self.key {
            short = short.replace(key.as_str(), "(the key)");
        }
        let quoted = if short.is_empty() { String::new() } else { format!(" It said: {short}") };
        match status {
            300..=399 => Failure::Other(format!(
                "{host} sends requests on to another address. Give that address in Settings."
            )),
            401 | 403 if self.key.is_none() => {
                Failure::Other(format!("{host} asks for a key. Add it in Settings."))
            }
            // What it says here can have a part of the key in it.
            401 | 403 => Failure::Other(format!("{host} refused the key. Check it in Settings.")),
            404 => Failure::Other(format!("{host} does not know this model or address.{quoted}")),
            408 | 429 | 500..=599 => {
                Failure::Busy(format!("{host} is too busy or has a problem ({status}).{quoted}"), wait)
            }
            _ => Failure::Other(format!("{host} refused the request ({status}).{quoted}")),
        }
    }

    /// The names of the models it has.
    pub async fn models(&self) -> std::result::Result<Vec<String>, Failure> {
        let url =
            self.address.join(if self.api == AiApi::Anthropic { "models?limit=1000" } else { "models" });
        let response = self.send(self.client.get(url).timeout(Duration::from_secs(20))).await?;
        let text = self.all(response).await?;
        let list: Value = serde_json::from_str(&text).unwrap_or_default();
        let Some(models) = list["data"].as_array() else {
            return Err(Failure::Other(format!(
                "{} answers, but not with a list of models. Does the address end with /v1?",
                self.address.host
            )));
        };
        let mut names: Vec<String> =
            models.iter().filter_map(|model| model["id"].as_str().map(String::from)).collect();
        names.sort_unstable_by_key(|name| name.to_lowercase());
        Ok(names)
    }

    /// Asks once. `heard` gets the text as far as it is written.
    pub async fn ask(
        &self,
        model: &AiModel,
        opening: &Opening,
        since: &[Entry],
        mut heard: impl FnMut(&str),
    ) -> std::result::Result<Reply, Failure> {
        let (path, body) = match self.api {
            AiApi::OpenAi => ("chat/completions", openai::body(&model.model, opening, since)),
            AiApi::Anthropic => ("messages", anthropic::body(&model.model, opening, since)),
        };
        let request = self
            .client
            .post(self.address.join(path))
            .header(CONTENT_TYPE, "application/json")
            .header(ACCEPT, "text/event-stream")
            .body(body.to_string());
        let mut response = self.send(request).await?;
        let mut reading = Reading::new(self.api);
        let mut events = Events::default();
        let mut size = 0;
        loop {
            let chunk = response.chunk().await.map_err(|_| self.broken())?;
            let ended = chunk.is_none();
            let found = match chunk {
                Some(bytes) => {
                    size += bytes.len();
                    if size > LARGEST {
                        return Err(Failure::Other(format!(
                            "The answer of {} has no end.",
                            self.address.host
                        )));
                    }
                    events.push(&bytes)
                }
                None => events.end().into_iter().collect(),
            };
            for event in &found {
                reading.take(event)?;
            }
            if !found.is_empty() && !reading.text().is_empty() {
                heard(reading.text());
            }
            if ended {
                return reading.finish();
            }
        }
    }
}

enum Reading {
    OpenAi(openai::Reading),
    Anthropic(anthropic::Reading),
}

impl Reading {
    fn new(api: AiApi) -> Self {
        match api {
            AiApi::OpenAi => Self::OpenAi(openai::Reading::default()),
            AiApi::Anthropic => Self::Anthropic(anthropic::Reading::default()),
        }
    }

    fn take(&mut self, data: &str) -> std::result::Result<(), Failure> {
        match self {
            Self::OpenAi(reading) => reading.take(data),
            Self::Anthropic(reading) => reading.take(data),
        }
    }

    fn text(&self) -> &str {
        match self {
            Self::OpenAi(reading) => reading.text(),
            Self::Anthropic(reading) => reading.text(),
        }
    }

    fn finish(self) -> std::result::Result<Reply, Failure> {
        match self {
            Self::OpenAi(reading) => reading.finish(),
            Self::Anthropic(reading) => reading.finish(),
        }
    }
}
