//! Tasks, subtasks, checklists, tags, dates and the order I drag them into.

use workbench_lib::model::*;
use workbench_lib::service;

use crate::common::{App, after, edit, item, subtask};

#[test]
fn a_new_task_with_everything_filled_in_is_one_entry_in_the_log() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let first = app.task(&list, "Water the plants");
    let before = app.count("activity") as usize;
    let edits = vec![
        TaskEdit::Priority(Priority::Urgent),
        TaskEdit::Category(StatusCategory::Active),
        TaskEdit::Start(Some("2026-12-22".into())),
        TaskEdit::Due(Some("2026-12-25".into())),
        TaskEdit::DueTime(Some("17:30".into())),
        TaskEdit::Estimate(Some(90)),
        TaskEdit::Description("Use the *good* soil.".into()),
        TaskEdit::After(None),
    ];
    let create =
        Action::CreateTask {
            list_id: list.clone(), parent_id: None, title: "  ปลูก \n ต้นไม้ ".into(), edits
        };
    let delta = app.act(create);
    let id = delta.id.clone().unwrap();
    assert_eq!(app.log(before), ["task create"]);
    let logged: String = app
        .conn
        .query_row("SELECT json_extract(after, '$.priority') FROM activity WHERE entity_id = ?", [&id], |r| {
            r.get(0)
        })
        .unwrap();
    assert_eq!(logged, "urgent", "the entry shows the task the way it ended up");

    let task = app.get(&id);
    assert_eq!((&delta.tasks, delta.structure, delta.reload), (&vec![task.clone()], None, false));
    assert_eq!((task.title.as_str(), task.priority, &task.list_id), ("ปลูก ต้นไม้", Priority::Urgent, &list));
    assert_eq!(app.status_of(&id), "In progress");
    assert_eq!(task.start_date.as_deref(), Some("2026-12-22"));
    assert_eq!((task.due_date.as_deref(), task.due_time.as_deref()), (Some("2026-12-25"), Some("17:30")));
    assert_eq!(task.estimate_minutes, Some(90));
    assert_eq!(service::task_detail(&app.conn, &id).unwrap().description, "Use the *good* soil.");
    assert_eq!(app.tasks().iter().map(|t| &t.id).collect::<Vec<_>>(), [&id, &first]);
}

#[test]
fn a_task_needs_a_title_and_a_list_that_is_here() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let create = |list: &str, title: &str| Action::CreateTask {
        list_id: list.into(),
        parent_id: None,
        title: title.into(),
        edits: vec![],
    };
    app.refused(create(&list, " "));
    app.refused(create(&list, &"ก".repeat(501)));
    app.refused(create("nowhere", "Lost"));
    app.delete(ItemKind::List, &list);
    app.refused(create(&list, "Lost"));
    assert_eq!(app.count("task"), 0);
}

#[test]
fn many_tasks_change_together_or_not_at_all() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let ids: Vec<String> = ["One", "Two", "Three"].map(|title| app.task(&list, title)).into();
    let all: Vec<&str> = ids.iter().map(String::as_str).collect();

    let edits = vec![TaskEdit::Priority(Priority::High), TaskEdit::AddTag("ux".into())];
    let delta = app.edit(&all, edits);
    assert_eq!(delta.tasks.len(), 3);
    assert!(app.tasks().iter().all(|t| t.priority == Priority::High && t.tags.len() == 1));
    let undone = app.undo().unwrap();
    assert_eq!((undone.kind, undone.action, undone.count), (ItemKind::Task, LogAction::Update, 3));
    assert!(app.tasks().iter().all(|t| t.priority == Priority::None && t.tags.is_empty()));

    app.edit(&[&ids[2]], vec![TaskEdit::Start(Some("2026-12-31".into()))]);
    let reason = app.refused(edit(&all, vec![TaskEdit::Due(Some("2026-12-25".into()))]));
    assert!(reason.contains("“Three”"), "{reason}");
    assert!(app.tasks().iter().all(|t| t.due_date.is_none()));
}

#[test]
fn an_edit_that_changes_nothing_is_not_logged() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task_with(&list, "Prune", vec![TaskEdit::AddTag("ux".into())]);
    let entries = app.count("activity");
    let same = vec![TaskEdit::Title("Prune".into()), TaskEdit::AddTag("UX".into()), TaskEdit::After(None)];
    app.edit(&[&task], same);
    assert_eq!(app.count("activity"), entries);
}

