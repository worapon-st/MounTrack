//! Conversations with the agent and its runs. What it does is kept so that I can see it and
//! it can go on. None of this is my own data, so it has no entry in the log. The tables that
//! are my own only change through a suggestion that I approve.

use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior, named_params, params};
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

use super::change::{Change, from_word, gone, new_id, word, write};
use super::suggestions::{self, Wanted};
use crate::error::{AppError, Result};
use crate::model::{
    AgentRun, AgentStep, AiApi, AiConversation, AiModel, AiPlace, AiRequest, AiScope, AiSettings, ItemRef,
    RunOrder, RunQuery, RunState,
};

const NOW: &str = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
/// A run that is still to be done, or is being done.
const OPEN: &str = "state IN ('queued', 'running', 'paused')";
/// Longer than any request. A longer text is a doc, and the agent can read that.
const LONGEST: usize = 20_000;

fn text(value: &impl Serialize) -> Result<String> {
    Ok(serde_json::to_string(value)?)
}

/// JSON in a column, inside a query.
fn read<T: DeserializeOwned>(text: String) -> rusqlite::Result<T> {
    serde_json::from_str(&text)
        .map_err(|e| rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e)))
}

fn begin(conn: &mut Connection) -> Result<Transaction<'_>> {
    Ok(conn.transaction_with_behavior(TransactionBehavior::Immediate)?)
}

/// Puts a request in the queue. It keeps the model of this moment. Returns the id of the run.
pub fn ask(conn: &mut Connection, request: &AiRequest, settings: &AiSettings) -> Result<String> {
    let wanted = request.text.trim();
    if wanted.is_empty() {
        return Err(AppError::invalid("Write what the agent should do."));
    }
    if wanted.chars().count() > LONGEST {
        return Err(AppError::invalid("This is too long for a request. Put it in a doc and ask about that."));
    }
    let model = match settings.place {
        AiPlace::Local => &settings.local,
        AiPlace::Cloud => &settings.cloud,
    };
    let tx = begin(conn)?;
    let conversation = match &request.conversation {
        Some(id) => {
            let known = tx.execute(
                &format!(
                    "UPDATE ai_conversation SET scope = ?2, plain = ?3, updated_at = {NOW} WHERE id = ?1 AND deleted_at IS NULL"
                ),
                params![id, text(&request.scope)?, request.plain],
            )?;
            if known == 0 {
                return Err(AppError::invalid("That conversation is no longer here."));
            }
            id.clone()
        }
        None => {
            let id = new_id();
            let title: String = wanted.lines().next().unwrap_or_default().chars().take(80).collect();
            tx.execute(
                &format!(
                    "INSERT INTO ai_conversation (id, title, scope, plain, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, {NOW}, {NOW})"
                ),
                params![id, title, text(&request.scope)?, request.plain],
            )?;
            id
        }
    };
    let run = new_id();
    tx.execute(
        &format!(
            "INSERT INTO agent_run (id, conversation_id, state, place, api, url, model, scope, plain, here, selection, max_steps, max_ms, created_at, updated_at)
             VALUES (:id, :conversation, 'queued', :place, :api, :url, :model, :scope, :plain, :here, :selection, :steps, :ms, {NOW}, {NOW})"
        ),
        named_params! {
            ":id": run, ":conversation": conversation, ":place": word(settings.place)?, ":api": word(model.api)?,
            ":url": model.url.trim(), ":model": model.model.trim(), ":scope": text(&request.scope)?,
            ":plain": request.plain, ":here": request.here.as_ref().map(text).transpose()?,
            ":selection": text(&request.selection)?, ":steps": settings.max_steps.max(1),
            ":ms": i64::from(settings.max_minutes.max(1)) * 60_000,
        },
    )?;
    say(&tx, &run, "me", wanted)?;
    tx.commit()?;
    Ok(run)
}

/// Saves my request or the answer. There is one of each in a run.
fn say(conn: &Connection, run: &str, author: &str, body: &str) -> Result<()> {
    conn.execute(
        &format!(
            "INSERT INTO ai_message (id, conversation_id, run_id, author, body, created_at)
             SELECT ?1, conversation_id, id, ?3, ?4, {NOW} FROM agent_run WHERE id = ?2
             ON CONFLICT (run_id, author) DO UPDATE SET body = excluded.body, created_at = excluded.created_at"
        ),
        params![new_id(), run, author, body],
    )?;
    Ok(())
}

