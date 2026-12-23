//! What the agent may see. Every tool asks here first, so a model that asks for more than I
//! allowed gets the same answer as for something that does not exist.

use rusqlite::Connection;

use crate::error::{AppError, Result};
use crate::model::{AiScope, Doc, ItemKind, ItemRef, List, Structure, Task};
use crate::service;

pub struct Sight<'a> {
    pub conn: &'a Connection,
    pub structure: Structure,
    scope: &'a AiScope,
}

fn hidden(what: &str) -> AppError {
    AppError::invalid(format!(
        "There is no such {what} among what you may see. Only the user can let you see more, below the request."
    ))
}

impl<'a> Sight<'a> {
    pub fn new(conn: &'a Connection, scope: &'a AiScope) -> Result<Self> {
        Ok(Self { conn, structure: service::structure(conn)?, scope })
    }

    fn has(&self, kind: ItemKind, id: &str) -> bool {
        self.scope.items.iter().any(|item| item.kind == kind && item.id == id)
    }

    pub fn list_of(&self, id: &str) -> Option<&List> {
        self.structure.lists.iter().find(|list| list.id == id)
    }

    /// The list and everything in it.
    pub fn sees_list(&self, id: &str) -> bool {
        self.scope.projects
            || self.list_of(id).is_some_and(|list| {
                self.has(ItemKind::List, id)
                    || self.has(ItemKind::Space, &list.space_id)
                    || list.folder_id.as_ref().is_some_and(|folder| self.has(ItemKind::Folder, folder))
            })
    }

    pub fn sees_task(&self, task: &Task) -> bool {
        self.sees_list(&task.list_id)
            || self.has(ItemKind::Task, &task.id)
            || task.parent_id.as_ref().is_some_and(|parent| self.has(ItemKind::Task, parent))
    }

    pub fn sees_doc(&self, id: &str) -> bool {
        let mut at = self.doc_of(id);
        while let Some(doc) = at {
            if self.scope.docs || self.has(ItemKind::Doc, &doc.id) {
                return true;
            }
            at = doc.parent_id.as_ref().and_then(|parent| self.doc_of(parent));
        }
        false
    }

    pub fn doc_of(&self, id: &str) -> Option<&Doc> {
        self.structure.docs.iter().find(|doc| doc.id == id)
    }

    pub fn sees_docs(&self) -> bool {
        self.scope.docs
    }

    pub fn sees_notes(&self) -> bool {
        self.scope.notes
    }

    pub fn task(&self, id: &str) -> Result<Task> {
        let only = std::iter::once(id.to_string()).collect();
        let found = service::tasks(self.conn, Some(&only))?.pop();
        found.filter(|task| self.sees_task(task)).ok_or_else(|| hidden("task"))
    }

    pub fn doc(&self, id: &str) -> Result<&Doc> {
        self.doc_of(id).filter(|doc| self.sees_doc(&doc.id)).ok_or_else(|| hidden("doc"))
    }

    pub fn list(&self, id: &str) -> Result<&List> {
        self.list_of(id).filter(|list| self.sees_list(&list.id)).ok_or_else(|| hidden("list"))
    }

    pub fn note(&self, id: &str) -> Result<String> {
        if !self.scope.notes {
            return Err(hidden("note"));
        }
        let found = self.conn.query_row("SELECT body FROM live_message WHERE id = ?", [id], |row| row.get(0));
        rusqlite::OptionalExtension::optional(found)?.ok_or_else(|| hidden("note"))
    }

    pub fn sees(&self, item: &ItemRef) -> Result<bool> {
        Ok(match item.kind {
            ItemKind::Task => self.task(&item.id).is_ok(),
            ItemKind::Doc => self.sees_doc(&item.id),
            ItemKind::Message => self.scope.notes,
            ItemKind::List => self.sees_list(&item.id),
            _ => false,
        })
    }

    /// Such as `Personal / Side projects / App`.
    pub fn place(&self, list: &List) -> String {
        let space = self.structure.spaces.iter().find(|space| space.id == list.space_id);
        let folder = self.structure.folders.iter().find(|folder| Some(&folder.id) == list.folder_id.as_ref());
        let names = [space.map(|space| &space.name), folder.map(|folder| &folder.name), Some(&list.name)];
        names.into_iter().flatten().map(String::as_str).collect::<Vec<_>>().join(" / ")
    }

    /// The statuses of a list, in order.
    pub fn statuses(&self, list: &List) -> Vec<&crate::model::Status> {
        let here = self.structure.statuses.iter().filter(|status| status.space_id == list.space_id);
        let own: Vec<_> = here.clone().filter(|status| status.list_id.as_ref() == Some(&list.id)).collect();
        if own.is_empty() { here.filter(|status| status.list_id.is_none()).collect() } else { own }
    }
}
