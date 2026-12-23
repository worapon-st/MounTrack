//! My docs and tasks as Markdown files that Obsidian opens, and everything as JSON.
//! Reading comes first and writing after, so the database is free while files are saved.

use std::collections::{HashMap, HashSet};
use std::fmt::Write as _;
use std::path::{Path, PathBuf};

use rusqlite::Connection;
use rusqlite::types::ValueRef;
use serde_json::{Map, Value, json};

use crate::error::{AppError, Result};
use crate::model::{Exported, FieldValue, ItemKind, ItemRef, StatusCategory, Structure, Task};
use crate::service::{self, links};

pub struct Export {
    /// Paths inside the new folder, and what goes in them.
    files: Vec<(PathBuf, String)>,
    day: String,
    docs: u32,
    tasks: u32,
}

struct Names {
    file: HashMap<String, String>,
    used: HashSet<String>,
}

impl Names {
    /// Every file has a name no other file has, because an Obsidian link is only a name.
    fn take(&mut self, id: &str, title: &str) {
        let base = file_name(title, 90);
        let mut name = base.clone();
        let mut n = 2;
        while !self.used.insert(name.to_lowercase()) {
            name = format!("{base} {n}");
            n += 1;
        }
        self.file.insert(id.into(), name);
    }

    fn link(&self, id: &str, title: &str, bar: &str) -> Option<String> {
        let name = self.file.get(id)?;
        Some(if name == title {
            format!("[[{name}]]")
        } else {
            format!("[[{name}{bar}{}]]", title.replace(['|', '[', ']'], " "))
        })
    }
}

/// A name that Windows and an Obsidian link both accept.
fn file_name(title: &str, longest: usize) -> String {
    let clean: String = title
        .chars()
        .map(|c| if c.is_control() || r#"\/:*?"<>|#^[]"#.contains(c) { ' ' } else { c })
        .collect();
    let words = clean.split_whitespace().collect::<Vec<_>>().join(" ");
    let short: String = words.chars().take(longest).collect();
    let name = short.trim_matches(['.', ' ']);
    let first = name.split('.').next().unwrap_or_default().to_uppercase();
    let reserved = ["CON", "PRN", "AUX", "NUL"].contains(&first.as_str())
        || (first.len() == 4
            && (first.starts_with("COM") || first.starts_with("LPT"))
            && first.as_bytes()[3].is_ascii_digit());
    match name {
        "" => "Untitled".into(),
        _ if reserved => format!("{name} file"),
        _ => name.into(),
    }
}

/// A line of front matter. A JSON text is also a YAML text.
fn property(out: &mut String, name: &str, value: impl Into<Value>) {
    let value = value.into();
    if !value.is_null() && value != json!([]) {
        let _ = writeln!(out, "{name}: {value}");
    }
}

pub fn read(conn: &Connection) -> Result<Export> {
    let structure = service::structure(conn)?;
    let tasks = service::tasks(conn, None)?;
    let mut names = Names { file: HashMap::new(), used: HashSet::new() };
    structure.docs.iter().for_each(|doc| names.take(&doc.id, &doc.title));
    tasks.iter().for_each(|task| names.take(&task.id, &task.title));

    let book = Book { conn, structure: &structure, tasks: &tasks, names: &names };
    let mut files = Vec::new();
    for doc in &structure.docs {
        let mut folder = Vec::new();
        let mut parent = doc.parent_id.as_ref();
        while let Some(up) = parent.and_then(|id| structure.docs.iter().find(|doc| doc.id == *id)) {
            folder.push(file_name(&up.title, 40));
            parent = up.parent_id.as_ref();
        }
        let path = folder.iter().rev().fold(PathBuf::from("Docs"), |path, name| path.join(name));
        files.push((
            path.join(format!("{}.md", names.file[&doc.id])),
            book.doc(&doc.id, &doc.title, &doc.tags)?,
        ));
    }
    for task in &tasks {
        let path = book
            .places(task)
            .iter()
            .fold(PathBuf::from("Tasks"), |path, name| path.join(file_name(name, 40)));
        files.push((path.join(format!("{}.md", names.file[&task.id])), book.task(task)?));
    }
    files.push(("workbench.json".into(), serde_json::to_string_pretty(&everything(conn)?)?));
    let day = conn.query_row("SELECT strftime('%Y-%m-%d %H%M', 'now', 'localtime')", [], |row| row.get(0))?;
    Ok(Export { files, day, docs: structure.docs.len() as u32, tasks: tasks.len() as u32 })
}

/// Saves into a new folder, so nothing that is there already is replaced.
pub fn save(export: Export, into: &Path) -> Result<Exported> {
    let failed = |error: std::io::Error| {
        AppError::storage(format!("The export could not be saved in {}. {error}", into.display()))
    };
    let name = format!("Workbench export {}", export.day);
    let mut folder = into.join(&name);
    let mut n = 2;
    while folder.exists() {
        folder = into.join(format!("{name} ({n})"));
        n += 1;
    }
    let mut made = HashSet::new();
    for (path, text) in &export.files {
        let path = folder.join(path);
        if let Some(parent) = path.parent().filter(|parent| made.insert(parent.to_path_buf())) {
            std::fs::create_dir_all(parent).map_err(failed)?;
        }
        std::fs::write(path, text).map_err(failed)?;
    }
    Ok(Exported { folder: folder.display().to_string(), docs: export.docs, tasks: export.tasks })
}

struct Book<'a> {
    conn: &'a Connection,
    structure: &'a Structure,
    tasks: &'a [Task],
    names: &'a Names,
}

