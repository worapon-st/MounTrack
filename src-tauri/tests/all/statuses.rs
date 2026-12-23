//! Statuses of a space, and lists that have their own.

use workbench_lib::model::*;

use crate::common::{App, edit, item};

fn names(app: &App, list: Option<&str>) -> Vec<String> {
    let all = app.structure().statuses;
    all.into_iter().filter(|s| s.list_id.as_deref() == list).map(|s| s.name).collect()
}

#[test]
fn every_space_has_its_own_statuses() {
    let mut app = App::new();
    let (home, work) = (app.space("Home"), app.space("Work"));
    let waiting = app.status(item(ItemKind::Space, &work), "Waiting", StatusCategory::Active);
    let todo = app.structure().statuses.into_iter().find(|s| s.space_id == work).unwrap().id;
    app.act(Action::Place { item: item(ItemKind::Status, &waiting), after: Some(todo) });
    app.act(Action::Rename { item: item(ItemKind::Status, &waiting), name: "Blocked".into() });
    app.act(Action::SetStatusCategory { id: waiting, category: StatusCategory::Cancelled });

    let of = |space: &str| -> Vec<(String, StatusCategory)> {
        let all = app.structure().statuses;
        all.into_iter().filter(|s| s.space_id == space).map(|s| (s.name, s.category)).collect()
    };
    assert_eq!(of(&home).len(), 4);
    assert_eq!(of(&work)[1], ("Blocked".into(), StatusCategory::Cancelled));
}

#[test]
fn a_list_takes_its_own_statuses_and_gives_them_back() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let owner = item(ItemKind::List, &list);
    let create = |name: &str| Action::CreateStatus {
        owner: owner.clone(),
        name: name.into(),
        category: StatusCategory::Active,
    };
    assert!(app.refused(create("Growing")).contains("its own first"));

    let review = app.status_id("Review", None);
    let task = app.task_with(&list, "Prune", vec![TaskEdit::Status(review.clone())]);
    let trashed = app.task_with(&list, "Old", vec![TaskEdit::Status(review.clone())]);
    app.delete(ItemKind::Task, &trashed);
    app.act(Action::SetOwnStatuses { list_id: list.clone(), own: true });
    assert_eq!(names(&app, Some(&list)), names(&app, None), "a copy, so nothing looks different");
    assert_eq!(app.get(&task).status_id, app.status_id("Review", Some(&list)));

    let growing = app.act(create("Growing")).id.unwrap();
    app.edit(&[&task], vec![TaskEdit::Status(growing)]);
    assert_eq!(app.status_of(&task), "Growing");
    app.act(Action::SetOwnStatuses { list_id: list.clone(), own: false });
    assert_eq!(names(&app, Some(&list)), [""; 0]);
    assert_eq!(app.status_of(&task), "In progress", "the nearest: the first active one");
    app.restore(ItemKind::Task, &trashed);
    assert_eq!(app.get(&trashed).status_id, review, "a task in Trash was moved along both times");

    app.undo();
    app.undo();
    assert_eq!(app.status_of(&task), "Growing");
}

#[test]
fn a_deleted_status_hands_its_tasks_to_another_also_those_in_trash() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let (todo, review) = (app.status_id("To do", None), app.status_id("Review", None));
    let in_review = vec![TaskEdit::Status(review.clone())];
    let task = app.task_with(&list, "Prune", in_review.clone());
    let trashed = app.task_with(&list, "Old", in_review);
    app.delete(ItemKind::Task, &trashed);

    app.refused(Action::Delete { items: vec![item(ItemKind::Status, &review)] });
    app.refused(Action::DeleteStatus { id: review.clone(), replacement: review.clone() });
    let other = app.space("Work");
    let elsewhere = app.structure().statuses.into_iter().find(|s| s.space_id == other).unwrap().id;
    app.refused(Action::DeleteStatus { id: review.clone(), replacement: elsewhere });

    let delta = app.act(Action::DeleteStatus { id: review.clone(), replacement: todo });
    assert_eq!(delta.tasks.iter().map(|t| &t.id).collect::<Vec<_>>(), [&task]);
    assert!(!delta.reload, "the changed tasks are in the answer already");
    assert_eq!(app.status_of(&task), "To do");
    app.restore(ItemKind::Task, &trashed);
    assert_eq!(app.status_of(&trashed), "To do");
    app.act(Action::EmptyTrash);
    assert_eq!(app.count("status WHERE name = 'Review'"), 1, "only the other space still has one");
    assert_eq!(app.structure().statuses.iter().filter(|s| s.space_id == space).count(), 3);
}

#[test]
fn undoing_a_deleted_status_names_it_and_gives_its_tasks_back() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (todo, review) = (app.status_id("To do", None), app.status_id("Review", None));
    let task = app.task_with(&list, "Prune", vec![TaskEdit::Status(review.clone())]);
    app.act(Action::DeleteStatus { id: review, replacement: todo });
    let undone = app.undo().unwrap();
    assert_eq!(
        (undone.kind, undone.action, undone.name.as_str()),
        (ItemKind::Status, LogAction::Delete, "Review")
    );
    assert_eq!(app.status_of(&task), "Review");
}

#[test]
fn a_category_picks_the_first_fitting_status_and_leaves_a_fitting_one_alone() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let review = app.status_id("Review", None);
    let reviewed = app.task_with(&list, "Prune", vec![TaskEdit::Status(review)]);
    let new = app.task(&list, "Water");
    assert_eq!(app.status_of(&new), "To do");

    app.edit(&[&reviewed, &new], vec![TaskEdit::Category(StatusCategory::Active)]);
    assert_eq!((app.status_of(&reviewed), app.status_of(&new)), ("Review".into(), "In progress".into()));

    let cancel = || vec![TaskEdit::Category(StatusCategory::Cancelled)];
    let reason = app.refused(edit(&[&new], cancel()));
    assert!(reason.contains("Garden") && reason.contains("cancelled"), "{reason}");
    app.status(item(ItemKind::Space, &space), "Dropped", StatusCategory::Cancelled);
    app.edit(&[&new], cancel());
    assert_eq!(app.status_of(&new), "Dropped");
}

#[test]
fn a_status_of_another_space_becomes_the_nearest_one_here() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let work = app.space("Work");
    let there = app.status(item(ItemKind::Space, &work), "Shipped", StatusCategory::Done);
    let task = app.task_with(&list, "Prune", vec![TaskEdit::Status(there)]);
    assert_eq!(app.status_of(&task), "Done");
    app.refused(edit(&[&task], vec![TaskEdit::Status("nothing".into())]));
}
