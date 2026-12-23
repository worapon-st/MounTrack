//! A few hundred random things in a row, all taken back, and all done again.

use std::collections::BTreeMap;

use workbench_lib::model::*;

use crate::common::{App, item};

/// A small generator with a fixed start, so a failure happens again every time.
struct Dice(u64);

impl Dice {
    fn roll(&mut self, sides: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % sides.max(1) as u64) as usize
    }

    fn pick<'a, T>(&mut self, from: &'a [T]) -> Option<&'a T> {
        from.get(self.roll(from.len()))
    }

    fn maybe<T: Clone>(&mut self, from: &[T]) -> Option<T> {
        if self.roll(3) == 0 { None } else { self.pick(from).cloned() }
    }
}

const CATEGORIES: [StatusCategory; 4] =
    [StatusCategory::NotStarted, StatusCategory::Active, StatusCategory::Done, StatusCategory::Cancelled];
const PRIORITIES: [Priority; 5] =
    [Priority::Urgent, Priority::High, Priority::Normal, Priority::Low, Priority::None];
const TYPES: [FieldType; 7] = [
    FieldType::Text,
    FieldType::Number,
    FieldType::Select,
    FieldType::MultiSelect,
    FieldType::Date,
    FieldType::Checkbox,
    FieldType::Url,
];

fn day(dice: &mut Dice) -> Option<String> {
    (dice.roll(4) > 0).then(|| format!("2026-12-{:02}", 1 + dice.roll(28)))
}

fn value(dice: &mut Dice, field: &Field) -> Option<FieldValue> {
    let options: Vec<String> = field.options.iter().map(|o| o.id.clone()).collect();
    (dice.roll(5) > 0).then(|| match field.field_type {
        FieldType::Text => FieldValue::Text(format!("Text {}", dice.roll(9))),
        FieldType::Url => FieldValue::Text(format!("example.com/{}", dice.roll(9))),
        FieldType::Number => FieldValue::Number(dice.roll(100) as f64 / 4.0),
        FieldType::Date => FieldValue::Text(format!("2027-01-{:02}", 1 + dice.roll(28))),
        FieldType::Checkbox => FieldValue::Checkbox(dice.roll(2) == 0),
        FieldType::Select => FieldValue::Choices(dice.maybe(&options).into_iter().collect()),
        FieldType::MultiSelect => {
            FieldValue::Choices(options.into_iter().filter(|_| dice.roll(2) == 0).collect())
        }
    })
}

fn rule(dice: &mut Dice) -> RepeatRule {
    let interval = 1 + dice.roll(3) as u32;
    match dice.roll(4) {
        0 => RepeatRule::Day { interval },
        1 => RepeatRule::Week { interval, days: vec![dice.roll(7) as u8, dice.roll(7) as u8] },
        2 => RepeatRule::Month { interval, day: 1 + dice.roll(31) as u8 },
        _ => RepeatRule::Year { interval, month: 1 + dice.roll(12) as u8, day: 1 + dice.roll(28) as u8 },
    }
}

fn task_edit(dice: &mut Dice, tasks: &[Task], structure: &Structure) -> Option<TaskEdit> {
    let ids: Vec<String> = tasks.iter().map(|t| t.id.clone()).collect();
    Some(match dice.roll(20) {
        0 => TaskEdit::Title(format!("Title {}", dice.roll(999))),
        1 => TaskEdit::Description(format!("Text {}", dice.roll(999))),
        2 => TaskEdit::Status(dice.pick(&structure.statuses)?.id.clone()),
        3 => TaskEdit::Category(*dice.pick(&CATEGORIES)?),
        4 => TaskEdit::Priority(*dice.pick(&PRIORITIES)?),
        5 => TaskEdit::Start(day(dice)),
        6 => TaskEdit::Due(day(dice)),
        7 => TaskEdit::DueTime((dice.roll(2) == 0).then(|| format!("{:02}:15", dice.roll(24)))),
        8 => TaskEdit::Estimate((dice.roll(2) == 0).then(|| dice.roll(500) as u32)),
        9 => TaskEdit::AddTag(format!("Tag{}", dice.roll(8))),
        10 => TaskEdit::RemoveTag(dice.pick(&structure.tags)?.id.clone()),
        11 => TaskEdit::List(dice.pick(&structure.lists)?.id.clone()),
        12 => {
            let field = dice.pick(&structure.fields)?;
            TaskEdit::Field { id: field.id.clone(), value: value(dice, field) }
        }
        13 => TaskEdit::Repeat((dice.roll(4) > 0).then(|| rule(dice))),
        14 => TaskEdit::Category(StatusCategory::Done),
        15 => TaskEdit::Shift(dice.roll(41) as i32 - 20),
        16 | 17 => TaskEdit::AddBlocker(dice.pick(&ids)?.clone()),
        18 => {
            let task = dice.pick(tasks)?;
            TaskEdit::RemoveBlocker(dice.pick(&task.blocked_by)?.clone())
        }
        _ => TaskEdit::After(dice.maybe(&ids)),
    })
}

