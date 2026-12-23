//! Deleting hides, restoring brings back, and only Empty Trash removes.

use workbench_lib::error::ErrorKind;
use workbench_lib::model::*;
use workbench_lib::service;

use crate::common::{App, edit, item};

/// Personal > Side projects > ProjTracker > Prune > Buy shears, with a second list and task.
fn nested(app: &mut App) -> [String; 5] {
    let space = app.space("Personal");
    let folder = app.folder(&space, "Side projects");
    let list = app.list(&space, Some(&folder), "ProjTracker");
    let task = app.task(&list, "Prune");
    let child = app.subtask(&task, "Buy shears");
    [space, folder, list, task, child]
}

#[test]
fn deleting_a_place_hides_everything_in_it_and_restoring_brings_it_back() {
    let mut app = App::new();
    let [space, folder, list, ..] = nested(&mut app);
    let before = (app.structure(), app.tasks());
    for (kind, id) in [(ItemKind::Space, space), (ItemKind::Folder, folder), (ItemKind::List, list)] {
        let entries = app.count("activity");
        let delta = app.delete(kind, &id);
        assert!(delta.reload && delta.structure.is_some());
        assert_eq!(app.count("activity"), entries + 1, "one entry, whatever is inside");
        assert!(app.tasks().is_empty() && app.structure().lists.is_empty());
        app.restore(kind, &id);
        assert_eq!((app.structure(), app.tasks()), before);
    }
}

#[test]
fn deleting_a_task_takes_its_subtasks_out_of_view() {
    let mut app = App::new();
    let [.., task, child] = nested(&mut app);
    let delta = app.delete(ItemKind::Task, &task);
    let mut removed = delta.removed.clone();
    removed.sort();
    assert_eq!((removed, delta.tasks.len(), delta.reload), (vec![task.clone(), child.clone()], 0, false));
    app.refused(edit(&[&task], vec![TaskEdit::Priority(Priority::High)]));
    app.refused(edit(&[&child], vec![TaskEdit::Priority(Priority::High)]));
    app.refused(Action::Delete { items: vec![item(ItemKind::Task, &task)] });
    assert_eq!(app.restore(ItemKind::Task, &task).tasks.len(), 2);
    assert_eq!(app.titles(), ["Prune", "Buy shears"]);
}

#[test]
fn restoring_something_also_restores_the_places_above_it() {
    let mut app = App::new();
    let [space, folder, list, task, child] = nested(&mut app);
    let before = (app.structure(), app.timeless());
    app.delete(ItemKind::Task, &child);
    app.delete(ItemKind::Task, &task);
    app.delete(ItemKind::List, &list);
    app.refused(Action::Delete { items: vec![item(ItemKind::Task, &task)] });
    app.delete(ItemKind::Folder, &folder);
    app.delete(ItemKind::Space, &space);

    let names: Vec<_> = service::trash(&app.conn).unwrap().into_iter().map(|t| (t.name, t.place)).collect();
    let entry = |name: &str, place: &str| (name.to_string(), place.to_string());
    assert_eq!(
        names,
        [
            entry("Personal", ""),
            entry("Side projects", "Personal"),
            entry("ProjTracker", "Personal / Side projects"),
            entry("Prune", "Personal / ProjTracker"),
            entry("Buy shears", "Personal / ProjTracker / Prune"),
        ],
        "newest first, each with where it was"
    );
    let delta = app.restore(ItemKind::Task, &child);
    assert!(delta.reload);
    assert_eq!((app.structure(), app.timeless()), before);
    assert_eq!(service::trash(&app.conn).unwrap(), []);
    app.undo();
    assert_eq!(service::trash(&app.conn).unwrap().len(), 5, "one step for all of it");
}

#[test]
fn everything_i_can_delete_shows_in_trash_and_comes_back() {
    let mut app = App::new();
    let [space, _, list, task, _] = nested(&mut app);
    app.edit(&[&task], vec![TaskEdit::AddTag("ux".into())]);
    app.act(Action::AddChecklistItem { task_id: task, text: "Sharpen".into() });
    app.field(item(ItemKind::Space, &space), "Size", FieldType::Select, &["Low"]);
    app.field(item(ItemKind::List, &list), "Soil", FieldType::Text, &[]);
    let scope = item(ItemKind::List, &list);
    app.act(Action::AddResource { item: scope.clone(), name: "Shop".into(), url: "example.com".into() });
    let config = ViewConfig { filters: vec![], sort: None, group: None, show: vec![] };
    app.act(Action::CreateView { scope, layout: Layout::List, name: "Mine".into(), config });
    let before = (app.structure(), app.timeless());

    let of = |sql: &str| -> String { app.conn.query_row(sql, [], |row| row.get(0)).unwrap() };
    let items = vec![
        item(ItemKind::ChecklistItem, &of("SELECT id FROM checklist_item")),
        item(ItemKind::Tag, &of("SELECT id FROM tag")),
        item(ItemKind::FieldOption, &of("SELECT id FROM field_option")),
        item(ItemKind::Field, &of("SELECT id FROM custom_field WHERE name = 'Soil'")),
        item(ItemKind::Resource, &of("SELECT id FROM resource")),
        item(ItemKind::View, &of("SELECT id FROM saved_view")),
    ];
    app.act(Action::Delete { items: items.clone() });
    let mut found: Vec<_> =
        service::trash(&app.conn).unwrap().into_iter().map(|t| (t.name, t.place)).collect();
    found.sort();
    let entry = |name: &str, place: &str| (name.to_string(), place.to_string());
    assert_eq!(
        found,
        [
            entry("Low", "Size"),
            entry("Mine", "ProjTracker"),
            entry("Sharpen", "Prune"),
            entry("Shop", "ProjTracker"),
            entry("Soil", "Personal / ProjTracker"),
            entry("ux", ""),
        ]
    );
    app.act(Action::Restore { items });
    assert_eq!((app.structure(), app.timeless()), before);
}

