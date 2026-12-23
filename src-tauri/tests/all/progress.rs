use workbench_lib::model::*;
use workbench_lib::service;

use crate::common::{App, item};

fn numbers(app: &App, kind: ItemKind, id: &str) -> Vec<(i32, i32, i32)> {
    let days = service::progress(&app.conn, &item(kind, id)).unwrap();
    assert!(days.is_sorted_by(|a, b| a.day < b.day), "one line a day, in order");
    days.into_iter().map(|day| (day.scope, day.started, day.completed)).collect()
}

/// Moves everything in the log so many days back, as if it happened then.
fn days_pass(app: &App, days: i32) {
    let earlier = format!("-{days} days");
    app.conn
        .execute("UPDATE activity SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at, ?)", [earlier])
        .unwrap();
}

#[test]
fn every_day_ends_with_the_numbers_of_that_day() {
    let mut app = App::new();
    let (space, other) = app.one_list();
    app.status(item(ItemKind::Space, &space), "Cancelled", StatusCategory::Cancelled);
    let folder = app.folder(&space, "Side projects");
    let list = app.list(&space, Some(&folder), "ProjTracker");
    assert!(numbers(&app, ItemKind::List, &list).is_empty());

    let [a, b, c] = ["A", "B", "C"].map(|title| app.task(&list, title));
    app.subtask(&a, "A subtask does not count");
    app.edit(&[&a], vec![TaskEdit::Category(StatusCategory::Active)]);
    days_pass(&app, 2);
    app.edit(&[&a], vec![TaskEdit::Category(StatusCategory::Done)]);
    app.edit(&[&b], vec![TaskEdit::Category(StatusCategory::Active)]);
    // Neither of these changes the numbers.
    app.edit(&[&c], vec![TaskEdit::Priority(Priority::High), TaskEdit::After(None)]);
    days_pass(&app, 3);
    app.edit(&[&b], vec![TaskEdit::Category(StatusCategory::Cancelled)]);
    app.delete(ItemKind::Task, &c);

    let days = [(3, 1, 0), (3, 2, 1), (1, 1, 1)];
    assert_eq!(numbers(&app, ItemKind::List, &list), days);
    assert_eq!(numbers(&app, ItemKind::Folder, &folder), days);

    // What came from elsewhere counts from then on, and what left counts until then.
    days_pass(&app, 1);
    app.restore(ItemKind::Task, &c);
    app.edit(&[&a], vec![TaskEdit::List(other.clone())]);
    assert_eq!(numbers(&app, ItemKind::List, &list), [days[0], days[1], days[2], (1, 0, 0)]);
    assert_eq!(numbers(&app, ItemKind::List, &other), [(1, 1, 1)]);
}

#[test]
fn undo_and_redo_are_part_of_the_story() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "A");
    days_pass(&app, 1);
    app.edit(&[&task], vec![TaskEdit::Category(StatusCategory::Done)]);
    app.undo();
    assert_eq!(numbers(&app, ItemKind::List, &list), [(1, 0, 0), (1, 0, 0)]);
    app.redo();
    assert_eq!(numbers(&app, ItemKind::List, &list), [(1, 0, 0), (1, 1, 1)]);
}
