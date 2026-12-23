//! The agent inside the running app: its place in the program, and the calls of the window.

use std::sync::{Arc, Mutex, PoisonError};

use rusqlite::Connection;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::ai::{self, Engine, Host, keys};
use crate::commands::Db;
use crate::error::Result;
use crate::model::{
    AgentRun, AiConversation, AiEvent, AiModel, AiPlace, AiRequest, AiServer, RunOrder, RunQuery, Suggestion,
    SuggestionQuery,
};
use crate::service::{agent, suggestions, workspace};

impl Host for AppHandle {
    fn with<T>(&self, work: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T> {
        self.state::<Db>().with(work)
    }

    fn tell(&self, event: AiEvent) {
        let _ = self.emit_to("main", "agent", event);
    }

    fn key(&self, origin: &str) -> Result<Option<String>> {
        keys::load(origin)
    }
}

#[derive(Default)]
pub struct Agent {
    engine: Arc<Engine>,
    working: Mutex<bool>,
}

impl Agent {
    /// Starts to work on the queue. It waits until the window asks, so opening the app takes no
    /// longer. What was going on when the app was closed is not taken up again by itself.
    fn start(&self, app: &AppHandle) -> Result<()> {
        let mut working = self.working.lock().unwrap_or_else(PoisonError::into_inner);
        if !*working {
            app.with(agent::stop_left_over)?;
            *working = true;
            let (engine, app) = (self.engine.clone(), app.clone());
            tauri::async_runtime::spawn(async move { engine.work(&app).await });
        }
        Ok(())
    }

    pub fn look(&self) {
        self.engine.look();
    }
}

#[tauri::command(async)]
pub fn load_ai_server(app: AppHandle, place: AiPlace, model: AiModel) -> AiServer {
    ai::about(&app, place, &model)
}

/// An empty key takes the saved one away. The window never gets a key back.
#[tauri::command(async)]
pub fn save_ai_key(model: AiModel, key: String) -> Result<()> {
    keys::save(&ai::key_origin(&model)?, &key)
}

#[tauri::command]
pub async fn find_ai_models(app: AppHandle, place: AiPlace, model: AiModel) -> Result<Vec<String>> {
    ai::models(&app, place, &model).await
}

#[tauri::command(async)]
pub fn load_conversations(db: State<Db>) -> Result<Vec<AiConversation>> {
    db.with(|conn| agent::conversations(conn))
}

#[tauri::command(async)]
pub fn load_runs(app: AppHandle, state: State<Agent>, wanted: RunQuery) -> Result<Vec<AgentRun>> {
    state.start(&app)?;
    app.with(|conn| agent::runs(conn, &wanted))
}

#[tauri::command(async)]
pub fn load_suggestions(db: State<Db>, wanted: SuggestionQuery) -> Result<Vec<Suggestion>> {
    db.with(|conn| suggestions::list(conn, &wanted))
}

/// Puts a request in the queue. Returns the new run.
#[tauri::command(async)]
pub fn ask_agent(app: AppHandle, state: State<Agent>, request: AiRequest) -> Result<AgentRun> {
    state.start(&app)?;
    let run = app.with(|conn| {
        let settings = workspace::load_settings(conn)?.ai;
        let id = agent::ask(conn, &request, &settings)?;
        agent::run(conn, &id)
    })?;
    state.look();
    Ok(run)
}

#[tauri::command(async)]
pub fn steer_run(app: AppHandle, state: State<Agent>, id: String, order: RunOrder) -> Result<AgentRun> {
    state.start(&app)?;
    let run = app.with(|conn| {
        agent::steer(conn, &id, order)?;
        agent::run(conn, &id)
    })?;
    state.look();
    Ok(run)
}
