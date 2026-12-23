//! Spaces, folders and lists.

use workbench_lib::error::ErrorKind;
use workbench_lib::model::*;
use workbench_lib::service::{self, Actor};

use crate::common::{App, item};

#[test]
fn places_survive_closing_and_reopening_in_order() {
    let mut app = App::new();
    let space = app.space("Personal");
    app.space("งานบ้าน");
    let folder = app.folder(&space, "Side projects");
    for name in ["ProjTracker", "Electronics bench"] {
        app.list(&space, Some(&folder), name);
    }
    app.list(&space, None, "Reading list");
    let before = app.structure();
    let after = app.reopen().structure();
    assert_eq!(after, before);
    assert_eq!(after.spaces.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Personal", "งานบ้าน"]);
    let lists: Vec<_> = after.lists.iter().map(|l| (l.name.as_str(), l.folder_id.is_some())).collect();
    assert_eq!(lists, [("ProjTracker", true), ("Electronics bench", true), ("Reading list", false)]);
}

#[test]
fn creating_a_space_records_who_did_it_and_what_was_made() {
    let mut app = App::new();
    let made =
        service::apply(&mut app.conn, Actor::Ai, &Action::CreateSpace { name: "Research".into() }).unwrap();
    let (actor, action, id, name): (String, String, String, String) = app
        .conn
        .query_row(
            "SELECT actor, action, entity_id, json_extract(after, '$.name') FROM activity WHERE entity = 'space'",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .unwrap();
    assert_eq!(
        (actor.as_str(), action.as_str(), Some(id), name.as_str()),
        ("ai", "create", made.id, "Research")
    );
}

#[test]
fn a_refused_name_writes_nothing() {
    let mut app = App::new();
    for name in ["", "   \n\t", &"ก".repeat(201)] {
        app.refused(Action::CreateSpace { name: name.into() });
    }
    assert_eq!((app.count("space"), app.count("status"), app.count("activity")), (0, 0, 0));
}

#[test]
fn a_name_is_measured_in_characters_and_loses_extra_spaces() {
    let mut app = App::new();
    app.space(&"ก".repeat(200));
    app.space("  Side \n projects ");
    assert_eq!(app.structure().spaces[1].name, "Side projects");
}

#[test]
fn a_failure_halfway_leaves_no_trace() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "Water the plants");
    let before = (app.tasks(), app.structure(), app.count("activity"));
    app.conn
        .execute_batch(
            "CREATE TRIGGER fail BEFORE INSERT ON activity WHEN NEW.entity = 'task'
             BEGIN SELECT RAISE(ABORT, 'disk full'); END;",
        )
        .unwrap();
    // The tag is made and logged before the task's own entry fails.
    let edits = vec![TaskEdit::Priority(Priority::High), TaskEdit::AddTag("new".into())];
    let action = Action::EditTasks { ids: vec![task], edits };
    assert_eq!(app.attempt(action).unwrap_err().kind, ErrorKind::Storage);
    let another =
        Action::CreateTask { list_id: list, parent_id: None, title: "Another".into(), edits: vec![] };
    assert_eq!(app.attempt(another).unwrap_err().kind, ErrorKind::Storage);
    assert_eq!((app.tasks(), app.structure(), app.count("activity")), before);
}

#[test]
fn places_are_renamed_and_put_in_another_order() {
    let mut app = App::new();
    let space = app.space("Personal");
    let ids: Vec<String> = ["One", "Two", "Three"].map(|name| app.list(&space, None, name)).into();
    let names = |app: &App| app.structure().lists.into_iter().map(|l| l.name).collect::<Vec<_>>();

    let list = |i: usize| item(ItemKind::List, &ids[i]);
    app.act(Action::Place { item: list(2), after: Some(ids[0].clone()) });
    assert_eq!(names(&app), ["One", "Three", "Two"]);
    app.act(Action::Place { item: list(1), after: None });
    assert_eq!(names(&app), ["Two", "One", "Three"]);
    app.act(Action::Rename { item: list(1), name: "  Second ".into() });
    assert_eq!(names(&app.reopen()), ["Second", "One", "Three"]);
}

