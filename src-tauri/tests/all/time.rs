//! Tracked time: one timer, entries added by hand, and what the totals say.

use workbench_lib::model::*;
use workbench_lib::service;

use crate::common::{App, edit, item};

impl App {
    fn start(&mut self, task: &str) -> Delta {
        self.act(Action::StartTimer { task_id: task.into() })
    }

    /// Moves the start of the timer back, as if it had run for so long.
    fn ran_for(&mut self, minutes: u32) {
        let id = self.structure().timer.unwrap().id;
        let started_at = self.ago(minutes);
        self.act(Action::EditTime { id, started_at, ended_at: None });
    }

    fn ago(&self, minutes: u32) -> String {
        let sql = "SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)";
        self.conn.query_row(sql, [format!("-{minutes} minutes")], |row| row.get(0)).unwrap()
    }

    fn tracked(&self, task: &str) -> u32 {
        (self.get(task).tracked_seconds + 30) / 60
    }

    fn time(&self, task: &str) -> Vec<TimeEntry> {
        service::task_detail(&self.conn, task).unwrap().time
    }
}

fn add(task: &str, from: &str, to: &str) -> Action {
    Action::AddTime { task_id: task.into(), started_at: from.into(), ended_at: to.into() }
}

#[test]
fn only_one_timer_runs_and_it_survives_a_restart() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (a, b) = (app.task(&list, "A"), app.task(&list, "B"));
    let delta = app.start(&a);
    assert_eq!(delta.structure.unwrap().timer.unwrap().task_id, a, "the UI hears of the timer");
    app.ran_for(90);
    let timer = app.structure().timer.unwrap();

    let mut app = app.reopen();
    assert_eq!(app.structure().timer, Some(timer.clone()), "the same start, so the time goes on");
    assert_eq!(app.start(&a).id, Some(timer.id), "it runs already");
    assert_eq!(app.count("time_entry"), 1);

    app.start(&b);
    assert_eq!(app.structure().timer.unwrap().task_id, b);
    assert_eq!(app.tracked(&a), 90);
    assert_eq!(app.get(&b).tracked_seconds, 0, "the timer that runs is not in the total");
    app.act(Action::StopTimer);
    assert_eq!(app.structure().timer, None);
    assert!(app.refused(Action::StopTimer).contains("No timer"));
}

#[test]
fn undo_goes_through_timers_one_step_at_a_time() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (a, b) = (app.task(&list, "A"), app.task(&list, "B"));
    app.start(&a);
    let first = app.structure().timer;
    app.start(&b);
    let second = app.structure().timer;
    let undone = app.undo().unwrap();
    assert_eq!(
        (undone.name.as_str(), undone.kind, undone.action),
        ("B", ItemKind::TimeEntry, LogAction::Create)
    );
    assert_eq!(app.structure().timer, first);
    app.redo().unwrap();
    assert_eq!(app.structure().timer, second);
}

#[test]
fn finishing_or_deleting_the_task_stops_its_timer() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (a, b) = (app.task(&list, "A"), app.task(&list, "B"));
    app.start(&a);
    app.edit(&[&b], vec![TaskEdit::Category(StatusCategory::Done)]);
    assert!(app.structure().timer.is_some(), "another task");
    let undone = {
        app.edit(&[&a], vec![TaskEdit::Category(StatusCategory::Done)]);
        assert_eq!(app.structure().timer, None);
        app.undo().unwrap()
    };
    assert_eq!((undone.name.as_str(), undone.kind), ("A", ItemKind::Task));
    assert!(app.structure().timer.is_some(), "Undo lets it go on");

    let delta = app.act(Action::Delete { items: vec![item(ItemKind::List, &list)] });
    assert_eq!(delta.structure.unwrap().timer, None);
    app.undo().unwrap();
    assert!(app.structure().timer.is_some());

    // On a finished task it can still be started, and other changes leave it alone.
    app.start(&b);
    app.edit(&[&b], vec![TaskEdit::Priority(Priority::Low)]);
    app.edit(&[&b], vec![TaskEdit::Category(StatusCategory::Done)]);
    assert_eq!(app.structure().timer.unwrap().task_id, b);
}

