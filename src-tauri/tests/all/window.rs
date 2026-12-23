//! Tabs, favourites and settings, and what happens when the file does not open.

use workbench_lib::db;
use workbench_lib::error::ErrorKind;
use workbench_lib::model::{AiPlace, AiSettings, OpenTabs, Settings, TabTarget, Theme};
use workbench_lib::service::workspace;

use crate::common::App;

#[test]
fn tabs_come_back_with_the_active_one() {
    let mut app = App::new();
    let id = || "an-id".to_string();
    let open = OpenTabs {
        tabs: vec![
            TabTarget::Today,
            TabTarget::Settings,
            TabTarget::Space { id: id() },
            TabTarget::Folder { id: id() },
            TabTarget::List { id: id() },
            TabTarget::Task { id: id() },
        ],
        active: 4,
    };
    workspace::save_tabs(&mut app.conn, &OpenTabs { tabs: vec![TabTarget::Chat], active: 0 }).unwrap();
    workspace::save_tabs(&mut app.conn, &open).unwrap();
    assert_eq!(workspace::load_tabs(&app.reopen().conn).unwrap(), open);
}

#[test]
fn an_unknown_tab_is_skipped_and_a_missing_active_tab_is_refused() {
    let mut app = App::new();
    app.conn
        .execute_batch(
            "INSERT INTO open_tab VALUES (0, 'from-the-future', NULL, 0), (1, 'today', NULL, 0), (2, 'docs', NULL, 1)",
        )
        .unwrap();
    let loaded = workspace::load_tabs(&app.conn).unwrap();
    assert_eq!(loaded, OpenTabs { tabs: vec![TabTarget::Today, TabTarget::Docs], active: 1 });

    let lost = OpenTabs { tabs: vec![TabTarget::Today], active: 1 };
    assert_eq!(workspace::save_tabs(&mut app.conn, &lost).unwrap_err().kind, ErrorKind::Invalid);
    assert_eq!(workspace::load_tabs(&app.conn).unwrap(), loaded);
}

#[test]
fn favourites_keep_their_order_and_hold_only_my_own_items() {
    let mut app = App::new();
    let first = [TabTarget::Task { id: "t".into() }, TabTarget::List { id: "l".into() }];
    workspace::save_favourites(&mut app.conn, &first).unwrap();
    let second = [TabTarget::List { id: "l".into() }, TabTarget::Folder { id: "f".into() }, first[0].clone()];
    workspace::save_favourites(&mut app.conn, &second).unwrap();

    let refused =
        workspace::save_favourites(&mut app.conn, &[first[0].clone(), TabTarget::Today]).unwrap_err();
    assert_eq!(refused.kind, ErrorKind::Invalid);
    assert_eq!(workspace::load_favourites(&app.reopen().conn).unwrap(), second);
}

#[test]
fn settings_start_dark_and_are_remembered() {
    let mut app = App::new();
    let first = workspace::load_settings(&app.conn).unwrap();
    assert_eq!((first.theme, first.sidebar_collapsed, first.closed.len()), (Theme::Dark, false, 0));

    let changed = Settings {
        capture_key: "Ctrl+Shift+Space".into(),
        ai: AiSettings { place: AiPlace::Cloud, max_steps: 7, ..AiSettings::default() },
        theme: Theme::Light,
        sidebar_collapsed: true,
        progress_hidden: true,
        closed: vec!["a-folder".into()],
        last_view: [("a-list".to_string(), "board".to_string())].into(),
    };
    workspace::save_settings(&mut app.conn, &changed).unwrap();
    assert_eq!(workspace::load_settings(&app.reopen().conn).unwrap(), changed);
}

#[test]
fn a_database_from_a_newer_version_is_left_alone() {
    let App { dir, conn } = App::new();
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
