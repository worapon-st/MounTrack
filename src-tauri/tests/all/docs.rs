use std::path::Path;

use workbench_lib::export;
use workbench_lib::model::*;
use workbench_lib::service;

use crate::common::{App, item};

#[test]
fn renaming_keeps_every_link_and_backlink() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let task = app.task(&list, "Write migrations");
    let model = app.doc(
        "Data model",
        &format!("Rules first.\n\nThe first one belongs to [[task:{task}|Write migrations]]."),
    );
    app.edit(
        &[&task],
        vec![TaskEdit::Description(format!(
            "Follow the tables in [[doc:{model}|Data model]]. Never edit it."
        ))],
    );

    app.edit(&[&task], vec![TaskEdit::Title("เขียน migrations".into())]);
    app.edit_doc(&model, vec![DocEdit::Title("Tables".into())]);

    let to_doc = service::backlinks(&app.conn, &item(ItemKind::Doc, &model)).unwrap();
    assert_eq!(to_doc.len(), 1);
    assert_eq!(to_doc[0].title, "เขียน migrations");
    assert_eq!(to_doc[0].text, "Follow the tables in Tables. Never edit it.");
    let to_task = service::backlinks(&app.conn, &item(ItemKind::Task, &task)).unwrap();
    assert_eq!(to_task[0].text, "The first one belongs to เขียน migrations.");
    assert_eq!(service::links(&app.conn).unwrap().len(), 2);
    // Search finds a text by the name its link shows now.
    assert_eq!(app.found("belongs เขียน"), ["Tables"]);
    assert!(app.found("Write migrations").is_empty());

    app.delete(ItemKind::Task, &task);
    assert!(service::backlinks(&app.conn, &item(ItemKind::Doc, &model)).unwrap().is_empty());
    assert!(service::links(&app.conn).unwrap().is_empty());
    app.undo();
    assert_eq!(service::links(&app.conn).unwrap().len(), 2);
}

#[test]
fn search_finds_part_of_a_thai_sentence_and_short_words() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let guide = app.doc("คู่มือ", "ก่อนอัปเดตโปรแกรมทุกครั้งควรสำรองข้อมูลและกู้คืนน้ำหนักที่เปลี่ยนไปเสมอ");
    app.task_with(
        &list,
        "Buy a 2 TB SSD",
        vec![TaskEdit::Description("100% \"quoted\" AND (odd) under_score".into())],
    );
    app.doc("数据库备份", "每天早上自动备份数据库");

    assert_eq!(app.found("สำรองข้อมูล"), ["คู่มือ"]);
    assert_eq!(app.found("กู้คืนน้ำ"), ["คู่มือ"]);
    assert_eq!(app.found("备份"), ["数据库备份"]);
    assert_eq!(app.found("tb"), ["Buy a 2 TB SSD"]);
    assert_eq!(app.found("ssd buy"), ["Buy a 2 TB SSD"]);
    for odd in ["100%", "\"quoted\"", "AND", "(odd)", "under_score", "0%", "r_s"] {
        assert_eq!(app.found(odd), ["Buy a 2 TB SSD"], "{odd}");
    }
    for nothing in ["", "  ", "%%", "\"\"\"", "NEAR(", "zz", "*"] {
        assert!(app.found(nothing).is_empty(), "{nothing}");
    }
    let hit = service::search(&app.conn, "กู้คืน", 5).unwrap().remove(0);
    assert!(hit.text.contains("กู้คืนน้ำหนัก"), "{}", hit.text);

    app.edit_doc(&guide, vec![DocEdit::Body("ว่าง".into())]);
    assert!(app.found("สำรองข้อมูล").is_empty());
    app.delete(ItemKind::Doc, &guide);
    assert!(app.found("ว่าง").is_empty());
    app.restore(ItemKind::Doc, &guide);
    assert_eq!(app.found("ว่าง"), ["คู่มือ"]);
}