#[test]
fn a_folder_of_another_space_is_refused() {
    let mut app = App::new();
    let (home, work) = (app.space("Home"), app.space("Work"));
    let folder = app.folder(&work, "Clients");
    let list = app.list(&home, None, "Garden");
    let folder_id = Some(folder);
    app.refused(Action::CreateList {
        space_id: home.clone(),
        folder_id: folder_id.clone(),
        name: "Lost".into(),
    });
    app.refused(Action::MoveList { id: list, space_id: home, folder_id });
}

#[test]
fn a_list_moves_to_another_space_with_its_tasks_fields_and_statuses() {
    let mut app = App::new();
    let (home, work) = (app.space("Home"), app.space("Work"));
    let folder = app.folder(&work, "Clients");
    let list = app.list(&home, None, "Garden");
    let review = app.status_id("Review", None);
    let task = app.task_with(&list, "Prune", vec![TaskEdit::Status(review)]);
    let field = app.field(item(ItemKind::List, &list), "Cost", FieldType::Number, &[]);
    let value = TaskEdit::Field { id: field, value: Some(FieldValue::Number(5.0)) };
    app.edit(&[&task], vec![value.clone()]);

    let action = |space: &str, folder: Option<&str>| Action::MoveList {
        id: list.clone(),
        space_id: space.into(),
        folder_id: folder.map(Into::into),
    };
    let delta = app.act(action(&work, Some(&folder)));
    assert_eq!(delta.tasks.len(), 1);
    let structure = app.structure();
    let status = structure.statuses.iter().find(|s| s.id == app.get(&task).status_id).unwrap();
    assert_eq!(
        (status.name.as_str(), &status.space_id),
        ("Review", &work),
        "the same status of the other space"
    );
    assert_eq!(structure.lists[0].folder_id, Some(folder));
    assert_eq!(structure.fields[0].space_id, work);
    app.edit(&[&task], vec![value]);

    // A list with its own statuses keeps them, wherever it goes.
    app.act(Action::SetOwnStatuses { list_id: list.clone(), own: true });
    app.act(action(&home, None));
    let structure = app.structure();
    assert!(structure.statuses.iter().filter(|s| s.list_id.is_some()).all(|s| s.space_id == home));
    assert_eq!(app.status_id("Review", Some(&list)), app.get(&task).status_id);

    app.undo();
    app.undo();
    app.undo();
    app.undo();
    assert_eq!(app.structure().lists[0].space_id, home);
    assert_eq!(app.status_of(&task), "Review");
}

#[test]
fn a_folder_or_list_describes_itself() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let folder = app.folder(&space, "Outside");
    let edits = vec![
        ProjectEdit::Summary("  A quiet \n place ".into()),
        ProjectEdit::Description("Line one\n\nLine two".into()),
        ProjectEdit::Status(Some(StatusCategory::Active)),
        ProjectEdit::Priority(Priority::High),
        ProjectEdit::Start(Some("2026-12-14".into())),
        ProjectEdit::Due(Some("2027-01-03".into())),
        ProjectEdit::AddTag("plants".into()),
    ];
    for of in [item(ItemKind::List, &list), item(ItemKind::Folder, &folder)] {
        app.act(Action::EditProject { item: of, edits: edits.clone() });
    }
    let structure = app.structure();
    let tag = structure.tags[0].id.clone();
    let expected = Project {
        summary: "A quiet place".into(),
        description: "Line one\n\nLine two".into(),
        status: Some(StatusCategory::Active),
        priority: Priority::High,
        start_date: Some("2026-12-14".into()),
        due_date: Some("2027-01-03".into()),
        tags: vec![tag.clone()],
    };
    assert_eq!((&structure.lists[0].project, &structure.folders[0].project), (&expected, &expected));

    let on_list = |edits| Action::EditProject { item: item(ItemKind::List, &list), edits };
    assert!(
        app.refused(on_list(vec![ProjectEdit::Due(Some("2026-12-01".into()))]))
            .contains("after the due date")
    );
    app.refused(on_list(vec![ProjectEdit::Start(Some("2026-02-30".into()))]));
    app.refused(Action::EditProject { item: item(ItemKind::Space, &space), edits: vec![] });
    app.act(on_list(vec![ProjectEdit::RemoveTag(tag), ProjectEdit::Status(None), ProjectEdit::Start(None)]));
    let project = &app.structure().lists[0].project;
    assert_eq!((project.tags.len(), project.status, &project.start_date), (0, None, &None));
}