#[test]
fn emptying_removes_rows_what_was_in_them_and_their_history() {
    let mut app = App::new();
    let [space, _, list, task, _] = nested(&mut app);
    let kept = app.list(&space, None, "Kept");
    let kept_task = app.task(&kept, "Stays");
    let field = app.field(item(ItemKind::Space, &space), "Size", FieldType::Select, &["Low"]);
    let option = app.structure().fields[0].options[0].id.clone();
    let value = TaskEdit::Field { id: field, value: Some(FieldValue::Choices(vec![option])) };
    app.edit(&[&task, &kept_task], vec![value, TaskEdit::AddTag("ux".into())]);
    app.act(Action::AddChecklistItem { task_id: task.clone(), text: "Sharpen".into() });
    app.act(Action::SetOwnStatuses { list_id: list.clone(), own: true });
    let of_list = item(ItemKind::List, &list);
    app.act(Action::EditProject { item: of_list.clone(), edits: vec![ProjectEdit::AddTag("ux".into())] });
    app.act(Action::AddResource { item: of_list.clone(), name: "Shop".into(), url: "example.com".into() });
    let config = ViewConfig { filters: vec![], sort: None, group: None, show: vec![] };
    app.act(Action::SaveView { id: None, scope: of_list, layout: Layout::List, config });

    app.delete(ItemKind::List, &list);
    let shown = (app.structure(), app.tasks());
    app.act(Action::EmptyTrash);
    assert_eq!((app.structure(), app.tasks()), shown);
    let counts = ["list", "task", "checklist_item", "field_choice", "item_tag", "resource", "saved_view"]
        .map(|table| app.count(table));
    assert_eq!(counts, [1, 1, 0, 1, 1, 0, 0]);
    assert_eq!(app.count("status WHERE list_id IS NOT NULL"), 0);
    assert_eq!(app.count(&format!("activity WHERE entity_id IN ('{list}', '{task}')")), 0);
    assert_eq!(app.count("activity WHERE before LIKE '%Prune%' OR after LIKE '%Prune%'"), 0);
    assert_eq!(
        app.conn.query_row("PRAGMA foreign_key_check", [], |_| Ok(())).err(),
        Some(rusqlite::Error::QueryReturnedNoRows)
    );

    let error = service::undo(&mut app.conn).unwrap_err();
    assert_eq!(
        (error.kind, error.message.as_str()),
        (ErrorKind::Invalid, "Emptying the Trash cannot be undone.")
    );
    app.edit(&[&kept_task], vec![TaskEdit::Priority(Priority::Low)]);
    assert_eq!(app.undo().unwrap().name, "Stays", "what I do after it can be undone as always");
    assert!(service::undo(&mut app.conn).is_err());

    app.delete(ItemKind::Space, &space);
    app.act(Action::EmptyTrash);
    for table in ["space", "folder", "list", "status", "task", "custom_field", "field_option", "field_choice"]
    {
        assert_eq!(app.count(table), 0, "{table}");
    }
}

#[test]
fn emptying_a_trash_with_nothing_in_it_does_nothing() {
    let mut app = App::new();
    app.one_list();
    app.act(Action::EmptyTrash);
    assert_eq!(app.undo().unwrap().name, "Garden");
}

#[test]
fn a_task_and_its_subtask_are_deleted_and_restored_together() {
    let mut app = App::new();
    let [.., task, child] = nested(&mut app);
    let both = vec![item(ItemKind::Task, &task), item(ItemKind::Task, &child)];
    app.act(Action::Delete { items: both.clone() });
    assert_eq!(service::trash(&app.conn).unwrap().len(), 2);
    app.act(Action::Restore { items: both });
    assert_eq!(app.titles(), ["Prune", "Buy shears"]);
    app.undo();
    app.undo();
    assert_eq!(app.titles(), ["Prune", "Buy shears"]);
}