/// Moves runs to another state and stops their clocks.
fn leave(conn: &Connection, state: RunState, problem: Option<&str>, which: &str, of: &str) -> Result<usize> {
    Ok(conn.execute(
        &format!(
            "UPDATE agent_run SET state = ?1, problem = ?2, updated_at = {NOW}, running_since = NULL,
               worked_ms = worked_ms + iif(running_since IS NULL, 0, max(0, cast((unixepoch('now', 'subsec') - unixepoch(running_since, 'subsec')) * 1000 AS INTEGER)))
             WHERE {which}"
        ),
        params![word(state)?, problem, of],
    )?)
}

/// What I decide about a run. The engine looks at the state before it saves anything, so
/// from here on nothing more is added to a run that I stopped.
pub fn steer(conn: &mut Connection, id: &str, order: RunOrder) -> Result<()> {
    let tx = begin(conn)?;
    match order {
        RunOrder::Pause => {
            leave(&tx, RunState::Paused, None, "id = ?3 AND state IN ('queued', 'running')", id)?;
        }
        RunOrder::Stop => {
            leave(&tx, RunState::Stopped, None, &format!("id = ?3 AND {OPEN}"), id)?;
        }
        RunOrder::Continue => {
            // One that stopped has used what it was allowed, or I looked at it again. A pause gives nothing extra.
            tx.execute(
                &format!(
                    "UPDATE agent_run SET
                       max_steps = max_steps + iif(state = 'paused', 0, (SELECT count(*) FROM agent_step WHERE run_id = ?1 AND tool IS NOT NULL)),
                       max_ms = max_ms + iif(state = 'paused', 0, worked_ms),
                       state = 'queued', problem = NULL, no_tools = 0, updated_at = {NOW}
                     WHERE id = ?1 AND state IN ('paused', 'stopped', 'failed')"
                ),
                [id],
            )?;
            tx.execute("DELETE FROM ai_message WHERE run_id = ? AND author = 'ai'", [id])?;
        }
    }
    tx.commit()?;
    Ok(())
}

/// Before the conversation goes to Trash.
pub(super) fn stop_all_in(change: &Change, conversation: &str) -> Result<()> {
    leave(change.tx, RunState::Stopped, None, &format!("conversation_id = ?3 AND {OPEN}"), conversation)?;
    Ok(())
}

/// The app was closed in the middle of these. The clock counts until the last thing they did.
pub fn stop_left_over(conn: &mut Connection) -> Result<()> {
    conn.execute(
        &format!(
            "UPDATE agent_run SET state = 'stopped', problem = 'The app was closed before this was finished.', running_since = NULL,
               worked_ms = worked_ms + iif(running_since IS NULL, 0, max(0, cast((unixepoch(updated_at, 'subsec') - unixepoch(running_since, 'subsec')) * 1000 AS INTEGER)))
             WHERE {OPEN}"
        ),
        [],
    )?;
    Ok(())
}

/// A run that the engine works on.
#[derive(Debug, Clone)]
pub struct Job {
    pub id: String,
    pub conversation: String,
    pub request: String,
    pub place: AiPlace,
    pub model: AiModel,
    pub scope: AiScope,
    pub plain: bool,
    pub here: Option<ItemRef>,
    pub selection: Vec<String>,
    /// How it began, when it goes on after a stop.
    pub opening: Option<Value>,
    pub max_steps: u32,
    pub left_ms: u64,
}