#[test]
fn dates_and_times_must_fit_together() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "Prune");
    let (start, due) =
        (|day: &str| TaskEdit::Start(Some(day.into())), |day: &str| TaskEdit::Due(Some(day.into())));
    let time = |time: &str| TaskEdit::DueTime(Some(time.into()));
    for bad in [due("2026-02-29"), start("soon"), time("25:00"), time("17:00")] {
        app.refused(edit(&[&task], vec![bad]));
    }
    app.edit(&[&task], vec![start("2026-12-20"), due("2026-12-20"), time("09:00")]);
    app.refused(edit(&[&task], vec![start("2026-12-21")]));
    app.refused(edit(&[&task], vec![due("2026-12-19")]));
    app.edit(&[&task], vec![start("2027-01-02"), due("2027-01-05")]);
    assert_eq!(app.get(&task).due_time.as_deref(), Some("09:00"), "moving the day keeps the time");
    app.edit(&[&task], vec![TaskEdit::Due(None)]);
    assert_eq!((app.get(&task).due_date, app.get(&task).due_time), (None, None));
}

#[test]
fn a_task_goes_to_another_list_with_its_subtasks_and_a_status_that_exists_there() {
    let mut app = App::new();
    let (_, garden) = app.one_list();
    let work = app.space("Work");
    let clients = app.list(&work, None, "Clients");
    app.act(Action::SetOwnStatuses { list_id: clients.clone(), own: true });
    let task = app.task_with(&garden, "Prune", vec![TaskEdit::Category(StatusCategory::Done)]);
    let (open, deleted) = (app.subtask(&task, "Buy shears"), app.subtask(&task, "Old idea"));
    app.delete(ItemKind::Task, &deleted);

    // The status is given first, but it belongs to the list that comes after it.
    let review = app.status_id("Review", Some(&clients));
    let delta = app.edit(&[&task], vec![TaskEdit::Status(review.clone()), TaskEdit::List(clients.clone())]);
    assert_eq!(delta.tasks.len(), 2);
    assert_eq!((app.get(&task).list_id, app.get(&task).status_id), (clients.clone(), review));
    assert_eq!(app.get(&open).status_id, app.status_id("To do", Some(&clients)));
    app.restore(ItemKind::Task, &deleted);
    assert_eq!(app.get(&deleted).list_id, clients);

    // A subtask that leaves stands alone. Moving it to where it is changes nothing.
    app.edit(&[&open], vec![TaskEdit::List(clients)]);
    assert_eq!(app.get(&open).parent_id, Some(task));
    app.edit(&[&open], vec![TaskEdit::List(garden.clone())]);
    assert_eq!((app.get(&open).parent_id, app.get(&open).list_id), (None, garden));
}

#[test]
fn subtasks_go_one_level_deep_and_are_always_in_the_list_of_their_task() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "Prune");
    let child = app.subtask(&task, "Buy shears");
    assert_eq!((app.get(&child).parent_id, app.get(&child).list_id), (Some(task), list));
    assert!(app.refused(subtask(&child, "Deeper")).contains("subtasks of its own"));
}

#[test]
fn dragged_tasks_stay_where_they_were_put_after_a_restart() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let ids: Vec<String> = ["A", "B", "C", "D", "E"].map(|title| app.task(&list, title)).into();
    app.edit(&[&ids[4]], after(&ids[0]));
    assert_eq!(app.titles(), ["A", "E", "B", "C", "D"]);
    app.edit(&[&ids[3]], vec![TaskEdit::After(None)]);
    assert_eq!(app.titles(), ["D", "A", "E", "B", "C"]);
    app.edit(&[&ids[1], &ids[3], &ids[0]], after(&ids[4]));
    assert_eq!(app.titles(), ["E", "B", "D", "A", "C"], "several keep the order they were given in");
    app.edit(&[&ids[2], &ids[1]], vec![TaskEdit::After(None)]);
    let mut app = app.reopen();
    assert_eq!(app.titles(), ["C", "B", "E", "D", "A"]);

    app.edit(&[&ids[0]], after(&ids[0]));
    app.edit(&[&ids[0]], after(&ids[3]));
    assert_eq!(app.titles(), ["C", "B", "E", "D", "A"]);
    app.refused(edit(&[&ids[0]], after("nothing")));
}

