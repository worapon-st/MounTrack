//! Custom fields: every type, what fits it and what does not.

use workbench_lib::model::*;

use crate::common::{App, edit, item};

fn set(field: &str, value: FieldValue) -> Vec<TaskEdit> {
    vec![TaskEdit::Field { id: field.into(), value: Some(value) }]
}

fn text(value: &str) -> FieldValue {
    FieldValue::Text(value.into())
}

#[test]
fn every_type_keeps_what_fits_and_refuses_the_rest() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let task = app.task(&list, "Prune");
    let options: &[&str] = &["Low", "High"];
    let cases: [(FieldType, FieldValue, FieldValue, Vec<FieldValue>); 5] = [
        (FieldType::Text, text(" ใบ  หญ้า "), text("ใบ หญ้า"), vec![FieldValue::Number(1.0)]),
        (
            FieldType::Number,
            FieldValue::Number(-2.75),
            FieldValue::Number(-2.75),
            vec![text("12"), FieldValue::Number(f64::NAN), FieldValue::Checkbox(true)],
        ),
        (FieldType::Date, text("2028-02-29"), text("2028-02-29"), vec![text("2027-02-29"), text("soon")]),
        (FieldType::Checkbox, FieldValue::Checkbox(true), FieldValue::Checkbox(true), vec![text("yes")]),
        (FieldType::Url, text("example.com"), text("https://example.com"), vec![text("javascript:x")]),
    ];
    for (field_type, good, stored, bad) in cases {
        let field = app.field(item(ItemKind::Space, &space), "Field", field_type, &[]);
        let delta = app.edit(&[&task], set(&field, good));
        assert_eq!(delta.tasks[0].fields[&field], stored, "{field_type:?}");
        for value in bad {
            app.refused(edit(&[&task], set(&field, value)));
        }
        app.refused(edit(&[&task], set(&field, FieldValue::Choices(vec!["x".into()]))));
        assert_eq!(app.get(&task).fields[&field], stored);
    }

    let one = app.field(item(ItemKind::Space, &space), "Size", FieldType::Select, options);
    let many = app.field(item(ItemKind::Space, &space), "Sizes", FieldType::MultiSelect, options);
    let of = |app: &App, field: &str| -> Vec<String> {
        let fields = app.structure().fields;
        fields.into_iter().find(|f| f.id == field).unwrap().options.into_iter().map(|o| o.id).collect()
    };
    let (sizes, all) = (of(&app, &one), of(&app, &many));
    app.edit(&[&task], set(&one, FieldValue::Choices(vec![sizes[1].clone()])));
    app.refused(edit(&[&task], set(&one, FieldValue::Choices(sizes.clone()))));
    app.refused(edit(&[&task], set(&one, FieldValue::Choices(vec![all[0].clone()]))));
    app.refused(edit(&[&task], set(&many, text("Low"))));
    app.edit(&[&task], set(&many, FieldValue::Choices(vec![all[1].clone(), all[0].clone()])));
    let app = app.reopen();
    let saved = app.get(&task).fields;
    assert_eq!(saved.len(), 7);
    assert_eq!(saved[&one], FieldValue::Choices(vec![sizes[1].clone()]));
    assert_eq!(saved[&many], FieldValue::Choices(all), "in the order of the options");
}

#[test]
fn a_value_is_cleared_and_undone() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let owner = || item(ItemKind::Space, &space);
    let note = app.field(owner(), "Note", FieldType::Text, &[]);
    let size = app.field(owner(), "Size", FieldType::Select, &["Low", "High"]);
    let low = app.structure().fields[1].options[0].id.clone();
    let task = app.task_with(&list, "Prune", set(&note, text("first")));
    app.edit(&[&task], set(&note, text("second")));
    app.edit(&[&task], set(&size, FieldValue::Choices(vec![low.clone()])));
    app.edit(&[&task], set(&size, FieldValue::Choices(vec![])));
    app.edit(&[&task], set(&note, text("  ")));
    assert!(app.get(&task).fields.is_empty());
    app.edit(&[&task], vec![TaskEdit::Field { id: note.clone(), value: None }]);

    app.undo();
    app.undo();
    assert_eq!(
        app.get(&task).fields,
        [(note.clone(), text("second")), (size, FieldValue::Choices(vec![low]))].into()
    );
    app.undo();
    app.undo();
    assert_eq!(app.get(&task).fields, [(note, text("first"))].into());
}

