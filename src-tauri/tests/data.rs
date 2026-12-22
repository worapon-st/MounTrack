//! Runs against real database files in a temporary folder.
#![allow(clippy::unwrap_used)]

use rusqlite::Connection;
use tempfile::TempDir;
use workbench_lib::db;
use workbench_lib::error::ErrorKind;
use workbench_lib::model::{OpenTabs, Settings, TabTarget, Theme};
use workbench_lib::service::{Actor, spaces, workspace};

fn fresh() -> (TempDir, Connection) {
    let dir = tempfile::tempdir().unwrap();
    let conn = db::open(dir.path()).unwrap();
    (dir, conn)
}

fn count(conn: &Connection, table: &str) -> i64 {
    conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0)).unwrap()
}

#[test]
fn spaces_survive_closing_and_reopening_in_order() {
    let (dir, mut conn) = fresh();
    for name in ["Personal", "งานบ้าน", "Home"] {
        spaces::create(&mut conn, Actor::Me, name).unwrap();
    }
    let before = spaces::list(&conn).unwrap();
    drop(conn);

    let after = spaces::list(&db::open(dir.path()).unwrap()).unwrap();
    assert_eq!(after, before);
    assert_eq!(after.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Personal", "งานบ้าน", "Home"]);
}

#[test]
fn creating_a_space_records_who_did_it_and_what_was_made() {
    let (_dir, mut conn) = fresh();
    let space = spaces::create(&mut conn, Actor::Ai, "Research").unwrap();
    let (actor, action, id, after): (String, String, String, String) = conn
        .query_row("SELECT actor, action, entity_id, after FROM activity", [], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))
        })
        .unwrap();
    assert_eq!((actor.as_str(), action.as_str(), id), ("ai", "create", space.id.clone()));
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&after).unwrap(),
        serde_json::to_value(&space).unwrap()
    );
}

#[test]
fn a_refused_name_writes_nothing() {
    let (_dir, mut conn) = fresh();
    for name in ["", "   \n\t", &"ก".repeat(201)] {
        assert_eq!(spaces::create(&mut conn, Actor::Me, name).unwrap_err().kind, ErrorKind::Invalid);
    }
    assert_eq!((count(&conn, "space"), count(&conn, "activity")), (0, 0));
}

#[test]
fn a_name_is_measured_in_characters_and_loses_extra_spaces() {
    let (_dir, mut conn) = fresh();
    assert!(spaces::create(&mut conn, Actor::Me, &"ก".repeat(200)).is_ok());
    assert_eq!(spaces::create(&mut conn, Actor::Me, "  Side \n projects ").unwrap().name, "Side projects");
}

#[test]
fn a_failure_halfway_leaves_no_trace() {
    let (_dir, mut conn) = fresh();
    conn.execute_batch(
        "CREATE TRIGGER fail BEFORE INSERT ON activity BEGIN SELECT RAISE(ABORT, 'disk full'); END;",
    )
    .unwrap();
    let error = spaces::create(&mut conn, Actor::Me, "Personal").unwrap_err();
    assert_eq!(error.kind, ErrorKind::Storage);
    assert_eq!(count(&conn, "space"), 0);
}

#[test]
fn tabs_come_back_with_the_active_one() {
    let (dir, mut conn) = fresh();
    let open = OpenTabs { tabs: vec![TabTarget::Today, TabTarget::Space { id: "s".into() }], active: 1 };
    workspace::save_tabs(&mut conn, &OpenTabs { tabs: vec![TabTarget::Chat], active: 0 }).unwrap();
    workspace::save_tabs(&mut conn, &open).unwrap();
    drop(conn);
    assert_eq!(workspace::load_tabs(&db::open(dir.path()).unwrap()).unwrap(), open);
}

#[test]
fn an_unknown_tab_is_skipped_and_a_missing_active_tab_is_refused() {
    let (_dir, mut conn) = fresh();
    conn.execute_batch(
        "INSERT INTO open_tab VALUES (0, 'from-the-future', NULL, 0), (1, 'today', NULL, 0), (2, 'docs', NULL, 1)",
    )
    .unwrap();
    let loaded = workspace::load_tabs(&conn).unwrap();
    assert_eq!(loaded, OpenTabs { tabs: vec![TabTarget::Today, TabTarget::Docs], active: 1 });

    let lost = OpenTabs { tabs: vec![TabTarget::Today], active: 1 };
    assert_eq!(workspace::save_tabs(&mut conn, &lost).unwrap_err().kind, ErrorKind::Invalid);
    assert_eq!(workspace::load_tabs(&conn).unwrap(), loaded);
}

#[test]
fn settings_start_dark_and_are_remembered() {
    let (dir, mut conn) = fresh();
    assert_eq!(
        workspace::load_settings(&conn).unwrap(),
        Settings { theme: Theme::Dark, sidebar_collapsed: false }
    );
    let changed = Settings { theme: Theme::Light, sidebar_collapsed: true };
    workspace::save_settings(&mut conn, &changed).unwrap();
    drop(conn);
    assert_eq!(workspace::load_settings(&db::open(dir.path()).unwrap()).unwrap(), changed);
}

#[test]
fn a_database_from_a_newer_version_is_left_alone() {
    let (dir, conn) = fresh();
    conn.pragma_update(None, "user_version", 999).unwrap();
    drop(conn);
    let error = db::open(dir.path()).unwrap_err();
    assert!(error.message.contains("newer version"), "{}", error.message);
}

#[test]
fn a_file_that_is_not_a_database_gives_a_clear_error() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join(db::FILE_NAME);
    std::fs::write(&path, "this is a text file, not a database, and it must not be replaced").unwrap();
    let error = db::open(dir.path()).unwrap_err();
    assert!(error.message.contains(db::FILE_NAME), "{}", error.message);
    assert!(error.message.contains("move it away to start"), "{}", error.message);
    assert!(std::fs::read_to_string(&path).unwrap().starts_with("this is a text file"));
}
