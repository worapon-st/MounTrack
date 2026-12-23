use std::path::Path;

use rusqlite::Connection;
use tempfile::TempDir;
use workbench_lib::db;
use workbench_lib::error::{AppError, ErrorKind};
use workbench_lib::model::*;
use workbench_lib::service::{self, Actor};

/// A workspace on disk, with short ways to do what the UI does.
pub struct App {
    pub dir: TempDir,
    pub conn: Connection,
}

pub fn item(kind: ItemKind, id: &str) -> ItemRef {
    ItemRef { kind, id: id.into() }
}

impl App {
    pub fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let conn = db::open(dir.path()).unwrap();
        Self { dir, conn }
    }

    /// Closes the database and opens it again, like a restart.
    pub fn reopen(self) -> Self {
        let Self { dir, conn } = self;
        drop(conn);
        let conn = db::open(dir.path()).unwrap();
        Self { dir, conn }
    }

    pub fn path(&self) -> &Path {
        self.dir.path()
    }

    pub fn act(&mut self, action: Action) -> Delta {
        self.attempt(action.clone()).unwrap_or_else(|e| panic!("{action:?} was refused: {}", e.message))
    }

    pub fn attempt(&mut self, action: Action) -> Result<Delta, AppError> {
        service::apply(&mut self.conn, Actor::Me, &action)
    }

    /// Checks that an action is refused, and returns the reason.
    pub fn refused(&mut self, action: Action) -> String {
        let error = self.attempt(action.clone()).err().unwrap_or_else(|| panic!("{action:?} was accepted"));
        assert_eq!(error.kind, ErrorKind::Invalid, "{action:?}: {}", error.message);
        error.message
    }

    fn make(&mut self, action: Action) -> String {
        self.act(action).id.unwrap()
    }

    pub fn space(&mut self, name: &str) -> String {
        self.make(Action::CreateSpace { name: name.into() })
    }

    pub fn folder(&mut self, space: &str, name: &str) -> String {
        self.make(Action::CreateFolder { space_id: space.into(), name: name.into() })
    }

    pub fn list(&mut self, space: &str, folder: Option<&str>, name: &str) -> String {
        let folder_id = folder.map(Into::into);
        self.make(Action::CreateList { space_id: space.into(), folder_id, name: name.into() })
    }

    pub fn task(&mut self, list: &str, title: &str) -> String {
        self.task_with(list, title, vec![])
    }

    pub fn task_with(&mut self, list: &str, title: &str, edits: Vec<TaskEdit>) -> String {
        self.make(Action::CreateTask { list_id: list.into(), parent_id: None, title: title.into(), edits })
    }

    pub fn subtask(&mut self, parent: &str, title: &str) -> String {
        self.make(subtask(parent, title))
    }

    pub fn status(&mut self, owner: ItemRef, name: &str, category: StatusCategory) -> String {
        self.make(Action::CreateStatus { owner, name: name.into(), category })
    }

    pub fn field(&mut self, owner: ItemRef, name: &str, field_type: FieldType, options: &[&str]) -> String {
        let options = options.iter().map(|&option| option.into()).collect();
        self.make(Action::CreateField { owner, name: name.into(), field_type, options })
    }

    /// A space with one list in it.
    pub fn one_list(&mut self) -> (String, String) {
        let space = self.space("Personal");
        let list = self.list(&space, None, "Garden");
        (space, list)
    }

    pub fn edit(&mut self, ids: &[&str], edits: Vec<TaskEdit>) -> Delta {
        self.act(edit(ids, edits))
    }

    pub fn delete(&mut self, kind: ItemKind, id: &str) -> Delta {
        self.act(Action::Delete { items: vec![item(kind, id)] })
    }

    pub fn restore(&mut self, kind: ItemKind, id: &str) -> Delta {
        self.act(Action::Restore { items: vec![item(kind, id)] })
    }

    pub fn undo(&mut self) -> Option<Reverted> {
        service::undo(&mut self.conn).unwrap()
    }

    pub fn redo(&mut self) -> Option<Reverted> {
        service::redo(&mut self.conn).unwrap()
    }

    pub fn structure(&self) -> Structure {
        service::structure(&self.conn).unwrap()
    }

    pub fn tasks(&self) -> Vec<Task> {
        service::tasks(&self.conn, None).unwrap()
    }

    /// The tasks without when they last changed, to compare before and after.
    pub fn timeless(&self) -> Vec<Task> {
        self.tasks().into_iter().map(|task| Task { updated_at: String::new(), ..task }).collect()
    }

    pub fn get(&self, id: &str) -> Task {
        self.tasks().into_iter().find(|task| task.id == id).unwrap()
    }

    /// The titles that show, in the order I dragged them into.
    pub fn titles(&self) -> Vec<String> {
        self.tasks().into_iter().map(|task| task.title).collect()
    }

    /// The name of a task's status.
    pub fn status_of(&self, task: &str) -> String {
        let id = self.get(task).status_id;
        self.structure().statuses.into_iter().find(|status| status.id == id).unwrap().name
    }

    /// The id of a status by its name, and by its list if it is a list's own.
    pub fn status_id(&self, name: &str, list: Option<&str>) -> String {
        let all = self.structure().statuses;
        all.into_iter().find(|s| s.name == name && s.list_id.as_deref() == list).unwrap().id
    }

    pub fn count(&self, sql_from: &str) -> i64 {
        self.conn.query_row(&format!("SELECT count(*) FROM {sql_from}"), [], |row| row.get(0)).unwrap()
    }

    /// Log entries as `entity action`, oldest first, after the first `skip`.
    pub fn log(&self, skip: usize) -> Vec<String> {
        let mut query =
            self.conn.prepare("SELECT entity || ' ' || action FROM activity ORDER BY seq").unwrap();
        query.query_map([], |row| row.get(0)).unwrap().map(Result::unwrap).skip(skip).collect()
    }
}

pub fn edit(ids: &[&str], edits: Vec<TaskEdit>) -> Action {
    Action::EditTasks { ids: ids.iter().map(|&id| id.into()).collect(), edits }
}

pub fn subtask(parent: &str, title: &str) -> Action {
    // The list is ignored for a subtask, so an empty one must do.
    Action::CreateTask {
        list_id: String::new(),
        parent_id: Some(parent.into()),
        title: title.into(),
        edits: vec![],
    }
}

pub fn after(task: &str) -> Vec<TaskEdit> {
    vec![TaskEdit::After(Some(task.into()))]
}

/// Docs.
impl App {
    pub fn doc(&mut self, title: &str, body: &str) -> String {
        self.make(Action::CreateDoc { parent_id: None, title: title.into(), body: body.into() })
    }

    pub fn edit_doc(&mut self, id: &str, edits: Vec<DocEdit>) -> Delta {
        self.act(Action::EditDoc { id: id.into(), edits })
    }

    pub fn body(&self, id: &str) -> String {
        service::doc_detail(&self.conn, id).unwrap().body
    }

    /// The titles that a search finds, the best first.
    pub fn found(&self, text: &str) -> Vec<String> {
        service::search(&self.conn, text, 30).unwrap().into_iter().map(|hit| hit.title).collect()
    }
}
