//! Undo and Redo, one step at a time.

use workbench_lib::model::*;

use crate::common::App;

fn title(name: &str) -> Vec<TaskEdit> {
    vec![TaskEdit::Title(name.into())]
}

#[test]
fn steps_go_back_and_forth_in_order() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "One");
    app.edit(&[&task], title("Two"));
    app.edit(&[&task], title("Three"));

    let now = |app: &App| app.titles().join(" ");
    app.undo();
    assert_eq!(now(&app), "Two");
    app.undo();
    assert_eq!(now(&app), "One");
    app.redo();
    assert_eq!(now(&app), "Two");
    app.redo();
    assert_eq!(now(&app), "Three");
    assert!(app.redo().is_none());

    // Back and forth over the same step, and then further back.
    app.undo();
    app.redo();
    app.undo();
    app.undo();
    assert_eq!(now(&app), "One");
    app.undo();
    assert_eq!(now(&app), "");
    for expected in ["One", "Two", "Three"] {
        app.redo();
        assert_eq!(now(&app), expected);
    }
}

#[test]
fn a_new_change_after_an_undo_ends_redo() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "One");
    app.edit(&[&task], title("Two"));
    app.edit(&[&task], title("Three"));
    app.undo();
    app.edit(&[&task], title("Other"));
    assert!(app.redo().is_none());
    assert_eq!(app.titles(), ["Other"]);
    app.undo();
    assert_eq!(app.titles(), ["Two"]);
    app.undo();
    assert_eq!(app.titles(), ["One"]);
}

#[test]
fn every_kind_of_change_comes_back_and_says_what_it_was() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (one, two) = (app.task(&list, "One"), app.task(&list, "Two"));
    let mut check = |action: LogAction, name: &str, redone_as: &str, change: &mut dyn FnMut(&mut App)| {
        let state = |app: &App| {
            (
                app.structure(),
                app.titles(),
                app.tasks().iter().map(|t| t.sort_key.clone()).collect::<Vec<_>>(),
            )
        };
        let before = state(&app);
        change(&mut app);
        let after = state(&app);
        assert_ne!(before, after);
        let undone = app.undo().unwrap();
        assert_eq!((undone.action, undone.name.as_str(), undone.count), (action, name, 1));
        assert_eq!(state(&app), before);
        let redone = app.redo().unwrap();
        assert_eq!((redone.action, redone.name.as_str()), (action, redone_as));
        assert_eq!(state(&app), after);
        let again = app.undo().unwrap();
        assert_eq!((again.action, again.name.as_str(), again.count), (action, name, 1));
    };
    check(LogAction::Create, "Three", "Three", &mut |app| drop(app.task(&list, "Three")));
    check(LogAction::Update, "One", "New", &mut |app| drop(app.edit(&[&one], title("New"))));
    check(LogAction::Update, "Two", "Two", &mut |app| drop(app.edit(&[&two], vec![TaskEdit::After(None)])));
    check(LogAction::Delete, "Two", "Two", &mut |app| drop(app.delete(ItemKind::Task, &two)));
    check(LogAction::Delete, "Garden", "Garden", &mut |app| drop(app.delete(ItemKind::List, &list)));
    check(LogAction::Create, "Home", "Home", &mut |app| drop(app.space("Home")));
}

#[test]
fn a_restore_is_undone_too() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "One");
    app.delete(ItemKind::Task, &task);
    app.restore(ItemKind::Task, &task);
    let undone = app.undo().unwrap();
    assert_eq!((undone.action, undone.delta.removed), (LogAction::Restore, vec![task.clone()]));
    let undone = app.undo().unwrap();
    assert_eq!((undone.action, undone.delta.tasks.len()), (LogAction::Delete, 1));
    assert_eq!(app.titles(), ["One"]);
}

#[test]
fn undo_survives_a_restart_and_ends_at_the_beginning() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    app.task(&list, "One");
    let mut app = app.reopen();
    assert_eq!(app.undo().unwrap().name, "One");
    let mut app = app.reopen();
    assert_eq!(app.redo().unwrap().name, "One");
    for name in ["One", "Garden", "Personal"] {
        assert_eq!(app.undo().unwrap().name, name);
    }
    assert!(app.undo().is_none());
    assert!(app.structure().spaces.is_empty());
}