fn action(dice: &mut Dice, app: &App) -> Option<Action> {
    let structure = app.structure();
    let tasks = app.tasks();
    let n = dice.roll(999);
    let place = |dice: &mut Dice| -> Option<ItemRef> {
        Some(if dice.roll(2) == 0 {
            item(ItemKind::Space, &dice.pick(&structure.spaces)?.id)
        } else {
            item(ItemKind::List, &dice.pick(&structure.lists)?.id)
        })
    };
    let anything = |dice: &mut Dice| -> Option<ItemRef> {
        Some(match dice.roll(20) {
            0 => item(ItemKind::Space, &dice.pick(&structure.spaces)?.id),
            1 => item(ItemKind::Folder, &dice.pick(&structure.folders)?.id),
            2 | 3 => item(ItemKind::List, &dice.pick(&structure.lists)?.id),
            4 => item(ItemKind::Tag, &dice.pick(&structure.tags)?.id),
            5 => item(ItemKind::Field, &dice.pick(&structure.fields)?.id),
            6 => item(ItemKind::FieldOption, &dice.pick(&dice_options(&structure))?.clone()),
            12 => item(ItemKind::TimeEntry, &dice.pick(&entries(app))?.clone()),
            13 | 14 => item(ItemKind::Message, &dice.pick(&ids(app, "message"))?.clone()),
            15 => item(ItemKind::Comment, &dice.pick(&ids(app, "comment"))?.clone()),
            7 => item(ItemKind::Resource, &dice.pick(&structure.resources)?.id),
            8 => item(ItemKind::Status, &dice.pick(&structure.statuses)?.id),
            9 => item(ItemKind::ChecklistItem, &dice.pick(&steps(app))?.clone()),
            10 | 11 => item(ItemKind::Doc, &dice.pick(&structure.docs)?.id),
            _ => item(ItemKind::Task, &dice.pick(&tasks)?.id),
        })
    };
    Some(match dice.roll(63) {
        60 | 61 => {
            Action::AddComment { task_id: dice.pick(&tasks)?.id.clone(), body: format!("Comment {n}") }
        }
        62 => Action::EditComment {
            id: dice.pick(&ids(app, "comment"))?.clone(),
            body: format!("Another comment {n}"),
        },
        0 => Action::CreateSpace { name: format!("Space {n}") },
        1 => Action::CreateFolder {
            space_id: dice.pick(&structure.spaces)?.id.clone(),
            name: format!("Folder {n}"),
        },
        2 | 3 => {
            let folder = dice.pick(&structure.folders).filter(|_| n.is_multiple_of(2));
            let space_id =
                folder.map(|f| &f.space_id).or(dice.pick(&structure.spaces).map(|s| &s.id))?.clone();
            Action::CreateList {
                space_id,
                folder_id: folder.map(|f| f.id.clone()),
                name: format!("List {n}"),
            }
        }
        4 => Action::MoveList {
            id: dice.pick(&structure.lists)?.id.clone(),
            space_id: dice.pick(&structure.spaces)?.id.clone(),
            folder_id: None,
        },
        5 => Action::SetOwnStatuses {
            list_id: dice.pick(&structure.lists)?.id.clone(),
            own: n.is_multiple_of(2),
        },
        6 => Action::CreateStatus {
            owner: place(dice)?,
            name: format!("Status {n}"),
            category: *dice.pick(&CATEGORIES)?,
        },
        7 => Action::DeleteStatus {
            id: dice.pick(&structure.statuses)?.id.clone(),
            replacement: dice.pick(&structure.statuses)?.id.clone(),
        },
        8 => Action::SetStatusCategory {
            id: dice.pick(&structure.statuses)?.id.clone(),
            category: *dice.pick(&CATEGORIES)?,
        },
        9 => Action::CreateField {
            owner: place(dice)?,
            name: format!("Field {n}"),
            field_type: *dice.pick(&TYPES)?,
            options: vec![],
        },
        10 => Action::CreateFieldOption {
            field_id: dice.pick(&structure.fields)?.id.clone(),
            name: format!("Option {n}"),
        },
        11 => Action::AddResource {
            item: item(ItemKind::List, &dice.pick(&structure.lists)?.id),
            name: format!("Link {n}"),
            url: "example.com".into(),
        },
        12 => Action::EditProject {
            item: item(ItemKind::List, &dice.pick(&structure.lists)?.id),
            edits: vec![
                ProjectEdit::Summary(format!("Summary {n}")),
                ProjectEdit::Priority(*dice.pick(&PRIORITIES)?),
                ProjectEdit::AddTag(format!("Tag{}", n % 8)),
            ],
        },
        13 => Action::Rename { item: anything(dice)?, name: format!("Name-{n}") },
        14 | 15 => {
            let moved = anything(dice)?;
            let after = Some(anything(dice)?).filter(|other| other.kind == moved.kind).map(|other| other.id);
            Action::Place { item: moved, after }
        }
        16..=18 => {
            Action::AddChecklistItem { task_id: dice.pick(&tasks)?.id.clone(), text: format!("Step {n}") }
        }
        19 => Action::EditChecklistItem {
            id: dice.pick(&steps(app))?.clone(),
            text: format!("Step {n}"),
            done: n.is_multiple_of(2),
        },
        20..=22 => Action::Delete { items: vec![anything(dice)?] },
        23 | 24 => {
            let trash = workbench_lib::service::trash(&app.conn).unwrap();
            Action::Restore { items: vec![dice.pick(&trash)?.item.clone()] }
        }
        40 | 41 => Action::CreateDoc {
            parent_id: dice.pick(&structure.docs).filter(|_| n.is_multiple_of(2)).map(|d| d.id.clone()),
            title: format!("Doc {n}"),
            body: format!("Text {n}, see [[task:{}|a task]]", dice.pick(&tasks)?.id),
        },
        42..=45 => {
            let docs: Vec<String> = structure.docs.iter().map(|d| d.id.clone()).collect();
            let edit = match dice.roll(6) {
                0 => DocEdit::Title(format!("Title {n}")),
                1 => DocEdit::Parent(dice.maybe(&docs)),
                2 => DocEdit::AddTag(format!("Tag{}", n % 8)),
                3 => DocEdit::RemoveTag(dice.pick(&structure.tags)?.id.clone()),
                _ => DocEdit::Body(format!("Text {n}")),
            };
            Action::EditDoc { id: dice.pick(&docs)?.clone(), edits: vec![edit] }
        }
        46..=49 => Action::StartTimer { task_id: dice.pick(&tasks)?.id.clone() },
        50 => Action::StopTimer,
        51 | 52 => Action::AddTime {
            task_id: dice.pick(&tasks)?.id.clone(),
            started_at: format!("2026-01-{:02}T08:00:00Z", 1 + n % 28),
            ended_at: format!("2026-01-{:02}T09:{:02}:00Z", 1 + n % 28, n % 60),
        },
        53 => {
            let id = dice.pick(&entries(app))?.clone();
            let runs = structure.timer.as_ref().is_some_and(|timer| timer.id == id);
            let ended_at = (!runs).then(|| format!("2026-01-29T09:{:02}:00Z", n % 60));
            Action::EditTime { id, started_at: "2026-01-29T08:00:00Z".into(), ended_at }
        }
        54 | 55 => Action::CreateMessage { body: format!("Note {n} #Tag{}", n % 8) },
        56 | 57 => Action::EditMessage {
            id: dice.pick(&ids(app, "message"))?.clone(),
            body: format!("Note {n} #Tag{} #Tag{}", n % 8, n % 5),
        },
        58 => Action::MessageToTask {
            id: dice.pick(&ids(app, "message"))?.clone(),
            list_id: dice.pick(&structure.lists)?.id.clone(),
            title: format!("From a note {n}"),
            edits: vec![TaskEdit::AddTag(format!("Tag{}", n % 8))],
        },
        59 => Action::MessageToDoc {
            id: dice.pick(&ids(app, "message"))?.clone(),
            doc_id: dice.pick(&structure.docs)?.id.clone(),
        },
        25..=29 => {
            let parent = dice.pick(&tasks).filter(|_| n.is_multiple_of(4));
            let edits = (0..dice.roll(4)).filter_map(|_| task_edit(dice, &tasks, &structure)).collect();
            Action::CreateTask {
                list_id: dice.pick(&structure.lists)?.id.clone(),
                parent_id: parent.map(|t| t.id.clone()),
                title: format!("Task {n}"),
                edits,
            }
        }
        _ => {
            let ids = (0..=dice.roll(4)).filter_map(|_| dice.pick(&tasks)).map(|t| t.id.clone()).collect();
            let edits = (0..=dice.roll(2)).filter_map(|_| task_edit(dice, &tasks, &structure)).collect();
            Action::EditTasks { ids, edits }
        }
    })
}