#[test]
fn a_field_belongs_to_its_space_or_only_to_its_list() {
    let mut app = App::new();
    let (space, garden) = app.one_list();
    let kitchen = app.list(&space, None, "Kitchen");
    let work = app.space("Work");
    let (here, there) = (app.task(&garden, "Prune"), app.task(&kitchen, "Cook"));
    let shared = app.field(item(ItemKind::Space, &space), "Cost", FieldType::Number, &[]);
    let own = app.field(item(ItemKind::List, &garden), "Soil", FieldType::Text, &[]);
    let foreign = app.field(item(ItemKind::Space, &work), "Client", FieldType::Text, &[]);

    app.edit(&[&here, &there], set(&shared, FieldValue::Number(5.0)));
    app.edit(&[&here], set(&own, text("clay")));
    assert!(app.refused(edit(&[&there], set(&own, text("clay")))).contains("does not have that field"));
    app.refused(edit(&[&here], set(&foreign, text("me"))));

    // In one step a task goes to a list and gets a value for a field of that list.
    app.edit(&[&there], [set(&own, text("sand")), vec![TaskEdit::List(garden)]].concat());
    assert_eq!(app.get(&there).fields[&own], text("sand"));
}

#[test]
fn a_deleted_field_or_option_hides_its_values_and_brings_them_back() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let field = app.field(item(ItemKind::Space, &space), "Size", FieldType::MultiSelect, &["Low", "High"]);
    let options: Vec<String> = app.structure().fields[0].options.iter().map(|o| o.id.clone()).collect();
    let high = app.act(Action::CreateFieldOption { field_id: field.clone(), name: "Top".into() }).id.unwrap();
    let chosen = FieldValue::Choices(vec![options[0].clone(), high.clone()]);
    let task = app.task_with(&list, "Prune", set(&field, chosen.clone()));

    assert!(app.delete(ItemKind::FieldOption, &high).reload);
    assert_eq!(app.get(&task).fields[&field], FieldValue::Choices(vec![options[0].clone()]));
    app.restore(ItemKind::FieldOption, &high);
    app.delete(ItemKind::Field, &field);
    assert!(app.structure().fields.is_empty());
    app.refused(edit(&[&task], set(&field, chosen.clone())));
    app.restore(ItemKind::Field, &field);
    assert_eq!(app.get(&task).fields[&field], chosen);
    let note = app.field(item(ItemKind::Space, &space), "Note", FieldType::Text, &[]);
    app.refused(Action::CreateFieldOption { field_id: note, name: "Odd".into() });
}

#[test]
fn undoing_twice_brings_back_a_choice_whose_option_was_deleted() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let field = app.field(item(ItemKind::Space, &space), "Size", FieldType::MultiSelect, &["Low", "High"]);
    let options: Vec<String> = app.structure().fields[0].options.iter().map(|o| o.id.clone()).collect();
    let both = FieldValue::Choices(options.clone());
    let task = app.task_with(&list, "Prune", set(&field, both.clone()));
    app.delete(ItemKind::FieldOption, &options[1]);
    app.edit(&[&task], vec![TaskEdit::Field { id: field.clone(), value: None }]);
    app.undo();
    assert_eq!(app.get(&task).fields[&field], FieldValue::Choices(vec![options[0].clone()]));
    app.undo();
    assert_eq!(app.get(&task).fields[&field], both);
}

#[test]
fn a_field_restored_after_its_list_moved_is_in_the_new_space() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let work = app.space("Work");
    let field = app.field(item(ItemKind::List, &list), "Soil", FieldType::Text, &[]);
    app.delete(ItemKind::Field, &field);
    app.act(Action::MoveList { id: list, space_id: work.clone(), folder_id: None });
    app.restore(ItemKind::Field, &field);
    assert_eq!(app.structure().fields[0].space_id, work);
}
