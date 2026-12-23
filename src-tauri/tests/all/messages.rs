//! Notes to self: their tags, what they become, and that nothing is lost.

use workbench_lib::model::*;
use workbench_lib::service;

use crate::common::{App, item};

impl App {
    fn note(&mut self, body: &str) -> String {
        self.act(Action::CreateMessage { body: body.into() }).id.unwrap()
    }

    fn notes(&self) -> Vec<Message> {
        self.notes_with(MessageQuery { limit: 100, ..Default::default() }).messages
    }

    fn notes_with(&self, wanted: MessageQuery) -> Messages {
        service::messages(&self.conn, &wanted).unwrap()
    }

    fn bodies(&self) -> Vec<String> {
        self.notes().into_iter().map(|note| note.body).collect()
    }

    fn tag_names(&self, ids: &[String]) -> Vec<String> {
        let tags = self.structure().tags;
        ids.iter().map(|id| tags.iter().find(|tag| tag.id == *id).unwrap().name.clone()).collect()
    }
}

#[test]
fn a_note_shares_its_tags_with_tasks_and_says_a_new_name() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    app.task_with(&list, "Buy a drive", vec![TaskEdit::AddTag("Home".into())]);
    let note = app.note("  ซื้อ SSD #home #สำรองข้อมูล and `#code`\n");
    assert_eq!(app.bodies(), ["ซื้อ SSD #home #สำรองข้อมูล and `#code`"]);
    assert_eq!(app.structure().tags.len(), 2, "#home is the tag the task has");
    assert_eq!(app.tag_names(&app.notes()[0].tags), ["Home", "สำรองข้อมูล"]);

    let home = app.structure().tags.into_iter().find(|tag| tag.name == "Home").unwrap().id;
    let delta = app.act(Action::Rename { item: item(ItemKind::Tag, &home), name: "House".into() });
    assert!(delta.messages);
    assert_eq!(app.bodies(), ["ซื้อ SSD #House #สำรองข้อมูล and `#code`"]);
    assert_eq!(app.found("House"), [""], "search knows the new text");
    let undone = app.undo().unwrap();
    assert_eq!((undone.kind, undone.name.as_str()), (ItemKind::Tag, "Home"));
    assert_eq!(app.bodies(), ["ซื้อ SSD #home #สำรองข้อมูล and `#code`"]);

    app.act(Action::EditMessage { id: note, body: "Bought".into() });
    assert_eq!(app.notes()[0].tags, Vec::<String>::new());
    assert_eq!(app.undo().unwrap().name, "ซื้อ SSD #home #สำรองข้อมูล and `#code`");
    assert_eq!(app.notes()[0].tags.len(), 2);
}

#[test]
fn a_note_becomes_a_task_and_each_links_to_the_other() {
    let mut app = App::new();
    let (_, list) = app.one_list();
    let note = app.note("Buy a backup SSD\nThe small one");
    let make = |title: &str| Action::MessageToTask {
        id: note.clone(),
        list_id: list.clone(),
        title: title.into(),
        edits: vec![TaskEdit::Description("The small one".into())],
    };
    app.refused(make("  "));
    let delta = app.act(make("Buy a backup SSD"));
    let task = delta.id.unwrap();
    assert!(delta.messages && delta.tasks.len() == 1);
    assert_eq!(app.notes()[0].task_id.as_deref(), Some(task.as_str()));
    let back = service::backlinks(&app.conn, &item(ItemKind::Task, &task)).unwrap();
    assert_eq!(back.len(), 1);
    assert_eq!(back[0].from, item(ItemKind::Message, &note));
    assert_eq!(back[0].text, "Buy a backup SSD The small one");
    assert_eq!(app.refused(make("Again")), "This note already is a task.");

    // One step takes back both, and brings back both.
    assert_eq!(app.undo().unwrap().name, "Buy a backup SSD");
    assert_eq!((app.tasks().len(), app.notes()[0].task_id.clone()), (0, None));
    app.redo();
    assert_eq!((app.tasks().len(), app.notes()[0].task_id.as_deref()), (1, Some(task.as_str())));

    // A task that is gone does not keep the note from becoming another one.
    app.delete(ItemKind::Task, &task);
    app.act(Action::EmptyTrash);
    assert_eq!(app.notes()[0].task_id, None);
    app.act(make("Once more"));
    assert_eq!(app.titles(), ["Once more"]);
}