impl Book<'_> {
    fn places(&self, task: &Task) -> Vec<&str> {
        let list = self.structure.lists.iter().find(|list| list.id == task.list_id);
        let folder = list
            .and_then(|list| self.structure.folders.iter().find(|f| Some(&f.id) == list.folder_id.as_ref()));
        let space =
            list.and_then(|list| self.structure.spaces.iter().find(|space| space.id == list.space_id));
        [space.map(|s| s.name.as_str()), folder.map(|f| f.name.as_str()), list.map(|l| l.name.as_str())]
            .into_iter()
            .flatten()
            .collect()
    }

    fn tags(&self, ids: &[String]) -> Vec<&str> {
        ids.iter()
            .filter_map(|id| self.structure.tags.iter().find(|tag| tag.id == *id))
            .map(|tag| tag.name.as_str())
            .collect()
    }

    fn closed(&self, task: &Task) -> bool {
        self.structure.statuses.iter().any(|status| {
            status.id == task.status_id
                && matches!(status.category, StatusCategory::Done | StatusCategory::Cancelled)
        })
    }

    fn line(&self, task: &Task) -> String {
        let link = self.names.link(&task.id, &task.title, "|").unwrap_or_default();
        format!("- [{}] {link}\n", if self.closed(task) { "x" } else { " " })
    }

    fn doc(&self, id: &str, title: &str, tags: &[String]) -> Result<String> {
        let (created, updated, body): (String, String, String) = self
            .conn
            .prepare_cached("SELECT created_at, updated_at, body FROM doc WHERE id = ?")?
            .query_row([id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?;
        let mut out = String::from("---\n");
        property(&mut out, "id", id);
        property(&mut out, "title", title);
        property(&mut out, "tags", self.tags(tags));
        property(&mut out, "created", created);
        property(&mut out, "updated", updated);
        out.push_str("---\n\n");
        out.push_str(&self.linked(&body)?);
        Ok(out)
    }

    fn task(&self, task: &Task) -> Result<String> {
        let detail = service::task_detail(self.conn, &task.id)?;
        let status = self.structure.statuses.iter().find(|status| status.id == task.status_id);
        let mut out = String::from("---\n");
        property(&mut out, "id", task.id.as_str());
        property(&mut out, "title", task.title.as_str());
        property(&mut out, "status", status.map(|status| status.name.as_str()));
        property(&mut out, "done", self.closed(task));
        property(&mut out, "priority", serde_json::to_value(task.priority)?);
        property(&mut out, "start", task.start_date.clone());
        property(&mut out, "due", task.due_date.clone());
        property(&mut out, "due_time", task.due_time.clone());
        property(&mut out, "repeat", serde_json::to_value(task.repeat.as_ref().map(|repeat| &repeat.rule))?);
        property(&mut out, "estimate_minutes", task.estimate_minutes);
        property(&mut out, "tags", self.tags(&task.tags));
        property(&mut out, "list", self.places(task).join(" / "));
        let parent = task.parent_id.as_ref().and_then(|id| self.tasks.iter().find(|task| task.id == *id));
        property(
            &mut out,
            "parent",
            parent.and_then(|parent| self.names.link(&parent.id, &parent.title, "|")),
        );
        let blockers = task.blocked_by.iter().filter_map(|id| self.tasks.iter().find(|task| task.id == *id));
        property(
            &mut out,
            "blocked_by",
            blockers.filter_map(|task| self.names.link(&task.id, &task.title, "|")).collect::<Vec<_>>(),
        );
        for field in &self.structure.fields {
            let value = match task.fields.get(&field.id) {
                Some(FieldValue::Choices(ids)) => {
                    let chosen = field.options.iter().filter(|option| ids.contains(&option.id));
                    json!(chosen.map(|option| option.name.as_str()).collect::<Vec<_>>())
                }
                Some(value) => serde_json::to_value(value)?,
                None => Value::Null,
            };
            property(&mut out, &json!(field.name).to_string(), value);
        }
        property(&mut out, "created", task.created_at.as_str());
        property(&mut out, "updated", task.updated_at.as_str());
        out.push_str("---\n\n");
        out.push_str(&self.linked(&detail.description)?);

        let subtasks: String = self
            .tasks
            .iter()
            .filter(|other| other.parent_id.as_ref() == Some(&task.id))
            .map(|t| self.line(t))
            .collect();
        let checklist: String = detail
            .checklist
            .iter()
            .map(|step| format!("- [{}] {}\n", if step.done { "x" } else { " " }, step.text))
            .collect();
        for (name, lines) in [("Subtasks", subtasks), ("Checklist", checklist)] {
            if !lines.is_empty() {
                let _ = write!(out, "\n\n## {name}\n\n{lines}");
            }
        }
        for (n, comment) in service::comments(self.conn, &task.id)?.iter().enumerate() {
            let title = if n == 0 { "\n\n## Comments" } else { "" };
            let _ = write!(out, "{title}\n\n**{}**\n\n{}\n", comment.0, comment.1);
        }
        Ok(out)
    }

    /// The text with links by file name. A list shows the tasks it has now.
    fn linked(&self, text: &str) -> Result<String> {
        let titles: HashMap<String, String> = links::find(text)
            .into_iter()
            .map(|link| {
                Ok((
                    link.item.id.clone(),
                    links::title(self.conn, &link.item)?.unwrap_or_else(|| link.label.into()),
                ))
            })
            .collect::<Result<_>>()?;
        Ok(links::replace(text, |link| {
            let ItemRef { kind, id } = &link.item;
            let title = &titles[id];
            if *kind == ItemKind::List {
                let tasks = self.tasks.iter().filter(|task| task.list_id == *id && task.parent_id.is_none());
                return if link.embed { tasks.map(|task| self.line(task)).collect() } else { title.clone() };
            }
            let bar = if text[link.start..link.end].contains("\\|") { "\\|" } else { "|" };
            // What is in Trash has no file, so only its name is left.
            self.names.link(id, title, bar).unwrap_or_else(|| title.clone())
        }))
    }
}

/// Every table with my data, Trash included. Search is made from the rest.
fn everything(conn: &Connection) -> Result<Value> {
    let tables = conn
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name NOT LIKE 'search%' ORDER BY name")?
        .query_map([], |row| row.get::<_, String>(0))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let mut all = Map::new();
    for table in tables {
        let mut query = conn.prepare(&format!("SELECT * FROM \"{table}\""))?;
        let columns: Vec<String> = query.column_names().map(String::from).collect();
        let rows = query
            .query_map([], |row| {
                columns
                    .iter()
                    .enumerate()
                    .map(|(i, column)| {
                        let value = match row.get_ref(i)? {
                            ValueRef::Integer(whole) => json!(whole),
                            ValueRef::Real(number) => json!(number),
                            ValueRef::Text(text) => json!(String::from_utf8_lossy(text)),
                            ValueRef::Null | ValueRef::Blob(_) => Value::Null,
                        };
                        Ok((column.clone(), value))
                    })
                    .collect::<rusqlite::Result<Map<_, _>>>()
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        all.insert(table, json!(rows));
    }
    Ok(Value::Object(all))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_names_are_safe_and_unique() {
        assert_eq!(file_name("a/b: \"c\"? [[x]]", 90), "a b c x");
        assert_eq!(file_name("...", 90), "Untitled");
        assert_eq!(file_name("con", 90), "con file");
        assert_eq!(file_name("com1.txt", 90), "com1.txt file");
        assert_eq!(file_name("เขียนคู่มือ", 90), "เขียนคู่มือ");
        let mut names = Names { file: HashMap::new(), used: HashSet::new() };
        for (id, title) in [("1", "Plan"), ("2", "plan"), ("3", "Plan?")] {
            names.take(id, title);
        }
        assert_eq!([&names.file["1"], &names.file["2"], &names.file["3"]], ["Plan", "plan 2", "Plan 3"]);
    }
}
