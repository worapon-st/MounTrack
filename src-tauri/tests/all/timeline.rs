//! The activity of a task: comments and changes in one list, in the order they happened.

use std::path::Path;

use workbench_lib::export;
use workbench_lib::model::*;
use workbench_lib::service::{self, Actor};

use crate::common::{App, item};

impl App {
    fn comment(&mut self, task: &str, body: &str) -> String {
        self.act(Action::AddComment { task_id: task.into(), body: body.into() }).id.unwrap()
    }

    fn timeline(&self, task: &str) -> Vec<TimelineEntry> {
        service::timeline(&self.conn, task).unwrap()
    }

    /// Everything after “Created”.
    fn told(&self, task: &str) -> Vec<Happened> {
        let mut all = self.timeline(task).into_iter().map(|entry| entry.what);
        assert_eq!(all.next(), Some(Happened::Task { action: LogAction::Create }));
        all.collect()
    }
}

fn said(body: &str, edited: bool) -> Happened {
    Happened::Comment { body: body.into(), edited }
}

fn status(from: &str, to: &str, category: StatusCategory) -> Happened {
    Happened::Status { from: Some(from.into()), to: Some(to.into()), category: Some(category) }
}

#[test]
fn comments_and_changes_stand_in_the_order_they_happened() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task_with(&list, "Write migrations", vec![TaskEdit::AddTag("database".into())]);
    app.comment(&task, "  Use typed columns.\n");
    app.edit(&[&task], vec![TaskEdit::Category(StatusCategory::Active)]);
    app.comment(&task, "ทดสอบกับสำเนาก่อน");
    app.edit(&[&task], vec![TaskEdit::After(None)]);
    let done =
        Action::EditTasks { ids: vec![task.clone()], edits: vec![TaskEdit::Category(StatusCategory::Done)] };
    service::apply(&mut app.conn, Actor::Ai, &done).unwrap();

    let first =
        app.structure().statuses.into_iter().find(|s| s.category == StatusCategory::NotStarted).unwrap().name;
    let active =
        app.structure().statuses.into_iter().find(|s| s.category == StatusCategory::Active).unwrap().name;
    let last = app.status_of(&task);
    let expected = [
        said("Use typed columns.", false),
        status(&first, &active, StatusCategory::Active),
        said("ทดสอบกับสำเนาก่อน", false),
        status(&active, &last, StatusCategory::Done),
    ];
    assert_eq!(app.told(&task), expected, "dragging and the tags it was made with say nothing");
    let entries = app.timeline(&task);
    assert_eq!(
        entries.iter().map(|entry| entry.by_ai).collect::<Vec<_>>(),
        [false, false, false, false, true]
    );
    assert!(entries.is_sorted_by_key(|entry| entry.at.clone()));

    let app = app.reopen();
    assert_eq!(app.timeline(&task), entries);
}

#[test]
fn a_comment_stays_in_its_place_when_it_is_changed_and_leaves_when_it_is_deleted() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "A");
    let comment = app.comment(&task, "Frist");
    app.edit(&[&task], vec![TaskEdit::Priority(Priority::High)]);
    let high = Happened::Priority { from: Priority::None, to: Priority::High };

    let delta = app.act(Action::EditComment { id: comment.clone(), body: "First".into() });
    assert_eq!(delta.tasks.len(), 1, "the UI hears which task to show again");
    assert_eq!(app.told(&task), [said("First", true), high.clone()]);
    app.undo();
    assert_eq!(app.told(&task), [said("Frist", false), high.clone()]);

    app.delete(ItemKind::Comment, &comment);
    assert_eq!(app.told(&task), std::slice::from_ref(&high));
    let trash = service::trash(&app.conn).unwrap();
    assert_eq!((trash[0].name.as_str(), trash[0].place.as_str()), ("Frist", "A"));
    let undone = app.undo().unwrap();
    assert_eq!((undone.kind, undone.name.as_str()), (ItemKind::Comment, "Frist"));
    assert_eq!(app.told(&task), [said("Frist", false), high.clone()]);

    app.delete(ItemKind::Comment, &comment);
    app.act(Action::EmptyTrash);
    assert_eq!(app.told(&task), [high]);
    assert_eq!(app.count("activity WHERE entity = 'comment'"), 0);
}

#[test]
fn what_was_undone_never_happened_and_redo_brings_it_back() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "A");
    app.comment(&task, "One");
    app.edit(&[&task], vec![TaskEdit::Due(Some("2026-12-24".into()))]);
    let due = Happened::Due { from: None, to: Some("2026-12-24".into()) };
    app.undo();
    assert_eq!(app.told(&task), [said("One", false)]);
    app.undo();
    assert_eq!(app.told(&task), []);
    app.redo();
    app.redo();
    assert_eq!(app.told(&task), [said("One", false), due]);
}

#[test]
fn every_kind_of_change_is_told_with_names() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let other = app.list(&space, None, "Kitchen");
    let field = app.field(item(ItemKind::Space, &space), "Effort", FieldType::Select, &["Small", "Large"]);
    let large = app.structure().fields[0].options[1].id.clone();
    let blocker = app.task(&list, "Buy wood");
    let task = app.task(&list, "Shelf");
    let edits = vec![
        TaskEdit::Title("Shelves".into()),
        TaskEdit::Description("Two of them".into()),
        TaskEdit::Estimate(Some(90)),
        TaskEdit::AddTag("home".into()),
        TaskEdit::AddBlocker(blocker.clone()),
        TaskEdit::Field { id: field, value: Some(FieldValue::Choices(vec![large])) },
        TaskEdit::List(other),
    ];
    for edit in edits {
        app.edit(&[&task], vec![edit]);
    }
    let some = |text: &str| Some(text.to_string());
    assert_eq!(
        app.told(&task),
        [
            Happened::Title { from: "Shelf".into(), to: "Shelves".into() },
            Happened::Description,
            Happened::Estimate { from: None, to: Some(90) },
            Happened::Tag { name: some("home"), added: true },
            Happened::Blocker { title: some("Buy wood"), added: true },
            Happened::Field {
                name: some("Effort"),
                from: None,
                to: Some(FieldValue::Choices(vec!["Large".into()]))
            },
            Happened::List { from: some("Garden"), to: some("Kitchen") },
        ]
    );
}

