//! Tasks that come back. Which day is next has its own tests, next to the rule.

use rusqlite::Connection;
use workbench_lib::day::Day;
use workbench_lib::model::*;
use workbench_lib::service;

use crate::common::{App, edit, item};

const DAILY: RepeatRule = RepeatRule::Day { interval: 1 };

fn today() -> Day {
    let conn = Connection::open_in_memory().unwrap();
    let text: String = conn.query_row("SELECT date('now', 'localtime')", [], |row| row.get(0)).unwrap();
    Day::read(&text).unwrap()
}

/// The day so many days from today.
fn day(ahead: i64) -> String {
    Day(today().0 + ahead).to_string()
}

fn due(ahead: i64) -> TaskEdit {
    TaskEdit::Due(Some(day(ahead)))
}

fn repeat(rule: RepeatRule) -> TaskEdit {
    TaskEdit::Repeat(Some(rule))
}

fn category(category: StatusCategory) -> Vec<TaskEdit> {
    vec![TaskEdit::Category(category)]
}

impl App {
    fn finish(&mut self, task: &str) -> Delta {
        self.edit(&[task], category(StatusCategory::Done))
    }

    fn reopen_task(&mut self, task: &str) {
        self.edit(&[task], category(StatusCategory::NotStarted));
    }

    /// The open tasks called this.
    fn open(&self, title: &str) -> Vec<Task> {
        let done = self.status_id("Done", None);
        self.tasks().into_iter().filter(|t| t.title == title && t.status_id != done).collect()
    }

    fn only_open(&self, title: &str) -> Task {
        let mut found = self.open(title);
        assert_eq!(found.len(), 1, "{found:?}");
        found.remove(0)
    }
}

#[test]
fn finishing_makes_the_next_one_with_everything_but_what_was_done() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let effort = app.field(item(ItemKind::Space, &space), "Effort", FieldType::Select, &["Small"]);
    let small = app.structure().fields[0].options[0].id.clone();
    let choice = TaskEdit::Field { id: effort, value: Some(FieldValue::Choices(vec![small])) };
    let edits = vec![
        TaskEdit::Priority(Priority::High),
        TaskEdit::Start(Some(day(-1))),
        due(1),
        TaskEdit::DueTime(Some("18:00".into())),
        TaskEdit::Estimate(Some(20)),
        TaskEdit::Description("Not the cactus.".into()),
        TaskEdit::AddTag("home".into()),
        choice,
        repeat(RepeatRule::Day { interval: 3 }),
    ];
    let first = app.task_with(&list, "Water the plants", edits);
    app.task(&list, "Something else");
    for (text, done) in [("Balcony", true), ("Kitchen", false)] {
        let step =
            app.act(Action::AddChecklistItem { task_id: first.clone(), text: text.into() }).id.unwrap();
        app.act(Action::EditChecklistItem { id: step, text: text.into(), done });
    }
    let subtask = app.subtask(&first, "Fill the can");
    app.edit(&[&subtask], vec![due(0), TaskEdit::Category(StatusCategory::Done)]);

    let delta = app.finish(&first);
    let next = app.only_open("Water the plants");
    let old = app.get(&first);
    assert_eq!(next.start_date, Some(day(2)));
    assert_eq!((next.due_date.clone(), next.due_time.as_deref()), (Some(day(4)), Some("18:00")));
    assert_eq!(next.repeat, Some(Repeat { rule: RepeatRule::Day { interval: 3 }, date: day(4) }));
    assert_eq!((next.checklist_done, next.checklist_total), (0, 2));
    assert_eq!(
        (&next.tags, &next.fields, next.priority, next.estimate_minutes),
        (&old.tags, &old.fields, old.priority, old.estimate_minutes)
    );
    assert_eq!((next.tags.len(), next.fields.len()), (1, 1));
    assert_eq!(service::task_detail(&app.conn, &next.id).unwrap().description, "Not the cactus.");
    assert_eq!(
        app.titles()[..2],
        ["Water the plants", "Water the plants"],
        "it takes the place of the first"
    );
    let copied = app.only_open("Fill the can");
    assert_eq!((copied.parent_id, copied.due_date), (Some(next.id.clone()), Some(day(3))));
    assert_eq!(app.status_of(&copied.id), "To do");
    assert_eq!(app.status_of(&first), "Done");
    assert!(delta.tasks.contains(&next), "the UI hears of the new task");
}