#[test]
fn links_are_kept_with_a_project_and_only_safe_ones() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let add = |name: &str, url: &str| Action::AddResource {
        item: item(ItemKind::List, &list),
        name: name.into(),
        url: url.into(),
    };
    app.act(add("Seed shop", "example.com/seeds"));
    let unnamed = app.act(add(" ", "https://example.com/a")).id.unwrap();
    let links = app.structure().resources;
    assert_eq!((links[0].name.as_str(), links[0].url.as_str()), ("Seed shop", "https://example.com/seeds"));
    assert_eq!(links[1].name, "https://example.com/a");
    app.refused(add("Bad", "javascript:alert(1)"));
    app.refused(add("Bad", "C:\\Windows\\notepad.exe"));

    app.act(Action::Rename { item: item(ItemKind::Resource, &unnamed), name: "Notes".into() });
    app.delete(ItemKind::Resource, &links[0].id);
    assert_eq!(app.structure().resources.iter().map(|r| r.name.as_str()).collect::<Vec<_>>(), ["Notes"]);
    app.delete(ItemKind::Space, &space);
    assert_eq!(app.structure().resources, []);
}

#[test]
fn views_belong_to_a_place_and_changing_a_filter_is_not_a_step_for_undo() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let scope = item(ItemKind::List, &list);
    let config = |group: &str| ViewConfig {
        filters: vec![Filter { by: "priority".into(), test: FilterTest::Is, values: vec!["high".into()] }],
        sort: Some(Sort { by: "due".into(), descending: true }),
        group: Some(group.into()),
        show: vec!["due".into(), "tags".into()],
    };
    let save = |id: Option<String>, group: &str| Action::SaveView {
        id,
        scope: scope.clone(),
        layout: Layout::Board,
        config: config(group),
    };
    let entries = app.count("activity");
    app.act(save(None, "status"));
    let delta = app.act(save(None, "priority"));
    assert_eq!(delta.structure.unwrap().views.len(), 1, "each place has one first board");
    assert_eq!(app.count("activity"), entries);

    let layout = Layout::Board;
    let named =
        Action::CreateView { scope: scope.clone(), layout, name: "Urgent".into(), config: config("status") };
    let urgent = app.act(named).id.unwrap();
    app.act(save(Some(urgent.clone()), "due"));
    let views = app.structure().views;
    let shown: Vec<_> =
        views.iter().map(|v| (v.name.as_deref(), v.config.group.as_deref().unwrap())).collect();
    assert_eq!(shown, [(None, "priority"), (Some("Urgent"), "due")]);
    app.refused(Action::Delete { items: vec![item(ItemKind::View, &views[0].id)] });
    app.delete(ItemKind::View, &urgent);
    assert_eq!(app.structure().views.len(), 1);
    assert_eq!(app.undo().unwrap().name, "Urgent");
    assert_eq!(app.structure().views, views);

    app.conn
        .execute("UPDATE saved_view SET config = '{\"from\":\"the future\"}' WHERE id = ?", [urgent])
        .unwrap();
    assert_eq!(app.structure().views.len(), 1, "a view that cannot be read is skipped");
}