fn dice_options(structure: &Structure) -> Vec<String> {
    structure.fields.iter().flat_map(|f| f.options.iter().map(|o| o.id.clone())).collect()
}

fn steps(app: &App) -> Vec<String> {
    ids(app, "checklist_item")
}

fn entries(app: &App) -> Vec<String> {
    ids(app, "time_entry")
}

fn ids(app: &App, table: &str) -> Vec<String> {
    let mut query =
        app.conn.prepare(&format!("SELECT id FROM {table} WHERE deleted_at IS NULL ORDER BY id")).unwrap();
    query.query_map([], |row| row.get(0)).unwrap().map(Result::unwrap).collect()
}

/// Every row of every table with my data, by table and key. Rows in Trash count too,
/// but not when they went there, and not when a row was last changed.
fn dump(app: &App) -> BTreeMap<String, String> {
    let tables = [
        ("space", "id"),
        ("folder", "id"),
        ("list", "id"),
        ("status", "id"),
        ("task", "id"),
        ("checklist_item", "id"),
        ("time_entry", "id"),
        ("tag", "id"),
        ("custom_field", "id"),
        ("field_option", "id"),
        ("resource", "id"),
        ("doc", "id"),
        ("message", "id"),
        ("comment", "id"),
        ("link", "source_id || target_id"),
        ("search", "(SELECT kind || id FROM search_item WHERE number = search.rowid)"),
        ("item_tag", "item_id || tag_id"),
        ("field_value", "task_id || field_id"),
        ("field_choice", "task_id || option_id"),
        ("recurrence", "task_id"),
        ("dependency", "blocked_id || blocker_id"),
    ];
    let mut rows = BTreeMap::new();
    for (table, key) in tables {
        let mut query = app.conn.prepare(&format!("SELECT {key}, * FROM {table}")).unwrap();
        let names: Vec<String> = query.column_names().skip(1).map(String::from).collect();
        let mut found = query.query([]).unwrap();
        while let Some(row) = found.next().unwrap() {
            let cells: Vec<String> = names
                .iter()
                .enumerate()
                .filter(|(_, name)| *name != "updated_at")
                .map(|(i, name)| {
                    let cell: rusqlite::types::Value = row.get(i + 1).unwrap();
                    match name.as_str() {
                        "deleted_at" => format!("trashed: {}", cell != rusqlite::types::Value::Null),
                        _ => format!("{name}: {cell:?}"),
                    }
                })
                .collect();
            rows.insert(format!("{table} {}", row.get::<_, String>(0).unwrap()), cells.join(", "));
        }
    }
    for task in app.tasks() {
        let told: Vec<Happened> = workbench_lib::service::timeline(&app.conn, &task.id)
            .unwrap()
            .into_iter()
            .map(|line| line.what)
            .collect();
        rows.insert(format!("timeline {}", task.id), format!("{told:?}"));
    }
    rows
}