#[test]
fn finishing_reopening_and_finishing_again_makes_no_second_one() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let first = app.task_with(&list, "Stretch", vec![due(0), repeat(DAILY)]);
    app.finish(&first);
    let next = app.only_open("Stretch").id;
    app.reopen_task(&first);
    app.finish(&first);
    assert_eq!(app.only_open("Stretch").id, next);

    // Also when the one after it is finished by then, and even in Trash.
    app.finish(&next);
    let third = app.only_open("Stretch").id;
    app.reopen_task(&first);
    app.finish(&first);
    assert_eq!(app.only_open("Stretch").id, third);
    app.delete(ItemKind::Task, &next);
    app.reopen_task(&first);
    app.finish(&first);
    assert_eq!(app.only_open("Stretch").id, third);

    // Going from one finished status to the same is not finishing.
    app.finish(&third);
    let last = app.only_open("Stretch").id;
    app.finish(&third);
    assert_eq!(app.only_open("Stretch").id, last);

    // I threw the next one away because this one was not done after all.
    app.reopen_task(&third);
    app.delete(ItemKind::Task, &last);
    app.finish(&third);
    assert_ne!(app.only_open("Stretch").id, last);
}

#[test]
fn missed_days_do_not_pile_up() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let daily = app.task_with(&list, "Daily", vec![due(-40), repeat(DAILY)]);
    app.finish(&daily);
    assert_eq!(app.only_open("Daily").due_date, Some(day(1)));
    let third = app.task_with(&list, "Third", vec![due(-4), repeat(RepeatRule::Day { interval: 3 })]);
    app.finish(&third);
    assert_eq!(app.only_open("Third").due_date, Some(day(2)), "it keeps its rhythm");
}

#[test]
fn a_date_that_was_moved_goes_back_to_the_rule() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let monthly = RepeatRule::Month { interval: 1, day: 31 };
    let edits = vec![TaskEdit::Due(Some("2099-01-31".into())), repeat(monthly.clone())];
    let first = app.task_with(&list, "Rent", edits);
    // Early this once. The 31st of the same month must not come again.
    app.edit(&[&first], vec![TaskEdit::Due(Some("2099-01-28".into()))]);
    app.finish(&first);
    let mut now = app.only_open("Rent");
    for expected in ["2099-02-28", "2099-03-31", "2099-04-30", "2099-05-31"] {
        assert_eq!(now.due_date.as_deref(), Some(expected));
        assert_eq!(now.repeat.as_ref().unwrap().rule, monthly);
        app.finish(&now.id);
        now = app.only_open("Rent");
    }
    // Later than the next day of the rule.
    app.edit(&[&now.id], vec![TaskEdit::Due(Some("2099-08-02".into()))]);
    app.finish(&now.id);
    assert_eq!(app.only_open("Rent").due_date.as_deref(), Some("2099-08-31"));
}

#[test]
fn a_rule_needs_a_date_and_brings_one() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "Stretch");
    app.edit(&[&task], vec![repeat(DAILY)]);
    assert_eq!(app.get(&task).due_date, Some(day(0)));
    app.edit(&[&task], vec![TaskEdit::Due(None)]);
    assert_eq!(app.get(&task).repeat, None);
    app.finish(&task);
    assert_eq!(app.open("Stretch"), []);

    let weekday = (today().weekday() as u8 + 2) % 7;
    let weekly =
        app.task_with(&list, "Bins", vec![repeat(RepeatRule::Week { interval: 1, days: vec![weekday] })]);
    let expected = Day(today().0 + 2);
    assert_eq!(app.get(&weekly).due_date, Some(expected.to_string()));
    app.edit(&[&weekly], vec![TaskEdit::Repeat(None)]);
    assert_eq!((app.get(&weekly).repeat, app.get(&weekly).due_date), (None, Some(expected.to_string())));
}

