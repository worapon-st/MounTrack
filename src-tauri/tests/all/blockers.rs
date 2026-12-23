//! Tasks that wait for other tasks.

use workbench_lib::model::*;

use crate::common::{App, edit};

fn wait(task: &str, blocker: &str) -> Action {
    edit(&[task], vec![TaskEdit::AddBlocker(blocker.into())])
}

/// Four tasks: A, B, C and D.
fn four() -> (App, String, [String; 4]) {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let ids = ["A", "B", "C", "D"].map(|title| app.task(&list, title));
    (app, list, ids)
}

#[test]
fn a_task_waits_for_others_and_undo_takes_that_back() {
    let (mut app, _, [a, b, c, _]) = four();
    let delta = app.act(wait(&c, &a));
    assert_eq!(delta.tasks[0].blocked_by, std::slice::from_ref(&a), "the UI hears of it");
    app.act(wait(&c, &b));
    app.act(wait(&c, &b));
    assert_eq!(app.get(&c).blocked_by, [a.clone(), b.clone()], "once is enough");
    app.edit(&[&c], vec![TaskEdit::RemoveBlocker(a.clone())]);
    assert_eq!(app.get(&c).blocked_by, std::slice::from_ref(&b));
    app.undo();
    assert_eq!(app.get(&c).blocked_by, [a.clone(), b]);
    app.undo();
    assert_eq!(app.get(&c).blocked_by, [a]);
    app.redo();
    assert_eq!(app.get(&c).blocked_by.len(), 2);
    assert_eq!(app.reopen().get(&c).blocked_by.len(), 2);
}

#[test]
fn a_circle_is_refused_and_the_message_says_why() {
    let (mut app, _, [a, b, c, d]) = four();
    assert_eq!(app.refused(wait(&a, &a)), "A task cannot wait for itself.");
    app.act(wait(&b, &a));
    let end = "The other way around too would go in a circle.";
    assert_eq!(app.refused(wait(&a, &b)), format!("“B” already waits for “A”. {end}"));
    app.act(wait(&c, &b));
    assert_eq!(app.refused(wait(&a, &c)), format!("“C” already waits for “A” through “B”. {end}"));
    app.act(wait(&d, &c));
    assert_eq!(app.refused(wait(&a, &d)), format!("“D” already waits for “A” through “C” and 1 more. {end}"));
    assert!(app.get(&a).blocked_by.is_empty(), "nothing of a refused change stays");
    // Two ways to the same task are no circle.
    app.act(wait(&d, &a));
}

#[test]
fn several_tasks_can_wait_for_one_but_not_for_themselves() {
    let (mut app, _, [a, b, c, _]) = four();
    app.edit(&[&b, &c], vec![TaskEdit::AddBlocker(a.clone())]);
    assert_eq!([&b, &c].map(|id| app.get(id).blocked_by.len()), [1, 1]);
    app.refused(edit(&[&b, &c], vec![TaskEdit::AddBlocker(b.clone())]));
    assert_eq!(app.get(&c).blocked_by, [a], "all or nothing");
}

#[test]
fn a_task_in_trash_still_counts_so_restoring_it_never_closes_a_circle() {
    let (mut app, _, [a, b, c, _]) = four();
    app.act(wait(&b, &a));
    app.act(wait(&c, &b));
    app.delete(ItemKind::Task, &b);
    let message = app.refused(wait(&a, &c));
    assert!(message.starts_with("“C” already waits for “A” through “B” in Trash."), "{message}");
    app.refused(wait(&a, &b));
    let delta = app.act(Action::EmptyTrash);
    assert!(delta.reload, "what waited for it changed too");
    assert!(app.get(&c).blocked_by.is_empty());
    app.act(wait(&a, &c));
}
