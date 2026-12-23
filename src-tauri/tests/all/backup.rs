//! Backup and restore.

use std::fs;
use std::path::Path;

use rusqlite::Connection;
use workbench_lib::backup::{self, BackupReason};
use workbench_lib::db;
use workbench_lib::error::ErrorKind;
use workbench_lib::model::{Action, FieldType, FieldValue, ItemKind, StatusCategory, TaskEdit};
use workbench_lib::service::{self, Actor};

use crate::common::{App, item};

fn names(dir: &Path) -> Vec<String> {
    service::structure(&db::open(dir).unwrap()).unwrap().spaces.into_iter().map(|space| space.name).collect()
}

fn add(dir: &Path, name: &str) {
    add_to(&mut db::open(dir).unwrap(), name);
}

fn add_to(conn: &mut Connection, name: &str) {
    service::apply(conn, Actor::Me, &Action::CreateSpace { name: name.into() }).unwrap();
}

fn newest(dir: &Path) -> backup::Backup {
    backup::status(dir, None).backups[0].clone()
}

#[test]
fn a_backup_restores_into_a_clean_database() {
    let mut old = App::new();
    let (space, list) = old.one_list();
    let folder = old.folder(&space, "งานบ้าน");
    old.list(&space, Some(&folder), "Kitchen");
    let field = old.field(item(ItemKind::Space, &space), "Cost", FieldType::Number, &[]);
    let task = old.task_with(
        &list,
        "ปลูกต้นไม้",
        vec![
            TaskEdit::Category(StatusCategory::Active),
            TaskEdit::Due(Some("2026-12-31".into())),
            TaskEdit::AddTag("outside".into()),
            TaskEdit::Field { id: field, value: Some(FieldValue::Number(12.5)) },
        ],
    );
    old.subtask(&task, "Dig a hole");
    old.act(Action::AddChecklistItem { task_id: task, text: "Buy a spade".into() });
    backup::make_now(old.path()).unwrap();

    let new = tempfile::tempdir().unwrap();
    backup::restore(new.path(), Path::new(&newest(old.path()).path)).unwrap();
    let restored = App { conn: db::open(new.path()).unwrap(), dir: new };
    assert_eq!(restored.structure(), old.structure());
    assert_eq!(restored.tasks(), old.tasks());
    let history = |app: &App| -> Vec<(String, String)> {
        let mut query = app.conn.prepare("SELECT id, after FROM activity ORDER BY seq").unwrap();
        query.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap().map(Result::unwrap).collect()
    };
    assert_eq!(history(&restored), history(&old), "the history comes along");
}

#[test]
fn restoring_replaces_what_is_there_and_keeps_a_copy_of_it() {
    let dir = tempfile::tempdir().unwrap();
    add(dir.path(), "Before");
    // The copy is made while the app has the database open and changes in its log.
    let mut conn = db::open(dir.path()).unwrap();
    add_to(&mut conn, "In the log");
    backup::make_now(dir.path()).unwrap();
    let wanted = newest(dir.path());
    add_to(&mut conn, "After");
    drop(conn);

    backup::restore(dir.path(), Path::new(&wanted.path)).unwrap();
    assert_eq!(names(dir.path()), ["Before", "In the log"]);
    let safety = newest(dir.path());
    assert_eq!(safety.reason, BackupReason::BeforeRestore);

    backup::restore(dir.path(), Path::new(&safety.path)).unwrap();
    assert_eq!(names(dir.path()), ["Before", "In the log", "After"], "a restore can be taken back");
    let left: Vec<_> = fs::read_dir(dir.path()).unwrap().map(|e| e.unwrap().file_name()).collect();
    assert!(left.iter().all(|n| n == db::FILE_NAME || n == "backups"), "left behind: {left:?}");
}