#[test]
fn rules_that_make_no_sense_are_refused() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task_with(&list, "Task", vec![due(0)]);
    let child = app.subtask(&task, "Part");
    let mut refuse = |id: &str, rule| app.refused(edit(&[id], vec![repeat(rule)]));
    for rule in [
        RepeatRule::Day { interval: 0 },
        RepeatRule::Day { interval: 1000 },
        RepeatRule::Week { interval: 1, days: vec![] },
        RepeatRule::Week { interval: 1, days: vec![7] },
        RepeatRule::Month { interval: 1, day: 0 },
        RepeatRule::Month { interval: 1, day: 32 },
        RepeatRule::Year { interval: 1, month: 2, day: 30 },
        RepeatRule::Year { interval: 1, month: 13, day: 1 },
    ] {
        refuse(&task, rule);
    }
    assert!(refuse(&child, DAILY).contains("with its task"));
    app.edit(&[&task], vec![repeat(RepeatRule::Year { interval: 1, month: 2, day: 29 })]);
}

#[test]
fn undo_takes_the_next_one_back_and_redo_brings_the_same_one() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let first = app.task_with(&list, "Stretch", vec![due(0), repeat(DAILY)]);
    app.act(Action::AddChecklistItem { task_id: first.clone(), text: "Neck".into() });
    let before = app.timeless();
    app.finish(&first);
    let after = app.timeless();
    let next = app.only_open("Stretch").id;

    let undone = app.undo().unwrap();
    assert_eq!((undone.name.as_str(), undone.action, undone.count), ("Stretch", LogAction::Update, 1));
    assert_eq!(app.timeless(), before);
    app.redo().unwrap();
    assert_eq!(app.timeless(), after);
    app.undo().unwrap();
    // After Undo it is as if it was never finished, so a new one is made.
    app.finish(&first);
    assert_ne!(app.only_open("Stretch").id, next);

    app.edit(&[&first], vec![TaskEdit::Repeat(None)]);
    app.undo().unwrap();
    app.reopen_task(&first);
    app.finish(&first);
    assert_eq!(app.open("Stretch").len(), 1, "Undo also remembers which one came next");
}

#[test]
fn several_at_once_and_one_made_already_done() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let a = app.task_with(&list, "A", vec![due(0), repeat(DAILY)]);
    let b = app.task_with(&list, "B", vec![due(0), repeat(DAILY)]);
    let plain = app.task_with(&list, "C", vec![due(0)]);
    app.edit(&[&a, &b, &plain, &a], category(StatusCategory::Done));
    assert_eq!((app.open("A").len(), app.open("B").len(), app.open("C").len()), (1, 1, 0));

    app.task_with(&list, "D", vec![due(0), repeat(DAILY), TaskEdit::Category(StatusCategory::Done)]);
    app.only_open("D");
    // Cancelling is the end of the row.
    let next = app.only_open("A").id;
    let own = item(ItemKind::Space, &app.structure().spaces[0].id);
    app.status(own, "Dropped", StatusCategory::Cancelled);
    app.edit(&[&next], category(StatusCategory::Cancelled));
    assert_eq!(app.open("A").len(), 1);
}

#[test]
fn it_is_still_there_after_a_restart_and_after_emptying_trash() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let first = app.task_with(&list, "Stretch", vec![due(0), repeat(DAILY)]);
    app.finish(&first);
    let next = app.only_open("Stretch").id;
    app.delete(ItemKind::Task, &next);
    app.act(Action::EmptyTrash);
    let mut app = app.reopen();
    app.reopen_task(&first);
    assert_eq!(app.get(&first).repeat.unwrap().rule, DAILY);
    app.finish(&first);
    app.only_open("Stretch");
}