#[test]
fn writing_is_one_step_to_undo_and_leaves_a_version() {
    let mut app = App::new();
    let doc = app.doc("Notes", "Start\n");
    let entries = app.count("activity");
    for text in ["Start a", "Start ab", "Start abc"] {
        let delta = app.edit_doc(&doc, vec![DocEdit::Body(text.into())]);
        assert_eq!(delta.docs, std::slice::from_ref(&doc));
        assert!(delta.structure.is_none());
    }
    assert_eq!(app.count("activity"), entries + 1);
    let versions = service::doc_versions(&app.conn, &doc).unwrap();
    assert_eq!(versions.iter().map(|v| v.body.as_str()).collect::<Vec<_>>(), ["Start\n"]);

    app.undo();
    assert_eq!(app.body(&doc), "Start\n");
    app.redo();
    assert_eq!(app.body(&doc), "Start abc");
    // After Redo a new stretch begins, so what it brought back is a version too.
    app.edit_doc(&doc, vec![DocEdit::Body("Start abcd".into())]);
    app.undo();
    assert_eq!(app.body(&doc), "Start abc");

    // Text that ends where it began leaves nothing to undo.
    app.edit_doc(&doc, vec![DocEdit::Title("Other".into())]);
    app.edit_doc(&doc, vec![DocEdit::Body("x".into())]);
    app.edit_doc(&doc, vec![DocEdit::Body("Start abc".into())]);
    assert_eq!(app.undo().unwrap().delta.structure.unwrap().docs[0].title, "Notes");

    // Ten minutes on, the next words are a stretch of their own.
    app.edit_doc(&doc, vec![DocEdit::Body("One".into())]);
    app.conn.execute("UPDATE activity SET created_at = '2020-01-01T00:00:00.000Z'", []).unwrap();
    app.edit_doc(&doc, vec![DocEdit::Body("Two".into())]);
    app.undo();
    assert_eq!(app.body(&doc), "One");
}

#[test]
fn docs_form_a_tree_that_cannot_loop() {
    let mut app = App::new();
    let (top, middle, low) = (app.doc("Top", ""), app.doc("Middle", ""), app.doc("Low", "deep text"));
    app.edit_doc(&middle, vec![DocEdit::Parent(Some(top.clone()))]);
    app.edit_doc(&low, vec![DocEdit::Parent(Some(middle.clone()))]);
    let edit =
        |id: &str, to: &str| Action::EditDoc { id: id.into(), edits: vec![DocEdit::Parent(Some(to.into()))] };
    assert_eq!(app.refused(edit(&top, &low)), "A doc cannot go inside itself.");
    assert_eq!(app.refused(edit(&top, &top)), "A doc cannot go inside itself.");

    app.delete(ItemKind::Doc, &top);
    assert!(app.structure().docs.is_empty());
    assert!(app.found("deep").is_empty());
    app.restore(ItemKind::Doc, &low);
    assert_eq!(app.structure().docs.len(), 3);

    app.edit_doc(&low, vec![DocEdit::AddTag("#ux".into())]);
    assert_eq!(app.structure().docs[2].tags.len(), 1);
    app.delete(ItemKind::Doc, &top);
    app.act(Action::EmptyTrash);
    for table in ["doc", "item_tag", "search_item", "search"] {
        assert_eq!(app.count(table), 0, "{table}");
    }
}

#[test]
fn text_is_added_at_the_end_of_a_doc() {
    let mut app = App::new();
    let doc = app.doc("Log", "First\n");
    app.act(Action::AppendToDoc { id: doc.clone(), text: "\nSecond ".into() });
    assert_eq!(app.body(&doc), "First\n\nSecond\n");
    app.refused(Action::AppendToDoc { id: doc, text: "  ".into() });
}