#[test]
fn a_dragged_task_never_lands_on_the_key_of_one_i_cannot_see() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let other = app.list(&space, None, "Kitchen");
    let first = app.task(&list, "First");
    let gone = app.task(&list, "Deleted");
    app.task(&other, "In another list");
    let last = app.task(&list, "Last");
    app.delete(ItemKind::Task, &gone);
    let mut moved = Vec::new();
    for i in 0..60 {
        // Again and again into the same place, from both sides.
        let task = app.task(&list, &format!("Task {i}"));
        let anchor = if i % 2 == 0 { &first } else { &last };
        app.edit(&[&task], after(anchor));
        moved.push(task);
    }
    app.restore(ItemKind::Task, &gone);
    let keys: Vec<String> = app.tasks().into_iter().map(|t| t.sort_key).collect();
    assert!(keys.windows(2).all(|pair| pair[0] < pair[1]), "every key is different: {keys:?}");
    assert_eq!(app.titles()[..3], ["First", "Task 58", "Task 56"]);
}

#[test]
fn tags_are_found_by_name_whatever_the_case() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (one, two) = (app.task(&list, "One"), app.task(&list, "Two"));
    app.edit(&[&one], vec![TaskEdit::AddTag("#Home".into())]);
    app.edit(&[&two], vec![TaskEdit::AddTag("home".into()), TaskEdit::AddTag(" side  project ".into())]);
    let tags = app.structure().tags;
    assert_eq!(tags.iter().map(|t| t.name.as_str()).collect::<Vec<_>>(), ["Home", "side-project"]);
    assert_eq!(app.get(&two).tags, [tags[0].id.clone(), tags[1].id.clone()]);
    app.refused(edit(&[&one], vec![TaskEdit::AddTag(" # ".into())]));

    let rename = |name: &str| Action::Rename { item: item(ItemKind::Tag, &tags[1].id), name: name.into() };
    assert!(app.refused(rename("HOME")).contains("already"));
    app.act(rename("Side-Project"));
    assert!(app.act(rename("An early name")).reload, "the tags on every task are sorted by name");
    assert_eq!(app.get(&two).tags, [tags[1].id.clone(), tags[0].id.clone()]);
    app.edit(&[&two], vec![TaskEdit::RemoveTag(tags[0].id.clone())]);
    assert_eq!(app.get(&two).tags, [tags[1].id.clone()]);
}

#[test]
fn a_tag_made_while_tagging_goes_away_with_the_same_undo() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "One");
    app.edit(&[&task], vec![TaskEdit::AddTag("ux".into())]);
    let undone = app.undo().unwrap();
    assert_eq!((undone.kind, undone.name.as_str()), (ItemKind::Task, "One"));
    assert_eq!((app.structure().tags.len(), app.get(&task).tags.len()), (0, 0));
    app.redo();
    assert_eq!(app.get(&task).tags, [app.structure().tags[0].id.clone()]);

    // A deleted tag leaves every task, and its name is free until it comes back.
    let tag = app.structure().tags[0].id.clone();
    assert!(app.delete(ItemKind::Tag, &tag).reload);
    assert!(app.get(&task).tags.is_empty());
    app.edit(&[&task], vec![TaskEdit::AddTag("ux".into())]);
    let reason = app.refused(Action::Restore { items: vec![item(ItemKind::Tag, &tag)] });
    assert!(reason.contains("already"), "{reason}");
}

#[test]
fn a_checklist_is_counted_on_its_task() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "Prune");
    let steps: Vec<String> = ["Buy shears", "ลับคม", "Cut"]
        .map(|text| {
            app.act(Action::AddChecklistItem { task_id: task.clone(), text: text.into() }).id.unwrap()
        })
        .into();
    let counts = |app: &App| (app.get(&task).checklist_done, app.get(&task).checklist_total);
    let tick = Action::EditChecklistItem { id: steps[1].clone(), text: "Sharpen".into(), done: true };
    let delta = app.act(tick);
    assert_eq!((delta.tasks[0].checklist_done, delta.tasks[0].checklist_total), (1, 3));
    app.act(Action::Place { item: item(ItemKind::ChecklistItem, &steps[2]), after: None });
    let shown = |app: &App| -> Vec<(String, bool)> {
        let detail = service::task_detail(&app.conn, &task).unwrap();
        detail.checklist.into_iter().map(|step| (step.text, step.done)).collect()
    };
    let step = |text: &str, done| (text.to_string(), done);
    assert_eq!(shown(&app), [step("Cut", false), step("Buy shears", false), step("Sharpen", true)]);

    app.delete(ItemKind::ChecklistItem, &steps[1]);
    assert_eq!(counts(&app), (0, 2));
    assert_eq!(app.undo().unwrap().name, "Sharpen");
    assert_eq!(counts(&app), (1, 3));
    app.refused(Action::AddChecklistItem { task_id: task.clone(), text: "".into() });
}