/// Takes the oldest one in the queue. None while one is running, or when the queue is empty.
pub fn take_next(conn: &mut Connection) -> Result<Option<Job>> {
    let tx = begin(conn)?;
    let id: Option<String> = tx
        .query_row(
            "SELECT id FROM agent_run WHERE state = 'queued' AND NOT EXISTS (SELECT 1 FROM agent_run WHERE state = 'running')
             ORDER BY id LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    let Some(id) = id else { return Ok(None) };
    tx.execute(
        &format!(
            "UPDATE agent_run SET state = 'running', running_since = {NOW}, updated_at = {NOW} WHERE id = ?"
        ),
        [&id],
    )?;
    let job = tx.query_row(
        "SELECT agent_run.id, agent_run.conversation_id, body, place, api, url, model, scope, plain, here, selection, opening,
                max_steps, max(0, max_ms - worked_ms)
         FROM agent_run JOIN ai_message ON run_id = agent_run.id AND author = 'me' WHERE agent_run.id = ?",
        [&id],
        |row| {
            Ok(Job {
                id: row.get(0)?,
                conversation: row.get(1)?,
                request: row.get(2)?,
                place: from_word(row.get(3)?)?,
                model: AiModel { api: from_word::<AiApi>(row.get(4)?)?, url: row.get(5)?, model: row.get(6)? },
                scope: read(row.get(7)?)?,
                plain: row.get(8)?,
                here: row.get::<_, Option<String>>(9)?.map(read).transpose()?,
                selection: read(row.get(10)?)?,
                opening: row.get::<_, Option<String>>(11)?.map(read).transpose()?,
                max_steps: row.get(12)?,
                left_ms: row.get::<_, i64>(13)?.unsigned_abs(),
            })
        },
    )?;
    tx.commit()?;
    Ok(Some(job))
}

pub fn is_running(conn: &Connection, run: &str) -> Result<bool> {
    Ok(conn
        .prepare_cached("SELECT EXISTS (SELECT 1 FROM agent_run WHERE id = ? AND state = 'running')")?
        .query_row([run], |row| row.get(0))?)
}

/// Every save of the engine starts here, in the same transaction as the save.
fn still_running(conn: &Connection, run: &str) -> Result<()> {
    let touched = conn
        .prepare_cached(&format!(
            "UPDATE agent_run SET updated_at = {NOW} WHERE id = ? AND state = 'running'"
        ))?
        .execute([run])?;
    if touched == 0 { Err(AppError::invalid("This run was stopped.")) } else { Ok(()) }
}

pub fn save_opening(conn: &mut Connection, run: &str, opening: &Value) -> Result<()> {
    let tx = begin(conn)?;
    still_running(&tx, run)?;
    tx.execute("UPDATE agent_run SET opening = ? WHERE id = ?", params![opening.to_string(), run])?;
    tx.commit()?;
    Ok(())
}

const NEXT: &str = "(SELECT coalesce(max(position), 0) + 1 FROM agent_step WHERE run_id = ?2)";

/// An answer of the model that asks for tools, exactly as it came.
pub fn save_reply(conn: &mut Connection, run: &str, reply: &Value) -> Result<()> {
    let tx = begin(conn)?;
    still_running(&tx, run)?;
    tx.execute(
        &format!("INSERT INTO agent_step (id, run_id, position, reply, created_at) VALUES (?1, ?2, {NEXT}, ?3, {NOW})"),
        params![new_id(), run, reply.to_string()],
    )?;
    tx.commit()?;
    Ok(())
}

/// One use of a tool.
#[derive(Debug, Clone, Default)]
pub struct Use {
    pub call_id: String,
    pub tool: String,
    /// What it is about, for a person to read.
    pub about: String,
    /// What the model gets back.
    pub output: String,
    pub failed: bool,
    /// What was read, with the version it had.
    pub items: Vec<(ItemRef, String)>,
}

/// Saves the use of a tool, and with it the suggestion it made. A suggestion that would be
/// refused is not saved, and the model gets the reason. Returns the id of the suggestion.
pub fn save_use(
    conn: &mut Connection,
    run: &str,
    mut done: Use,
    wanted: Option<&Wanted>,
) -> Result<Option<String>> {
    let mut made = None;
    write(conn, super::Actor::Ai, |change| {
        still_running(change.tx, run)?;
        let step = new_id();
        let insert = |done: &Use| -> Result<()> {
            change.tx.execute(
                &format!(
                    "INSERT INTO agent_step (id, run_id, position, call_id, tool, about, output, failed, items, created_at)
                     VALUES (?1, ?2, {NEXT}, ?3, ?4, ?5, ?6, ?7, ?8, {NOW})"
                ),
                params![step, run, done.call_id, done.tool, done.about, done.output, done.failed, text(&done.items)?],
            )?;
            Ok(())
        };
        insert(&done)?;
        if let Some(wanted) = wanted {
            match change.attempt(true, || suggestions::save(change, run, &step, wanted)) {
                Ok(id) => made = Some(id),
                Err(error) if error.kind == crate::error::ErrorKind::Invalid => {
                    done.output = format!("Not suggested. {}", error.message);
                    done.failed = true;
                    change.tx.execute(
                        "UPDATE agent_step SET output = ?2, failed = 1 WHERE id = ?1",
                        params![step, done.output],
                    )?;
                }
                Err(error) => return Err(error),
            }
        }
        Ok(None)
    })?;
    Ok(made)
}

/// How a run ended. Nothing happens when I stopped it first.
pub fn finish(
    conn: &mut Connection,
    run: &str,
    state: RunState,
    answer: &str,
    problem: Option<&str>,
    no_tools: bool,
) -> Result<()> {
    let tx = begin(conn)?;
    if leave(&tx, state, problem, "id = ?3 AND state = 'running'", run)? > 0 {
        tx.execute("UPDATE agent_run SET no_tools = ? WHERE id = ?", params![no_tools, run])?;
        if !answer.trim().is_empty() {
            say(&tx, run, "ai", answer.trim())?;
        }
    }
    tx.commit()?;
    Ok(())
}

/// What was already written when I stopped it. It is kept when nothing else happened since.
pub fn keep_partial(conn: &mut Connection, run: &str, answer: &str) -> Result<()> {
    let tx = begin(conn)?;
    let stopped: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM agent_run WHERE id = ?1 AND state = 'stopped')",
        [run],
        |row| row.get(0),
    )?;
    if stopped && !answer.trim().is_empty() {
        say(&tx, run, "ai", answer.trim())?;
    }
    tx.commit()?;
    Ok(())
}