#[test]
fn a_blocker_that_is_gone_for_good_has_no_name() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (task, blocker) = (app.task(&list, "A"), app.task(&list, "B"));
    app.edit(&[&task], vec![TaskEdit::AddBlocker(blocker.clone())]);
    app.delete(ItemKind::Task, &blocker);
    app.act(Action::EmptyTrash);
    assert!(app.told(&task).contains(&Happened::Blocker { title: None, added: true }));
}

#[test]
fn subtasks_the_checklist_and_time_are_part_of_it() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "A");
    let subtask = app.subtask(&task, "Part");
    app.edit(&[&subtask], vec![TaskEdit::Priority(Priority::High)]);
    app.edit(&[&subtask], vec![TaskEdit::Category(StatusCategory::Done)]);
    let step = app.act(Action::AddChecklistItem { task_id: task.clone(), text: "Step".into() }).id.unwrap();
    app.act(Action::EditChecklistItem { id: step.clone(), text: "Step".into(), done: true });
    app.act(Action::EditChecklistItem { id: step, text: "Step".into(), done: false });
    app.act(Action::StartTimer { task_id: task.clone() });
    app.act(Action::StopTimer);
    let (from, to) = ("2026-01-05T08:00:00Z", "2026-01-05T09:30:00Z");
    let added = Action::AddTime { task_id: task.clone(), started_at: from.into(), ended_at: to.into() };
    let entry = app.act(added).id.unwrap();
    app.act(Action::EditTime {
        id: entry,
        started_at: from.into(),
        ended_at: Some("2026-01-05T09:00:00Z".into()),
    });

    let (create, update) = (LogAction::Create, LogAction::Update);
    let part = |action, done| Happened::Subtask { title: "Part".into(), action, done };
    let step = |action, done| Happened::ChecklistItem { text: "Step".into(), action, done };
    assert_eq!(
        app.told(&task),
        [
            part(create, false),
            part(update, true),
            step(create, false),
            step(update, true),
            Happened::TimerStarted,
            Happened::TimerStopped { seconds: 0 },
            Happened::Time { action: create, seconds: 5400 },
            Happened::Time { action: update, seconds: 3600 },
        ]
    );
}

#[test]
fn the_next_of_a_repeating_task_starts_with_a_clean_page() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let rule = RepeatRule::Day { interval: 1 };
    let task = app.task_with(
        &list,
        "Water",
        vec![TaskEdit::Due(Some("2026-12-24".into())), TaskEdit::Repeat(Some(rule))],
    );
    app.subtask(&task, "Tomatoes");
    app.comment(&task, "Only for this one");
    app.edit(&[&task], vec![TaskEdit::Category(StatusCategory::Done)]);
    let next = app.tasks().into_iter().find(|other| other.title == "Water" && other.id != task).unwrap().id;
    assert_eq!(app.told(&next), []);
    assert_eq!(app.told(&task).len(), 3);
}

#[test]
fn a_comment_is_refused_when_it_is_empty_or_its_task_is_gone() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "A");
    app.refused(Action::AddComment { task_id: task.clone(), body: " \n".into() });
    let comment = app.comment(&task, "One");
    app.delete(ItemKind::Task, &task);
    app.refused(Action::AddComment { task_id: task.clone(), body: "Two".into() });
    app.refused(Action::EditComment { id: comment.clone(), body: "Two".into() });
    app.restore(ItemKind::Comment, &comment);
    assert!(app.told(&task).contains(&said("One", false)), "it comes back with the task it was in");
}

#[test]
fn a_comment_is_found_as_its_task_and_goes_along_in_the_export() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "Backups");
    app.comment(&task, "ซื้อฮาร์ดดิสก์สำรอง");
    app.comment(&task, "ฮาร์ดดิสก์ลูกใหม่");
    let hits = service::search(&app.conn, "ฮาร์ดดิสก์", 30).unwrap();
    assert_eq!(hits.len(), 1, "once, though two comments say it");
    assert_eq!((hits[0].item.clone(), hits[0].title.as_str()), (item(ItemKind::Task, &task), "Backups"));
    assert!(hits[0].text.contains("ฮาร์ดดิสก์"));

    app.delete(ItemKind::Task, &task);
    assert!(service::search(&app.conn, "ฮาร์ดดิสก์", 30).unwrap().is_empty());
    app.undo();

    let place = tempfile::tempdir().unwrap();
    let saved = export::save(export::read(&app.conn).unwrap(), place.path()).unwrap();
    let file = Path::new(&saved.folder).join("Tasks/Personal/Garden/Backups.md");
    let text = std::fs::read_to_string(file).unwrap();
    let (_, comments) = text.split_once("## Comments\n\n**").unwrap();
    assert!(comments.find("ซื้อฮาร์ดดิสก์สำรอง\n").unwrap() < comments.find("ฮาร์ดดิสก์ลูกใหม่\n").unwrap(), "{text}");
}
