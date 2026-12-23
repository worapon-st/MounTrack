//! Times the service with the 10,000 tasks of `npm run seed`, on a copy of that
//! database. Run it in release: `node scripts/cargo.mjs run --release --example measure`.
#![allow(clippy::unwrap_used)]

use std::time::Instant;

use rusqlite::Connection;
use workbench_lib::model::*;
use workbench_lib::service::{self, Actor};
use workbench_lib::{db, paths};

fn main() {
    let seed = Connection::open(paths::dev_data_dir().join("seed").join(db::FILE_NAME)).unwrap();
    let copy = tempfile::tempdir().unwrap();
    let file = copy.path().join(db::FILE_NAME);
    seed.execute("VACUUM INTO ?1", [file.to_str().unwrap()]).unwrap();

    let mut conn = None;
    time("open the database", 5, |_| conn = Some(db::open(copy.path()).unwrap()));
    let mut conn = conn.unwrap();
    let tasks = service::tasks(&conn, None).unwrap();
    let structure = service::structure(&conn).unwrap();
    let list = structure.lists.iter().find(|list| list.name == "Backlog").unwrap();
    let backlog: Vec<String> = tasks.iter().filter(|t| t.list_id == list.id).map(|t| t.id.clone()).collect();
    println!("{} tasks, {} in {}", tasks.len(), backlog.len(), list.name);

    time("load places, statuses, tags", 20, |_| json(&service::structure(&conn).unwrap()));
    time("load all tasks", 20, |_| drop(service::tasks(&conn, None).unwrap()));
    let mut size = 0;
    time("load all tasks as JSON", 20, |_| {
        size = serde_json::to_string(&service::tasks(&conn, None).unwrap()).unwrap().len();
    });
    println!("{:>44} KB of JSON", size / 1024);
    time("open one task", 20, |i| json(&service::task_detail(&conn, &backlog[i]).unwrap()));
    let of_list = ItemRef { kind: ItemKind::List, id: list.id.clone() };
    time("latest changes of a list", 20, |_| json(&service::changes(&conn, &of_list).unwrap()));

    let edit = |ids: &[String], edits| Action::EditTasks { ids: ids.to_vec(), edits };
    let mut act = |action: &Action| json(&service::apply(&mut conn, Actor::Me, action).unwrap());
    let category = |i: usize| if i.is_multiple_of(2) { StatusCategory::Active } else { StatusCategory::Done };
    time("change one status", 50, |i| {
        act(&edit(&backlog[i / 2..=i / 2], vec![TaskEdit::Category(category(i))]));
    });
    time("drag one task", 50, |i| {
        act(&edit(&backlog[i..=i], vec![TaskEdit::After(Some(backlog[backlog.len() - 1 - i].clone()))]));
    });
    time("create a task", 50, |i| {
        let title = format!("Task {i}");
        act(&Action::CreateTask { list_id: list.id.clone(), parent_id: None, title, edits: vec![] });
    });
    time("change 500 tasks", 5, |i| {
        act(&edit(&backlog[..500], vec![TaskEdit::Estimate(Some(i as u32 + 1))]));
    });
    time("undo 500 changes", 5, |_| json(&service::undo(&mut conn).unwrap()));
    time("undo", 50, |_| json(&service::undo(&mut conn).unwrap()));
    time("redo", 50, |_| json(&service::redo(&mut conn).unwrap()));
    let delete = Action::Delete { items: vec![of_list] };
    time("delete the list", 1, |_| json(&service::apply(&mut conn, Actor::Me, &delete).unwrap()));
    time("show Trash", 5, |_| json(&service::trash(&conn).unwrap()));
    time("empty Trash", 1, |_| json(&service::apply(&mut conn, Actor::Me, &Action::EmptyTrash).unwrap()));
}

/// What a command does with its answer.
fn json(answer: &impl serde::Serialize) {
    std::hint::black_box(serde_json::to_string(answer).unwrap());
}

fn time(what: &str, times: usize, mut work: impl FnMut(usize)) {
    let mut took: Vec<f64> = (0..times)
        .map(|i| {
            let start = Instant::now();
            work(i);
            start.elapsed().as_secs_f64() * 1000.0
        })
        .collect();
    took.sort_by(f64::total_cmp);
    println!("{what:<30} {:>8.2} ms, slowest {:>8.2} ms", took[times / 2], took[times - 1]);
}