#[test]
fn a_project_points_to_a_doc_that_is_there() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let doc = app.doc("Plan", "");
    let add =
        |url: String| Action::AddResource { item: item(ItemKind::List, &list), name: "Plan".into(), url };
    app.act(add(format!("doc:{doc}")));
    app.edit_doc(&doc, vec![DocEdit::Title("Garden plan".into())]);
    assert_eq!(app.structure().resources[0].url, format!("doc:{doc}"));

    // Deleting the doc leaves the entry, so restoring the doc makes it work again.
    app.delete(ItemKind::Doc, &doc);
    assert_eq!(app.structure().resources.len(), 1);
    for gone in [format!("doc:{doc}"), "doc:".into(), "doc:nothing".into()] {
        assert!(app.attempt(add(gone.clone())).is_err(), "{gone}");
    }
}

fn read(folder: &str, path: &str) -> String {
    std::fs::read_to_string(Path::new(folder).join(path)).unwrap_or_else(|e| panic!("{path}: {e}"))
}

#[test]
fn an_export_opens_in_obsidian_with_links_by_file_name() {
    let mut app = App::new();
    let (space, list) = app.one_list();
    let effort = app.field(item(ItemKind::Space, &space), "Effort: size", FieldType::Select, &["Small"]);
    let small = app.structure().fields[0].options[0].id.clone();
    let task = app.task_with(
        &list,
        "Plan: the \"garden\"",
        vec![
            TaskEdit::Due(Some("2026-12-31".into())),
            TaskEdit::AddTag("home".into()),
            TaskEdit::Field { id: effort, value: Some(FieldValue::Choices(vec![small])) },
        ],
    );
    app.subtask(&task, "Dig");
    let gone = app.task(&list, "Gone");
    let folder = app.doc("Garden", "");
    let body = format!(
        "See [[task:{task}|old name]] and [[task:{gone}|Gone]].\n\n| A |\n| - |\n| [[task:{task}\\|x]] |\n\n![[list:{list}|Garden]]\n"
    );
    let doc = app.doc("Garden", &body);
    app.edit_doc(&doc, vec![DocEdit::Parent(Some(folder))]);
    app.delete(ItemKind::Task, &gone);

    let place = tempfile::tempdir().unwrap();
    let first = export::save(export::read(&app.conn).unwrap(), place.path()).unwrap();
    let second = export::save(export::read(&app.conn).unwrap(), place.path()).unwrap();
    assert_ne!(first.folder, second.folder);
    assert_eq!((first.docs, first.tasks), (2, 2));

    let doc = read(&first.folder, "Docs/Garden/Garden 2.md");
    assert!(doc.contains("title: \"Garden\"\n"), "{doc}");
    assert!(doc.contains("See [[Plan the garden|Plan: the \"garden\"]] and Gone."), "{doc}");
    assert!(doc.contains("| [[Plan the garden\\|Plan: the \"garden\"]] |"), "{doc}");
    assert!(doc.contains("\n- [ ] [[Plan the garden|Plan: the \"garden\"]]\n"), "{doc}");
    let task = read(&first.folder, "Tasks/Personal/Garden/Plan the garden.md");
    for line in [
        "title: \"Plan: the \\\"garden\\\"\"\n",
        "status: \"To do\"\n",
        "due: \"2026-12-31\"\n",
        "tags: [\"home\"]\n",
        "\"Effort: size\": [\"Small\"]\n",
        "## Subtasks\n\n- [ ] [[Dig]]\n",
    ] {
        assert!(task.contains(line), "{line} is not in {task}");
    }
    assert!(read(&first.folder, "Tasks/Personal/Garden/Dig.md").contains("parent: \"[[Plan the garden|"));
    let all: serde_json::Value = serde_json::from_str(&read(&first.folder, "workbench.json")).unwrap();
    assert_eq!(all["task"].as_array().unwrap().len(), 3);
    assert!(all.get("search").is_none() && all["activity"].as_array().unwrap().len() > 5);
}