#[test]
fn hundreds_of_random_changes_are_undone_to_the_start_and_redone_to_the_end() {
    let mut app = App::new();
    app.one_list();
    let start = dump(&app);
    let mut dice = Dice(0x2026_1223);
    let mut states = Vec::new();
    let mut screen = Screen { structure: app.structure(), tasks: app.tasks() };
    let (mut done, mut refused) = (0, 0);
    while done < 300 {
        let Some(action) = action(&mut dice, &app) else { continue };
        let entries = app.count("activity");
        match app.attempt(action.clone()) {
            Err(error) => {
                assert_eq!(
                    error.kind,
                    workbench_lib::error::ErrorKind::Invalid,
                    "{action:?}: {}",
                    error.message
                );
                assert_eq!(app.count("activity"), entries);
                refused += 1;
            }
            // Writing that goes on is the same step, now with other text.
            Ok(delta) if app.count("activity") <= entries => {
                screen.show(delta, &app, &action);
                states.truncate(states.len() + app.count("activity") as usize - entries as usize);
                done = states.len();
                if let Some(last) = states.last_mut() {
                    *last = dump(&app);
                }
            }
            Ok(delta) => {
                screen.show(delta, &app, &action);
                every_task_has_a_status_of_its_list(&app, &action);
                the_log_knows_how_far_every_list_is(&app, &action);
                states.push(dump(&app));
                done += 1;
            }
        }
    }
    assert!(refused < 300, "too few of the random changes make sense: {refused} were refused");
    assert_eq!(
        app.conn.query_row("PRAGMA foreign_key_check", [], |_| Ok(())).err(),
        Some(rusqlite::Error::QueryReturnedNoRows)
    );

    for (step, state) in states.iter().enumerate().rev().skip(1) {
        let undone = app.undo().unwrap();
        screen.show(undone.delta, &app, &step);
        same(&dump(&app), state, &format!("undo back to step {step}"));
    }
    app.undo().unwrap();
    same(&dump(&app), &start, "undo back to the start");
    screen = Screen { structure: app.structure(), tasks: app.tasks() };
    for (step, state) in states.iter().enumerate() {
        let redone = app.redo().unwrap();
        screen.show(redone.delta, &app, &step);
        same(&dump(&app), state, &format!("redo up to step {step}"));
    }
    assert!(app.redo().is_none());
    assert_eq!(&dump(&app), states.last().unwrap());
}

