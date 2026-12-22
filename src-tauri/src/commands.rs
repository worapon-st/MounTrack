//! Thin adapters between the UI and the service layer. No logic lives here.

use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};

use rusqlite::Connection;
use tauri::State;

use crate::db;
use crate::error::Result;
use crate::model::{OpenTabs, Settings, Space};
use crate::service::{Actor, spaces, workspace};

/// Opens the database on first use. While it cannot be opened, every call tries
/// again, so the window still starts, says what is wrong and can recover.
pub struct Db {
    dir: Result<PathBuf>,
    conn: Mutex<Option<Connection>>,
}

impl Db {
    pub fn new(dir: Result<PathBuf>) -> Self {
        Self { dir, conn: Mutex::new(None) }
    }

    fn with<T>(&self, work: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T> {
        let mut guard = self.conn.lock().unwrap_or_else(PoisonError::into_inner);
        let conn = match &mut *guard {
            Some(conn) => conn,
            closed => closed.insert(db::open(self.dir.as_ref().map_err(Clone::clone)?)?),
        };
        work(conn)
    }
}

#[tauri::command(async)]
pub fn list_spaces(db: State<Db>) -> Result<Vec<Space>> {
    db.with(|conn| spaces::list(conn))
}

#[tauri::command(async)]
pub fn create_space(db: State<Db>, name: String) -> Result<Space> {
    db.with(|conn| spaces::create(conn, Actor::Me, &name))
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