/// One entry of what happened in a run, to go on from.
#[derive(Debug, Clone)]
pub enum Entry {
    Reply(Value),
    Use { call_id: String, output: String, failed: bool },
}

pub fn entries(conn: &Connection, run: &str) -> Result<Vec<Entry>> {
    let found = conn
        .prepare_cached(
            "SELECT reply, call_id, output, failed FROM agent_step WHERE run_id = ? ORDER BY position",
        )?
        .query_map([run], |row| {
            Ok(match row.get::<_, Option<String>>(0)? {
                Some(reply) => Entry::Reply(read(reply)?),
                None => Entry::Use {
                    call_id: row.get::<_, Option<String>>(1)?.unwrap_or_default(),
                    output: row.get::<_, Option<String>>(2)?.unwrap_or_default(),
                    failed: row.get(3)?,
                },
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(found)
}

/// The version of an item when this run last read it.
pub fn version_read(conn: &Connection, run: &str, item: &ItemRef, opened: bool) -> Result<Option<String>> {
    Ok(conn
        .prepare_cached(
            "SELECT json_extract(entry.value, '$[1]') FROM agent_step, json_each(items) AS entry
             WHERE run_id = ?1 AND json_extract(entry.value, '$[0].id') = ?2 AND (NOT ?3 OR tool LIKE 'get\\_%' ESCAPE '\\')
             ORDER BY position DESC LIMIT 1",
        )?
        .query_row(params![run, item.id, opened], |row| row.get(0))
        .optional()?)
}

/// What was said before in a conversation: the request, the answer, and what became of each suggestion.
pub struct Exchange {
    pub request: String,
    pub answer: String,
    pub suggested: Vec<(String, String)>,
}

/// The oldest first.
pub fn earlier(conn: &Connection, job: &Job, limit: usize) -> Result<Vec<Exchange>> {
    let mut found = conn
        .prepare_cached(&format!(
            "SELECT id, (SELECT body FROM ai_message WHERE run_id = agent_run.id AND author = 'me'),
                    coalesce((SELECT body FROM ai_message WHERE run_id = agent_run.id AND author = 'ai'), '')
             FROM agent_run WHERE conversation_id = ? AND id < ? AND NOT {OPEN} ORDER BY id DESC LIMIT {limit}"
        ))?
        .query_map([&job.conversation, &job.id], |row| {
            Ok((row.get(0)?, Exchange { request: row.get(1)?, answer: row.get(2)?, suggested: Vec::new() }))
        })?
        .collect::<rusqlite::Result<Vec<(String, Exchange)>>>()?;
    for (run, exchange) in &mut found {
        exchange.suggested = conn
            .prepare_cached("SELECT title, state FROM suggestion WHERE run_id = ? ORDER BY id")?
            .query_map([run.as_str()], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<rusqlite::Result<_>>()?;
    }
    Ok(found.into_iter().rev().map(|(_, exchange)| exchange).collect())
}

/// The newest first.
pub fn conversations(conn: &Connection) -> Result<Vec<AiConversation>> {
    let found = conn
        .prepare_cached(
            "SELECT id, title, scope, plain, updated_at FROM ai_conversation WHERE deleted_at IS NULL ORDER BY updated_at DESC, id DESC LIMIT 100",
        )?
        .query_map([], |row| {
            Ok(AiConversation {
                id: row.get(0)?,
                title: row.get(1)?,
                scope: read(row.get(2)?)?,
                plain: row.get(3)?,
                updated_at: row.get(4)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(found)
}

/// One run, to show it right after I started or stopped it.
pub fn run(conn: &Connection, id: &str) -> Result<AgentRun> {
    let conversation = conn
        .query_row("SELECT conversation_id FROM agent_run WHERE id = ?", [id], |row| row.get(0))
        .optional()?
        .ok_or_else(gone)?;
    let all = runs(conn, &RunQuery { conversation: Some(conversation), limit: u32::MAX })?;
    all.into_iter().find(|run| run.id == id).ok_or_else(gone)
}

/// The newest ones, the oldest of them first. Those that are not finished are always there.
pub fn runs(conn: &Connection, wanted: &RunQuery) -> Result<Vec<AgentRun>> {
    let mut runs = conn
        .prepare_cached(&format!(
            "SELECT id, conversation_id, state, problem, no_tools, place, model, here, worked_ms, running_since, max_steps, created_at, updated_at,
                    (SELECT body FROM ai_message WHERE run_id = agent_run.id AND author = 'me'),
                    coalesce((SELECT body FROM ai_message WHERE run_id = agent_run.id AND author = 'ai'), '')
             FROM agent_run
             WHERE (?1 IS NULL OR conversation_id = ?1) AND conversation_id IN (SELECT id FROM ai_conversation WHERE deleted_at IS NULL)
               AND ({OPEN} OR id IN (SELECT id FROM agent_run AS newest WHERE ?1 IS NULL OR conversation_id = ?1 ORDER BY id DESC LIMIT ?2))
             ORDER BY id"
        ))?
        .query_map(params![wanted.conversation, wanted.limit], |row| {
            Ok(AgentRun {
                id: row.get(0)?,
                conversation: row.get(1)?,
                state: from_word(row.get(2)?)?,
                problem: row.get(3)?,
                no_tools: row.get(4)?,
                place: from_word(row.get(5)?)?,
                model: row.get(6)?,
                here: row.get::<_, Option<String>>(7)?.map(read).transpose()?,
                worked_ms: row.get(8)?,
                running_since: row.get(9)?,
                max_steps: row.get(10)?,
                created_at: row.get(11)?,
                updated_at: row.get(12)?,
                request: row.get(13)?,
                answer: row.get(14)?,
                steps: Vec::new(),
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    for run in &mut runs {
        run.steps = steps(conn, &run.id)?;
    }
    Ok(runs)
}

fn steps(conn: &Connection, run: &str) -> Result<Vec<AgentStep>> {
    let found = conn
        .prepare_cached(
            "SELECT id, tool, about, items, iif(failed, output, NULL), created_at FROM agent_step
             WHERE run_id = ? AND tool IS NOT NULL ORDER BY position",
        )?
        .query_map([run], |row| {
            let items: Vec<(ItemRef, String)> = read(row.get(3)?)?;
            Ok(AgentStep {
                id: row.get(0)?,
                tool: from_word(row.get(1)?).ok(),
                about: row.get(2)?,
                items: items.into_iter().map(|(item, _)| item).collect(),
                problem: row.get(4)?,
                at: row.get(5)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(found)
}