/// What the UI holds. It only hears of changes, and must end up with what a fresh start loads.
struct Screen {
    structure: Structure,
    tasks: Vec<Task>,
}

impl Screen {
    fn show(&mut self, delta: Delta, app: &App, after: &dyn std::fmt::Debug) {
        if let Some(structure) = delta.structure {
            self.structure = structure;
        }
        assert_eq!(self.structure, app.structure(), "after {after:?}");
        let changed = |task: &Task| delta.tasks.iter().any(|t| t.id == task.id);
        self.tasks.retain(|task| !changed(task) && !delta.removed.contains(&task.id));
        self.tasks.extend(delta.tasks.iter().cloned());
        let mut loaded = app.tasks();
        if delta.reload {
            self.tasks = loaded;
            return;
        }
        self.tasks.sort_by(|a, b| a.id.cmp(&b.id));
        loaded.sort_by(|a, b| a.id.cmp(&b.id));
        assert_eq!(self.tasks, loaded, "after {after:?}");
    }
}

/// Undo leaves what was made since in Trash, so those rows may be extra.
fn same(now: &BTreeMap<String, String>, then: &BTreeMap<String, String>, when: &str) {
    for (key, row) in then {
        assert_eq!(now.get(key), Some(row), "{key} after {when}");
    }
    for (key, row) in now {
        let known = then.contains_key(key);
        let link = ["item_tag", "dependency", "field_value", "field_choice", "recurrence", "link", "search"]
            .iter()
            .any(|table| key.starts_with(table));
        assert!(
            known || link || row.contains("trashed: true"),
            "{key} should be in Trash after {when}: {row}"
        );
    }
}

fn the_log_knows_how_far_every_list_is(app: &App, action: &Action) {
    let (structure, tasks) = (app.structure(), app.tasks());
    for list in &structure.lists {
        let item = ItemRef { kind: ItemKind::List, id: list.id.clone() };
        let days = workbench_lib::service::progress(&app.conn, &item).unwrap();
        let count = |categories: &[StatusCategory]| {
            let counts = |task: &&Task| {
                let status = structure.statuses.iter().find(|status| status.id == task.status_id).unwrap();
                task.list_id == list.id && task.parent_id.is_none() && categories.contains(&status.category)
            };
            tasks.iter().filter(counts).count() as i32
        };
        use StatusCategory::{Active, Done, NotStarted};
        let now = (count(&[NotStarted, Active, Done]), count(&[Active, Done]), count(&[Done]));
        let last = days.last().map(|day| (day.scope, day.started, day.completed)).unwrap_or_default();
        assert_eq!(last, now, "“{}” after {action:?}", list.name);
    }
}

fn every_task_has_a_status_of_its_list(app: &App, action: &Action) {
    let structure = app.structure();
    for task in app.tasks() {
        let list = structure.lists.iter().find(|l| l.id == task.list_id).unwrap();
        let own = structure.statuses.iter().any(|s| s.list_id.as_ref() == Some(&list.id));
        let status = structure.statuses.iter().find(|s| s.id == task.status_id);
        let fits = status.is_some_and(|s| match &s.list_id {
            Some(of) => *of == list.id,
            None => !own && s.space_id == list.space_id,
        });
        assert!(fits, "“{}” has a status its list does not have, after {action:?}", task.title);
    }
}