#[test]
fn time_added_by_hand_counts_and_can_be_changed_and_deleted() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "A");
    let id = app.act(add(&task, "2026-12-20T08:00:00Z", "2026-12-20T09:30:00.000Z")).id.unwrap();
    app.act(add(&task, "2026-12-21T10:00:00+02:00", "2026-12-21T08:20:00Z"));
    assert_eq!(app.tracked(&task), 110);
    assert_eq!(app.time(&task)[0].started_at, "2026-12-21T08:00:00.000Z", "newest first, and in UTC");
    app.act(Action::EditTime {
        id: id.clone(),
        started_at: "2026-12-20T08:00:00Z".into(),
        ended_at: Some("2026-12-20T08:10:00Z".into()),
    });
    assert_eq!(app.tracked(&task), 30);
    app.act(Action::Delete { items: vec![item(ItemKind::TimeEntry, &id)] });
    assert_eq!(app.tracked(&task), 20);
    let trash = service::trash(&app.conn).unwrap();
    assert!(trash[0].name.starts_with("10m on 2026-12-20"), "{}", trash[0].name);
    assert_eq!(trash[0].place, "A");
    app.restore(ItemKind::TimeEntry, &id);
    assert_eq!(app.tracked(&task), 30);
    app.delete(ItemKind::TimeEntry, &id);
    app.act(Action::EmptyTrash);
    assert_eq!((app.count("time_entry"), app.tracked(&task)), (1, 20));
}

#[test]
fn a_timer_from_trash_comes_back_stopped() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (a, b) = (app.task(&list, "A"), app.task(&list, "B"));
    app.start(&a);
    app.ran_for(30);
    let id = app.structure().timer.unwrap().id;
    app.delete(ItemKind::TimeEntry, &id);
    assert_eq!(app.structure().timer, None);
    app.start(&b);
    app.restore(ItemKind::TimeEntry, &id);
    assert_eq!(app.structure().timer.unwrap().task_id, b);
    assert_eq!(app.tracked(&a), 30);
}

#[test]
fn time_that_makes_no_sense_is_refused() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "A");
    let day = "2026-12-20T08:00:00Z";
    assert!(app.refused(add(&task, day, day)).contains("end after"));
    assert!(app.refused(add(&task, day, "2126-12-20T08:00:00Z")).contains("future"));
    app.refused(add(&task, "yesterday", day));
    app.refused(add("nothing", "2026-12-20T07:00:00Z", day));
    app.start(&task);
    let id = app.structure().timer.unwrap().id;
    let edit = |ended: Option<&str>, started: &str| Action::EditTime {
        id: id.clone(),
        started_at: started.into(),
        ended_at: ended.map(Into::into),
    };
    app.refused(edit(Some("2026-12-20T09:00:00Z"), day));
    assert!(app.refused(edit(None, "2126-12-20T08:00:00Z")).contains("future"));
    app.act(Action::StopTimer);
    app.refused(edit(None, day));
}

#[test]
fn a_span_of_time_has_every_entry_that_touches_it() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let (a, b) = (app.task(&list, "A"), app.task(&list, "B"));
    app.act(add(&a, "2026-12-19T22:00:00Z", "2026-12-20T01:00:00Z"));
    app.act(add(&a, "2026-12-20T10:00:00Z", "2026-12-20T11:00:00Z"));
    app.act(add(&b, "2026-12-20T12:00:00Z", "2026-12-20T13:00:00Z"));
    app.act(add(&a, "2026-12-21T00:00:00Z", "2026-12-21T01:00:00Z"));
    app.start(&a);
    let count = |app: &App| {
        service::time_between(&app.conn, "2026-12-20T00:00:00Z", "2026-12-21T00:00:00Z").unwrap().len()
    };
    assert_eq!(count(&app), 3);
    app.delete(ItemKind::Task, &b);
    assert_eq!(count(&app), 2);
    let all = service::time_between(&app.conn, "2026-01-01T00:00:00Z", "2126-01-01T00:00:00Z").unwrap();
    assert_eq!((all.len(), all[3].ended_at.as_ref()), (4, None), "the timer that runs counts too");
    app.attempt(edit(&[&a], vec![TaskEdit::Title("Other".into())])).unwrap();
}