#[test]
fn latest_changes_say_what_happened_and_skip_dragging_and_what_was_undone() {
    let mut app = App::new();
    let (space, _) = app.one_list();
    let folder = app.folder(&space, "Side projects");
    let list = app.list(&space, Some(&folder), "ProjTracker");
    let (one, two) = (app.task(&list, "One"), app.task(&list, "Two"));
    app.edit(&[&two], vec![TaskEdit::After(None)]);
    app.edit(&[&one], vec![TaskEdit::Category(StatusCategory::Done)]);
    app.edit(&[&two], vec![TaskEdit::Priority(Priority::Low)]);
    app.undo();
    app.delete(ItemKind::Task, &two);

    let of = |kind, id: &str| service::changes(&app.conn, &item(kind, id)).unwrap();
    let lines = of(ItemKind::List, &list);
    let short: Vec<_> = lines.iter().map(|l| (l.title.as_str(), l.action, l.status.as_ref())).collect();
    let done = NewStatus { name: "Done".into(), category: StatusCategory::Done };
    assert_eq!(
        short,
        [
            ("Two", LogAction::Delete, None),
            ("One", LogAction::Update, Some(&done)),
            ("Two", LogAction::Create, None),
            ("One", LogAction::Create, None),
        ]
    );
    assert!(lines.iter().all(|line| !line.by_ai));
    assert_eq!(of(ItemKind::Folder, &folder), lines);

    // One bulk edit is several lines, and each has an id of its own.
    let more: Vec<String> = (0..12).map(|i| app.task(&list, &format!("Task {i}"))).collect();
    app.edit(&more.iter().map(String::as_str).collect::<Vec<_>>(), vec![TaskEdit::Priority(Priority::High)]);
    let lines = service::changes(&app.conn, &item(ItemKind::List, &list)).unwrap();
    let ids: std::collections::BTreeSet<_> = lines.iter().map(|line| &line.id).collect();
    assert_eq!((lines.len(), ids.len()), (10, 10));
}

#[test]
fn a_subtask_that_moves_along_with_its_task_stays_its_subtask() {
    let mut app = App::new();
    let (space, garden) = app.one_list();
    let (kitchen, bath) = (app.list(&space, None, "Kitchen"), app.list(&space, None, "Bath"));
    let task = app.task(&garden, "Prune");
    let child = app.subtask(&task, "Buy shears");
    app.edit(&[&child, &task], vec![TaskEdit::List(kitchen)]);
    assert_eq!(app.get(&child).parent_id.as_ref(), Some(&task));
    app.edit(&[&task, &child], vec![TaskEdit::List(bath.clone())]);
    assert_eq!((app.get(&child).parent_id, app.get(&child).list_id), (Some(task), bath));
}

#[test]
fn tasks_that_move_together_keep_their_length_and_the_time_between_them() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let ids = ["Both dates", "Due only", "Start only", "No date"].map(|title| app.task(&list, title));
    let day = |day: &str| Some(day.to_string());
    let set = |app: &mut App, id: &str, start, due| {
        app.edit(&[id], vec![TaskEdit::Start(start), TaskEdit::Due(due)])
    };
    set(&mut app, &ids[0], day("2026-12-28"), day("2026-12-30"));
    set(&mut app, &ids[1], None, day("2028-02-28"));
    set(&mut app, &ids[2], day("2026-12-31"), None);
    let dates = |app: &App| {
        ids.clone().map(|id| {
            let task = app.get(&id);
            (task.start_date, task.due_date)
        })
    };
    let before = dates(&app);
    let all: Vec<&str> = ids.iter().map(String::as_str).collect();

    app.edit(&all, vec![TaskEdit::Shift(2)]);
    let moved = [
        (day("2026-12-30"), day("2027-01-01")),
        (None, day("2028-03-01")),
        (day("2027-01-02"), None),
        (None, None),
    ];
    assert_eq!(dates(&app), moved);
    app.undo();
    assert_eq!(dates(&app), before, "one step");

    let too_far = Action::EditTasks { ids: vec![ids[0].clone()], edits: vec![TaskEdit::Shift(i32::MAX)] };
    app.refused(too_far);
    assert_eq!(dates(&app), before);
}