#[test]
fn a_file_that_is_no_backup_is_refused_and_changes_nothing() {
    let dir = tempfile::tempdir().unwrap();
    add(dir.path(), "Personal");
    let text = dir.path().join("letter.db");
    fs::write(&text, "Dear reader, this is not a database at all, it only has the name of one.").unwrap();
    let other = dir.path().join("other.db");
    Connection::open(&other).unwrap().execute_batch("CREATE TABLE recipe (id TEXT)").unwrap();
    let newer = dir.path().join("newer.db");
    db::open(dir.path()).unwrap().execute("VACUUM INTO ?1", [newer.to_string_lossy()]).unwrap();
    Connection::open(&newer).unwrap().pragma_update(None, "user_version", 999).unwrap();

    for (file, reason) in [(&text, "damaged"), (&other, "not a Workbench"), (&newer, "newer version")] {
        let error = backup::restore(dir.path(), file).unwrap_err();
        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(error.message.contains(reason), "{}", error.message);
        assert_eq!(names(dir.path()), ["Personal"]);
    }
    assert!(backup::restore(dir.path(), &dir.path().join("missing.db")).is_err());
    assert_eq!(names(dir.path()), ["Personal"]);
}

#[test]
fn a_damaged_database_is_rescued_and_the_damaged_file_is_kept() {
    let dir = tempfile::tempdir().unwrap();
    add(dir.path(), "Personal");
    backup::make_now(dir.path()).unwrap();
    let good = newest(dir.path());
    let damaged = "scrambled by a failing disk, but maybe an expert can still read it";
    fs::write(dir.path().join(db::FILE_NAME), damaged).unwrap();
    assert!(db::open(dir.path()).is_err());

    backup::restore(dir.path(), Path::new(&good.path)).unwrap();
    assert_eq!(names(dir.path()), ["Personal"]);
    let kept = fs::read_dir(dir.path())
        .unwrap()
        .map(|e| e.unwrap().path())
        .find(|p| p.display().to_string().contains("replaced") && p.extension().is_some_and(|e| e == "db"))
        .unwrap();
    assert_eq!(fs::read_to_string(kept).unwrap(), damaged);
}

#[test]
fn only_the_last_fourteen_copies_stay_and_other_files_are_left_alone() {
    let dir = tempfile::tempdir().unwrap();
    add(dir.path(), "Personal");
    let folder = dir.path().join("backups");
    fs::create_dir(&folder).unwrap();
    for day in 1..=20 {
        fs::write(folder.join(format!("workbench-2026-01-{day:02}T080000.000Z.db")), "old").unwrap();
    }
    fs::write(folder.join("holiday.jpg"), "mine").unwrap();
    assert!(backup::is_due(dir.path()).unwrap());
    backup::make_now(dir.path()).unwrap();

    let kept = backup::status(dir.path(), None).backups;
    assert_eq!(kept.len(), 14);
    assert_eq!(kept.last().unwrap().made_at, "2026-01-08T08:00:00.000Z");
    assert!(folder.join("holiday.jpg").exists());
    assert!(!backup::is_due(dir.path()).unwrap());
}

#[test]
fn copies_go_to_the_folder_i_choose_and_home_when_it_is_gone() {
    let (dir, drive) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    add(dir.path(), "Personal");
    let chosen = drive.path().join("Workbench backups");
    backup::choose_folder(dir.path(), &db::open(dir.path()).unwrap(), Some(&chosen)).unwrap();
    assert_eq!(backup::make_now(dir.path()).unwrap(), None);
    let status = backup::status(dir.path(), None);
    assert_eq!((status.folder, status.is_default_folder), (chosen.display().to_string(), false));
    assert!(
        status.backups.iter().all(|b| Path::new(&b.path).starts_with(&chosen)) && status.backups.len() == 2
    );

    // The drive is unplugged: something that is no folder is in its place.
    fs::remove_dir_all(&chosen).unwrap();
    fs::write(&chosen, "").unwrap();
    let problem = backup::make_now(dir.path()).unwrap().unwrap();
    assert!(problem.contains("instead"), "{problem}");
    assert!(Path::new(&newest(dir.path()).path).starts_with(dir.path()));

    let refused =
        backup::choose_folder(dir.path(), &db::open(dir.path()).unwrap(), Some(&chosen.join("deeper")));
    assert!(refused.is_err());
    backup::choose_folder(dir.path(), &db::open(dir.path()).unwrap(), None).unwrap();
    assert!(backup::status(dir.path(), None).is_default_folder);
}
