//! Thin adapters between the UI and the service layer. No logic lives here.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use rusqlite::Connection;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

use crate::agent::Agent;
use crate::backup::{self, BackupStatus};
use crate::capture;
use crate::db;
use crate::error::Result;
use crate::export;
use crate::model::{
    Action, Backlink, ChangeLine, Delta, DocDetail, DocVersion, Exported, ItemRef, Link, MessageQuery,
    Messages, OpenTabs, ProgressDay, Reverted, SearchHit, Settings, Structure, TabTarget, Task, TaskDetail,
    TimeEntry, TimelineEntry, TrashItem,
};
use crate::service::{self, Actor, workspace};

/// Opens the database on first use. While it cannot be opened, every call tries
/// again, so the window still starts, says what is wrong and can recover.
pub struct Db {
    dir: Result<PathBuf>,
    conn: Mutex<Option<Connection>>,
    /// Held while database files are copied or replaced. Take it before `conn`.
    /// It keeps what went wrong with the last backup.
    files: Mutex<Option<String>>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Db {
    pub fn new(dir: Result<PathBuf>) -> Self {
        Self { dir, conn: Mutex::new(None), files: Mutex::new(None) }
    }

    fn dir(&self) -> Result<&Path> {
        Ok(self.dir.as_ref().map_err(Clone::clone)?)
    }

    pub fn with<T>(&self, work: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T> {
        let mut guard = lock(&self.conn);
        let conn = match &mut *guard {
            Some(conn) => conn,
            closed => closed.insert(db::open(self.dir()?)?),
        };
        work(conn)
    }

    fn back_up(&self) -> Result<BackupStatus> {
        let dir = self.dir()?;
        let mut problem = lock(&self.files);
        *problem = backup::make_now(dir).unwrap_or_else(|error| Some(error.message));
        Ok(backup::status(dir, problem.clone()))
    }
}

/// One copy when the app starts, then one a day for as long as it stays open.
pub fn keep_backed_up(app: AppHandle) {
    std::thread::spawn(move || {
        let db = app.state::<Db>();
        while db.with(|_| Ok(())).is_err() {
            std::thread::sleep(Duration::from_secs(5));
        }
        let _ = db.back_up();
        loop {
            // Checked often, because a computer that sleeps also stops this clock.
            std::thread::sleep(Duration::from_secs(600));
            if db.dir().and_then(backup::is_due).unwrap_or(false) {
                let _ = db.back_up();
            }
        }
    });
}

#[tauri::command(async)]
pub fn backup_status(db: State<Db>) -> Result<BackupStatus> {
    let problem = lock(&db.files).clone();
    Ok(backup::status(db.dir()?, problem))
}

#[tauri::command(async)]
pub fn back_up(db: State<Db>) -> Result<BackupStatus> {
    db.back_up()
}

/// No folder means the default one.
#[tauri::command(async)]
pub fn choose_backup_folder(db: State<Db>, folder: Option<PathBuf>) -> Result<BackupStatus> {
    let mut problem = lock(&db.files);
    let dir = db.dir()?;
    db.with(|conn| backup::choose_folder(dir, conn, folder.as_deref()))?;
    *problem = None;
    Ok(backup::status(dir, None))
}

#[tauri::command(async)]
pub fn restore_backup(db: State<Db>, agent: State<Agent>, path: PathBuf) -> Result<()> {
    let _files = lock(&db.files);
    {
        let mut conn = lock(&db.conn);
        *conn = None;
        backup::restore(db.dir()?, &path)?;
    }
    // The copy may be from a moment when the agent was at work. It does not go on by itself.
    let stopped = db.with(service::agent::stop_left_over);
    agent.look();
    stopped
}

#[tauri::command(async)]
pub fn load_structure(db: State<Db>) -> Result<Structure> {
    db.with(|conn| service::structure(conn))
}

#[tauri::command(async)]
pub fn load_tasks(db: State<Db>) -> Result<Vec<Task>> {
    db.with(|conn| service::tasks(conn, None))
}

#[tauri::command(async)]
pub fn load_task_detail(db: State<Db>, id: String) -> Result<TaskDetail> {
    db.with(|conn| service::task_detail(conn, &id))
}

#[tauri::command(async)]
pub fn load_changes(db: State<Db>, item: ItemRef) -> Result<Vec<ChangeLine>> {
    db.with(|conn| service::changes(conn, &item))
}

#[tauri::command(async)]
pub fn load_timeline(db: State<Db>, task: String) -> Result<Vec<TimelineEntry>> {
    db.with(|conn| service::timeline(conn, &task))
}

#[tauri::command(async)]
pub fn load_progress(db: State<Db>, item: ItemRef) -> Result<Vec<ProgressDay>> {
    db.with(|conn| service::progress(conn, &item))
}

#[tauri::command(async)]
pub fn load_trash(db: State<Db>) -> Result<Vec<TrashItem>> {
    db.with(|conn| service::trash(conn))
}

#[tauri::command(async)]
pub fn load_doc(db: State<Db>, id: String) -> Result<DocDetail> {
    db.with(|conn| service::doc_detail(conn, &id))
}

#[tauri::command(async)]
pub fn load_doc_versions(db: State<Db>, id: String) -> Result<Vec<DocVersion>> {
    db.with(|conn| service::doc_versions(conn, &id))
}

#[tauri::command(async)]
pub fn load_backlinks(db: State<Db>, item: ItemRef) -> Result<Vec<Backlink>> {
    db.with(|conn| service::backlinks(conn, &item))
}

#[tauri::command(async)]
pub fn load_links(db: State<Db>) -> Result<Vec<Link>> {
    db.with(|conn| service::links(conn))
}

#[tauri::command(async)]
pub fn load_time(db: State<Db>, from: String, to: String) -> Result<Vec<TimeEntry>> {
    db.with(|conn| service::time_between(conn, &from, &to))
}

#[tauri::command(async)]
pub fn load_messages(db: State<Db>, wanted: MessageQuery) -> Result<Messages> {
    db.with(|conn| service::messages(conn, &wanted))
}

#[tauri::command(async)]
pub fn search(db: State<Db>, text: String) -> Result<Vec<SearchHit>> {
    db.with(|conn| service::search(conn, &text, 30))
}

/// Reads everything first, so the app can be used while the files are written.
#[tauri::command(async)]
pub fn export_files(db: State<Db>, folder: PathBuf) -> Result<Exported> {
    let export = db.with(|conn| export::read(conn))?;
    export::save(export, &folder)
}

#[tauri::command(async)]
pub fn write(window: WebviewWindow, db: State<Db>, agent: State<Agent>, action: Action) -> Result<Delta> {
    let delta = db.with(|conn| service::apply(conn, Actor::Me, &action))?;
    if matches!(action, Action::Delete { .. }) {
        // It may have been the conversation that the agent works in.
        agent.look();
    }
    // The main window shows what was captured over another program.
    if window.label() == capture::WINDOW {
        let _ = window.emit_to("main", "captured", &delta);
    }
    Ok(delta)
}

#[tauri::command(async)]
pub fn undo(db: State<Db>) -> Result<Option<Reverted>> {
    db.with(service::undo)
}

#[tauri::command(async)]
pub fn redo(db: State<Db>) -> Result<Option<Reverted>> {
    db.with(service::redo)
}

#[tauri::command(async)]
pub fn load_favourites(db: State<Db>) -> Result<Vec<TabTarget>> {
    db.with(|conn| workspace::load_favourites(conn))
}

#[tauri::command(async)]
pub fn save_favourites(db: State<Db>, favourites: Vec<TabTarget>) -> Result<()> {
    db.with(|conn| workspace::save_favourites(conn, &favourites))
}

#[tauri::command(async)]
pub fn load_tabs(db: State<Db>) -> Result<OpenTabs> {
    db.with(|conn| workspace::load_tabs(conn))
}

#[tauri::command(async)]
pub fn save_tabs(db: State<Db>, open: OpenTabs) -> Result<()> {
    db.with(|conn| workspace::save_tabs(conn, &open))
}

#[tauri::command(async)]
pub fn load_settings(db: State<Db>) -> Result<Settings> {
    db.with(|conn| workspace::load_settings(conn))
}

#[tauri::command(async)]
pub fn save_settings(db: State<Db>, settings: Settings) -> Result<()> {
    db.with(|conn| workspace::save_settings(conn, &settings))
}

/// The first call turns the key on. What it answers is why the key does not work.
#[tauri::command(async)]
pub fn capture_key_problem(
    app: AppHandle,
    db: State<Db>,
    key: State<capture::Key>,
) -> Result<Option<String>> {
    // Tests start many apps at once, and must not take the key from the one I use.
    let test = std::env::var("WORKBENCH_CAPTURE_KEY").ok();
    key.problem(&app, || match test {
        Some(key) => Ok(key),
        None => Ok(db.with(|conn| workspace::load_settings(conn))?.capture_key),
    })
}

/// An empty key turns it off.
#[tauri::command(async)]
pub fn change_capture_key(app: AppHandle, key: State<capture::Key>, to: String) -> Result<()> {
    key.change(&app, &to)
}
