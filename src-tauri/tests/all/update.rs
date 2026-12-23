//! A database from the first version of the app gets tasks without losing anything.

use rusqlite::Connection;
use workbench_lib::backup::{self, BackupReason};
use workbench_lib::db;
use workbench_lib::model::{Action, StatusCategory};

use crate::common::App;

#[test]
fn a_database_without_tasks_is_updated_and_a_copy_of_it_is_saved_first() {
    let dir = tempfile::tempdir().unwrap();
    let old = Connection::open(dir.path().join(db::FILE_NAME)).unwrap();
    old.execute_batch(include_str!("../../migrations/001_foundation.sql")).unwrap();
    old.execute_batch(
        r#"INSERT INTO space VALUES
             ('s1', 'Personal', 'a0', '2026-12-01T08:00:00.000Z', '2026-12-01T08:00:00.000Z', NULL),
             ('s2', 'งานบ้าน', 'a1', '2026-12-02T08:00:00.000Z', '2026-12-02T08:00:00.000Z', NULL);
           INSERT INTO activity VALUES
             ('01b', 'c2', 'ai', 'space', 's2', 'create', NULL, '{"id":"s2","sortKey":"a1"}', '2026-12-02T08:00:00.000Z'),
             ('01a', 'c1', 'me', 'space', 's1', 'create', NULL, '{"id":"s1","sortKey":"a0"}', '2026-12-01T08:00:00.000Z');
           INSERT INTO open_tab VALUES (0, 'space', 's2', 1);
           INSERT INTO setting VALUES ('theme', '"light"');
           PRAGMA user_version = 1;"#,
    )
    .unwrap();
    drop(old);

    let conn = db::open(dir.path()).unwrap();
    let mut app = App { dir, conn };
    let structure = app.structure();
    assert_eq!(structure.spaces.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Personal", "งานบ้าน"]);
    for space in ["s1", "s2"] {
        let statuses: Vec<_> = structure.statuses.iter().filter(|s| s.space_id == space).collect();
        assert_eq!(
            statuses.iter().map(|s| (s.name.as_str(), s.category)).collect::<Vec<_>>(),
            [
                ("To do", StatusCategory::NotStarted),
                ("In progress", StatusCategory::Active),
                ("Review", StatusCategory::Active),
                ("Done", StatusCategory::Done),
            ]
        );
    }
    let history: Vec<(String, String, String)> = app
        .conn
        .prepare("SELECT id, actor, mode FROM activity ORDER BY seq")
        .unwrap()
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    let entry = |id: &str, actor: &str| (id.to_string(), actor.to_string(), "do".to_string());
    assert_eq!(
        history,
        [entry("01a", "me"), entry("01b", "ai")],
        "oldest first, whatever the file order was"
    );

    let saved = backup::status(app.path(), None).backups;
    assert_eq!(saved.iter().map(|b| b.reason).collect::<Vec<_>>(), [BackupReason::BeforeUpdate]);
    let copy = Connection::open(&saved[0].path).unwrap();
    assert_eq!(copy.query_row("PRAGMA user_version", [], |row| row.get::<_, u32>(0)).unwrap(), 1);
    assert_eq!(copy.query_row("SELECT count(*) FROM space", [], |row| row.get::<_, u32>(0)).unwrap(), 2);

    // What was made before the update can still be undone, and the new parts work.
    let list = app.list("s1", None, "Garden");
    app.task(&list, "Water the plants");
    assert_eq!(app.undo().unwrap().name, "Water the plants");
    assert_eq!(app.undo().unwrap().name, "Garden");
    assert_eq!(app.undo().unwrap().name, "งานบ้าน");
    assert_eq!(app.structure().spaces.len(), 1);
    app.act(Action::CreateSpace { name: "Third".into() });
    assert_eq!(app.structure().spaces.last().unwrap().name, "Third");
}