#[test]
fn a_note_is_added_to_a_doc() {
    let mut app = App::new();
    let doc = app.doc("Shopping", "- Milk\n");
    let note = app.note("**SSD**, 2 TB");
    let delta = app.act(Action::MessageToDoc { id: note.clone(), doc_id: doc.clone() });
    assert!(delta.messages && delta.docs == [doc.clone()]);
    assert_eq!(app.body(&doc), "- Milk\n\n**SSD**, 2 TB\n");
    let back = service::backlinks(&app.conn, &item(ItemKind::Doc, &doc)).unwrap();
    assert_eq!((back[0].from.id.as_str(), back[0].text.as_str()), (note.as_str(), "SSD, 2 TB"));
    assert_eq!(app.undo().unwrap().name, "Shopping");
    assert_eq!((app.body(&doc).as_str(), app.notes()[0].doc_id.clone()), ("- Milk\n", None));
}

#[test]
fn a_deleted_note_waits_in_trash_and_is_not_found() {
    let mut app = App::new();
    app.refused(Action::CreateMessage { body: " \n ".into() });
    app.refused(Action::CreateMessage { body: "ก".repeat(20_001) });
    let note = app.note("ก่อนอัปเดตควรสำรองข้อมูลเสมอ\nSecond line #tip");
    assert_eq!(service::search(&app.conn, "สำรองข้อมูล", 9).unwrap()[0].item, item(ItemKind::Message, &note));
    let delta = app.delete(ItemKind::Message, &note);
    assert!(delta.messages && delta.structure.is_none() && !delta.reload);
    assert_eq!((app.bodies().len(), app.found("สำรองข้อมูล").len()), (0, 0));
    assert_eq!(service::trash(&app.conn).unwrap()[0].name, "ก่อนอัปเดตควรสำรองข้อมูลเสมอ");
    app.restore(ItemKind::Message, &note);
    assert_eq!((app.bodies().len(), app.found("สำรองข้อมูล").len()), (1, 1));

    app.delete(ItemKind::Message, &note);
    app.act(Action::EmptyTrash);
    assert_eq!((app.count("message"), app.count("search_item"), app.count("item_tag")), (0, 0, 0));
}

#[test]
fn the_newest_notes_come_first_and_an_older_one_can_be_asked_for() {
    let mut app = App::new();
    let ids: Vec<String> =
        (0..60).map(|n| app.note(&if n % 20 == 0 { format!("{n} #rare") } else { n.to_string() })).collect();
    let some = |limit, tag: Option<&String>, including: Option<&String>| {
        let found = app.notes_with(MessageQuery { limit, tag: tag.cloned(), including: including.cloned() });
        let bodies: Vec<String> = found.messages.into_iter().map(|note| note.body).collect();
        (bodies.len(), bodies[0].clone(), bodies[bodies.len() - 1].clone(), found.earlier)
    };
    let row = |n, first: &str, last: &str, earlier| (n, first.to_string(), last.to_string(), earlier);
    assert_eq!(some(5, None, None), row(5, "55", "59", true));
    assert_eq!(some(60, None, None), row(60, "0 #rare", "59", false));
    assert_eq!(some(5, None, Some(&ids[30])), row(40, "20 #rare", "59", true));
    let rare = &app.structure().tags[0].id;
    assert_eq!(some(5, Some(rare), None), row(3, "0 #rare", "40 #rare", false));
    assert_eq!(some(2, Some(rare), None), row(2, "20 #rare", "40 #rare", true));
}
