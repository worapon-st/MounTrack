//! What the agent can do: look things up, and suggest. There is no tool that deletes, and
//! none that changes anything by itself.

use std::fmt::Write as _;

use rusqlite::Connection;
use serde_json::{Map, Value, json};

use super::sight::Sight;
use super::turn::Call;
use crate::day::Day;
use crate::error::{AppError, ErrorKind, Result};
use crate::model::{
    Action, AiApi, FieldValue, ItemKind, ItemRef, List, Priority, StatusCategory, Tag, Task, TaskEdit,
};
use crate::service::agent::{self, Job, Use};
use crate::service::suggestions::{self, Wanted};
use crate::service::{self, links};

/// What one use of a tool gives back at most. A model on this computer has little room.
const PAGE: usize = 12_000;
const LINES: usize = 50;

struct Tool {
    name: &'static str,
    about: &'static str,
    fields: &'static [(&'static str, &'static str, &'static str)],
    required: &'static [&'static str],
}

const TASK_FIELDS: [(&str, &str, &str); 8] = [
    ("description", "string", "Markdown. Replaces the whole text."),
    ("status", "string", "The name of a status of its list"),
    ("priority", "string", "urgent, high, normal, low or none"),
    ("start", "string", "YYYY-MM-DD. Empty takes it away"),
    ("due", "string", "YYYY-MM-DD. Empty takes it away"),
    ("due_time", "string", "HH:MM. Empty takes it away"),
    ("estimate_minutes", "integer", "0 takes it away"),
    ("add_tags", "array", "Names of tags"),
];
const REASON: (&str, &str, &str) = ("reason", "string", "Why, in one short sentence for the user");

const TOOLS: [Tool; 8] = [
    Tool {
        name: "search",
        about: "Find tasks, docs and notes that have all these words. A few letters of a word are enough.",
        fields: &[("query", "string", "The words to look for")],
        required: &["query"],
    },
    Tool {
        name: "list_tasks",
        about: "List tasks, those that are due first at the top. Without arguments: every open task.",
        fields: &[
            ("place_id", "string", "Only in this list, folder or space, by id"),
            ("state", "string", "open (the default), notStarted, active, done, cancelled or all"),
            ("due_from", "string", "YYYY-MM-DD"),
            ("due_to", "string", "YYYY-MM-DD. The day before today gives overdue tasks"),
            ("offset", "integer", "To see more: how many to skip"),
        ],
        required: &[],
    },
    Tool {
        name: "get_task",
        about: "Read one task: its details, description, checklist, subtasks and comments.",
        fields: &[("id", "string", "The id of the task")],
        required: &["id"],
    },
    Tool {
        name: "get_doc",
        about: "Read one doc.",
        fields: &[("id", "string", "The id of the doc"), ("from", "integer", "To read on: where to start")],
        required: &["id"],
    },
    Tool {
        name: "create_task",
        about: "Suggest a new task in a list, or a subtask of a task. The user approves or rejects it.",
        fields: &[
            ("title", "string", "Short, and starts with a verb"),
            ("list_id", "string", "The list it goes in. Leave out for a subtask"),
            ("parent_id", "string", "The task it is a subtask of"),
            ("note_id", "string", "The note it is made from, if any"),
            REASON,
        ],
        required: &["title", "reason"],
    },
    Tool {
        name: "update_task",
        about: "Suggest changes to one task. Give only what should change. The user approves or rejects it.",
        fields: &[
            ("id", "string", "The id of the task"),
            ("title", "string", "A new title"),
            ("remove_tags", "array", "Names of tags"),
            ("list_id", "string", "Move it to this list"),
            ("waits_for", "string", "The id of a task that has to be done first"),
            REASON,
        ],
        required: &["id", "reason"],
    },
    Tool {
        name: "create_doc",
        about: "Suggest a new doc. The user approves or rejects it.",
        fields: &[
            ("title", "string", "The title"),
            ("body", "string", "Markdown, without the title"),
            ("parent_id", "string", "The doc it goes inside, if any"),
            REASON,
        ],
        required: &["title", "body", "reason"],
    },
    Tool {
        name: "append_to_doc",
        about: "Suggest text to add at the end of a doc. The user approves or rejects it.",
        fields: &[
            ("id", "string", "The id of the doc"),
            ("text", "string", "Markdown"),
            ("note_id", "string", "To add a note as it is: the id of the note, without text"),
            REASON,
        ],
        required: &["id", "reason"],
    },
];

/// The tools in the words of a server.
pub fn all(api: AiApi) -> Vec<Value> {
    TOOLS
        .iter()
        .map(|tool| {
            let more: &[_] =
                if tool.name.ends_with("_task") && tool.name != "get_task" { &TASK_FIELDS } else { &[] };
            let properties: Map<String, Value> = tool
                .fields
                .iter()
                .chain(more)
                .map(|(name, kind, about)| {
                    let mut field = json!({ "type": kind, "description": about });
                    if *kind == "array" {
                        field["items"] = json!({ "type": "string" });
                    }
                    (name.to_string(), field)
                })
                .collect();
            let schema = json!({ "type": "object", "properties": properties, "required": tool.required });
            match api {
                AiApi::OpenAi => super::openai::tool(tool.name, tool.about, schema),
                AiApi::Anthropic => super::anthropic::tool(tool.name, tool.about, schema),
            }
        })
        .collect()
}

/// What the model gave, read with some patience: numbers as text, one tag instead of a list.
struct Input<'a>(&'a Value);

impl Input<'_> {
    /// None when it was left out. Empty means to take something away.
    fn text(&self, name: &str) -> Option<String> {
        match &self.0[name] {
            Value::String(text) => Some(text.clone()),
            Value::Number(number) => Some(number.to_string()),
            Value::Null if self.0.get(name).is_some() => Some(String::new()),
            _ => None,
        }
    }

    fn filled(&self, name: &str) -> Option<String> {
        self.text(name).map(|text| text.trim().to_string()).filter(|text| !text.is_empty())
    }

    fn needed(&self, name: &str) -> Result<String> {
        self.filled(name).ok_or_else(|| AppError::invalid(format!("{name} is missing.")))
    }

    fn number(&self, name: &str) -> Result<Option<usize>> {
        let Some(text) = self.filled(name) else { return Ok(None) };
        let number = text.parse::<f64>().ok().filter(|number| *number >= 0.0 && *number < 1e9);
        number
            .map(|number| Some(number as usize))
            .ok_or_else(|| AppError::invalid(format!("{name} has to be a number.")))
    }

    fn names(&self, name: &str) -> Vec<String> {
        let all: Vec<&str> = match &self.0[name] {
            Value::Array(all) => all.iter().filter_map(Value::as_str).collect(),
            Value::String(one) => one.split(',').collect(),
            _ => Vec::new(),
        };
        all.into_iter()
            .map(|name| name.trim().trim_start_matches('#').to_string())
            .filter(|name| !name.is_empty())
            .collect()
    }

    fn day(&self, name: &str) -> Result<Option<String>> {
        let Some(day) = self.filled(name) else { return Ok(None) };
        Day::read(&day)
            .map(|_| Some(day))
            .ok_or_else(|| AppError::invalid(format!("{name} has to be a day like 2026-12-31.")))
    }
}

/// Does what the model asks for and writes it down. The answer for the model is in there, also
/// when it went wrong. Returns the id of the suggestion it made, if any.
pub fn run(conn: &mut Connection, job: &Job, call: &Call) -> Result<Option<String>> {
    let mut done = Use { call_id: call.id.clone(), tool: call.name.clone(), ..Use::default() };
    let mut wanted = None;
    let sight = Sight::new(conn, &job.scope)?;
    let input = Input(&call.input);
    let result = match call.name.as_str() {
        "search" => search(&sight, &input, &mut done),
        "list_tasks" => list_tasks(&sight, &input, &mut done),
        "get_task" => get_task(&sight, &input, &mut done),
        "get_doc" => get_doc(&sight, &input, &mut done),
        "create_task" | "update_task" | "create_doc" | "append_to_doc" => {
            done.about = input.filled("title").unwrap_or_default();
            suggest(&sight, job, call.name.as_str(), &input).map(|found| {
                        done.about.clone_from(&found.title);
                        wanted = Some(found);
                        "Suggested. Nothing has changed yet: the user sees it and approves or rejects it. A new item has no id before that.".into()
                    })
        }
        _ => Err(AppError::invalid("There is no such tool.")),
    };
    match result {
        Ok(output) => done.output = output,
        Err(error) if error.kind == ErrorKind::Invalid => {
            done.output = error.message;
            done.failed = true;
        }
        Err(error) => return Err(error),
    }
    agent::save_use(conn, &job.id, done, wanted.as_ref())
}

fn item(kind: ItemKind, id: &str) -> ItemRef {
    ItemRef { kind, id: id.into() }
}

/// Notes that the model saw an item, and how it was then.
fn saw(sight: &Sight, done: &mut Use, seen: ItemRef) -> Result<()> {
    if let Some(version) = suggestions::version(sight.conn, &seen)? {
        done.items.push((seen, version));
    }
    Ok(())
}

fn search(sight: &Sight, input: &Input, done: &mut Use) -> Result<String> {
    done.about = input.needed("query")?;
    let mut out = String::new();
    let mut shown = 0;
    for hit in service::search(sight.conn, &done.about, 300)? {
        if !sight.sees(&hit.item)? {
            continue;
        }
        if shown == 20 {
            out.push_str("There is more. Use more words.\n");
            break;
        }
        shown += 1;
        let kind = match hit.item.kind {
            ItemKind::Task => "task",
            ItemKind::Doc => "doc",
            _ => "note",
        };
        let _ = write!(out, "- {kind} {}: {}", hit.item.id, quoted(&hit.title));
        out.push_str(&if hit.text.is_empty() { "\n".into() } else { format!(" … {}\n", hit.text) });
        saw(sight, done, hit.item)?;
    }
    Ok(if out.is_empty() { "Nothing found.".into() } else { out })
}

/// A title on one line. A note has none.
fn quoted(title: &str) -> String {
    if title.is_empty() { String::new() } else { Value::from(title).to_string() }
}

fn status<'a>(sight: &'a Sight, task: &Task) -> Option<&'a crate::model::Status> {
    sight.structure.statuses.iter().find(|status| status.id == task.status_id)
}

/// What a task is, on one line.
fn facts(sight: &Sight, task: &Task) -> String {
    let mut facts = Vec::new();
    if let Some(status) = status(sight, task) {
        facts.push(status.name.clone());
    }
    if task.priority != Priority::None {
        facts.push(format!("priority {}", service::word(task.priority).unwrap_or_default()));
    }
    let time = task.due_time.as_ref().map(|time| format!(" {time}")).unwrap_or_default();
    facts.extend(task.start_date.as_ref().map(|day| format!("starts {day}")));
    facts.extend(task.due_date.as_ref().map(|day| format!("due {day}{time}")));
    facts.extend(task.estimate_minutes.map(|minutes| format!("estimate {minutes} min")));
    let tags = names(&sight.structure.tags, &task.tags);
    if !tags.is_empty() {
        facts.push(tags.iter().map(|tag| format!("#{tag}")).collect::<Vec<_>>().join(" "));
    }
    facts.join(", ")
}

fn names<'a>(all: &'a [Tag], ids: &[String]) -> Vec<&'a str> {
    all.iter().filter(|tag| ids.contains(&tag.id)).map(|tag| tag.name.as_str()).collect()
}

fn list_tasks(sight: &Sight, input: &Input, done: &mut Use) -> Result<String> {
    let place = input.filled("place_id");
    let inside = |list: &List| match &place {
        Some(id) => list.id == *id || list.space_id == *id || list.folder_id.as_ref() == Some(id),
        None => true,
    };
    if let Some(id) = &place {
        let structure = &sight.structure;
        let folders = structure.folders.iter().map(|folder| (&folder.id, &folder.name));
        let spaces = structure.spaces.iter().map(|space| (&space.id, &space.name));
        let lists = structure.lists.iter().map(|list| (&list.id, &list.name));
        let seen = structure.lists.iter().any(|list| inside(list) && sight.sees_list(&list.id));
        let name = folders.chain(spaces).chain(lists).find(|(known, _)| *known == id).filter(|_| seen);
        done.about = name
            .ok_or_else(|| AppError::invalid("There is no such place among what you may see."))?
            .1
            .clone();
    }
    let state = input.filled("state").unwrap_or_else(|| "open".into());
    let known = ["open", "all", "notStarted", "active", "done", "cancelled"];
    if !known.contains(&state.as_str()) {
        return Err(AppError::invalid(format!("state is one of {}.", known.join(", "))));
    }
    let (from, to) = (input.day("due_from")?, input.day("due_to")?);
    let mut found: Vec<Task> = service::tasks(sight.conn, None)?;
    found.retain(|task| {
        let category = status(sight, task).map(|status| status.category);
        let open = matches!(category, Some(StatusCategory::NotStarted | StatusCategory::Active));
        let word = category.and_then(|category| service::word(category).ok());
        let due = task.due_date.as_deref();
        sight.sees_task(task)
            && (place.is_none() || sight.list_of(&task.list_id).is_some_and(inside))
            && (state == "all" || (state == "open" && open) || word.as_deref() == Some(state.as_str()))
            && from.as_deref().is_none_or(|from| due.is_some_and(|due| due >= from))
            && to.as_deref().is_none_or(|to| due.is_some_and(|due| due <= to))
    });
    // Without a date last. The order of my own is kept within a day.
    found.sort_by(|a, b| (a.due_date.is_none(), &a.due_date).cmp(&(b.due_date.is_none(), &b.due_date)));
    let skip = input.number("offset")?.unwrap_or_default();
    let mut out = format!("{} {}.\n", found.len(), if found.len() == 1 { "task" } else { "tasks" });
    let mut shown = 0;
    for task in found.iter().skip(skip).take(LINES) {
        let list = sight.list_of(&task.list_id).map(|list| sight.place(list)).unwrap_or_default();
        let of = if task.parent_id.is_some() { " (subtask)" } else { "" };
        let _ =
            writeln!(out, "- {}: {}{of}, {}, in {list}", task.id, quoted(&task.title), facts(sight, task));
        saw(sight, done, item(ItemKind::Task, &task.id))?;
        shown += 1;
        if out.len() > PAGE {
            break;
        }
    }
    if skip + shown < found.len() {
        let _ = writeln!(out, "There are more. Go on with offset {}.", skip + shown);
    }
    Ok(out)
}

/// A piece of a long text that ends at a letter, and where it stops when it is not the end.
fn piece(text: &str, from: usize) -> (&str, Option<usize>) {
    let start = (0..=from.min(text.len())).rev().find(|at| text.is_char_boundary(*at)).unwrap_or_default();
    let rest = &text[start..];
    if rest.len() <= PAGE {
        return (rest, None);
    }
    let end = (0..=PAGE).rev().find(|at| rest.is_char_boundary(*at)).unwrap_or_default();
    (&rest[..end], Some(start + end))
}

fn get_task(sight: &Sight, input: &Input, done: &mut Use) -> Result<String> {
    let task = sight.task(&input.needed("id")?)?;
    done.about.clone_from(&task.title);
    let detail = service::task_detail(sight.conn, &task.id)?;
    let list = sight.list_of(&task.list_id);
    let mut out = format!("Task {}: {}\n", task.id, quoted(&task.title));
    if let Some(list) = list {
        let _ = writeln!(out, "In {} (list {})", sight.place(list), list.id);
    }
    let _ = writeln!(out, "{}", facts(sight, &task));
    let title = |id: &String| links::title(sight.conn, &item(ItemKind::Task, id));
    if let Some(parent) = &task.parent_id {
        let _ = writeln!(out, "Subtask of {parent}: {}", quoted(&title(parent)?.unwrap_or_default()));
    }
    for blocker in &task.blocked_by {
        let _ = writeln!(out, "Waits for {blocker}: {}", quoted(&title(blocker)?.unwrap_or_default()));
    }
    for field in &sight.structure.fields {
        let Some(value) = task.fields.get(&field.id) else { continue };
        let value = match value {
            FieldValue::Checkbox(yes) => if *yes { "yes" } else { "no" }.into(),
            FieldValue::Number(number) => number.to_string(),
            FieldValue::Text(text) => text.clone(),
            FieldValue::Choices(ids) => {
                let chosen = field.options.iter().filter(|option| ids.contains(&option.id));
                chosen.map(|option| option.name.as_str()).collect::<Vec<_>>().join(", ")
            }
        };
        let _ = writeln!(out, "{}: {value}", field.name);
    }
    let (text, more) = piece(&detail.description, 0);
    if !text.trim().is_empty() {
        let _ = writeln!(out, "\nDescription:\n{text}");
        if more.is_some() {
            out.push_str("(The rest of the description is left out.)\n");
        }
    }
    if !detail.checklist.is_empty() {
        out.push_str("\nChecklist:\n");
        for step in &detail.checklist {
            let _ = writeln!(out, "- [{}] {}", if step.done { "x" } else { " " }, step.text);
        }
    }
    let ids: Vec<String> = sight
        .conn
        .prepare_cached("SELECT id FROM live_task WHERE parent_id = ? ORDER BY sort_key, id")?
        .query_map([&task.id], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    let mut subtasks = service::tasks(sight.conn, Some(&ids.into_iter().collect()))?;
    subtasks.retain(|subtask| sight.sees_task(subtask));
    if !subtasks.is_empty() {
        out.push_str("\nSubtasks:\n");
        for subtask in &subtasks {
            let _ = writeln!(out, "- {}: {}, {}", subtask.id, quoted(&subtask.title), facts(sight, subtask));
        }
    }
    let comments = service::comments(sight.conn, &task.id)?;
    if !comments.is_empty() {
        out.push_str("\nThe last comments:\n");
        for (at, text) in comments.iter().skip(comments.len().saturating_sub(10)) {
            let _ = writeln!(out, "- {at}: {}", piece(text, 0).0);
        }
    }
    saw(sight, done, item(ItemKind::Task, &task.id))?;
    Ok(out)
}

fn get_doc(sight: &Sight, input: &Input, done: &mut Use) -> Result<String> {
    let doc = sight.doc(&input.needed("id")?)?;
    done.about.clone_from(&doc.title);
    let body = service::doc_detail(sight.conn, &doc.id)?.body;
    let (text, more) = piece(&body, input.number("from")?.unwrap_or_default());
    let mut out = format!("Doc {}: {}\n", doc.id, quoted(&doc.title));
    let inside: Vec<_> =
        sight.structure.docs.iter().filter(|other| other.parent_id.as_ref() == Some(&doc.id)).collect();
    if !inside.is_empty() {
        let names: Vec<_> = inside.iter().map(|doc| format!("{} {}", doc.id, quoted(&doc.title))).collect();
        let _ = writeln!(out, "Docs inside it: {}", names.join("; "));
    }
    let _ = write!(out, "\n{text}");
    if let Some(at) = more {
        let _ = write!(out, "\n(The doc goes on. Read on with from {at}.)");
    }
    if body.trim().is_empty() {
        out.push_str("(It is empty.)");
    }
    saw(sight, done, item(ItemKind::Doc, &doc.id))?;
    Ok(out)
}

/// The model decides on what it read. When that is not what the item says now, it reads again.
fn check_read(sight: &Sight, job: &Job, about: &ItemRef, needs_text: bool) -> Result<()> {
    let read = agent::version_read(sight.conn, &job.id, about, needs_text)?;
    let tool = if about.kind == ItemKind::Doc { "get_doc" } else { "get_task" };
    if read.is_none() && needs_text {
        return Err(AppError::invalid(format!("Read it with {tool} first, because this replaces its text.")));
    }
    if read.is_some() && read != suggestions::version(sight.conn, about)? {
        return Err(AppError::invalid(format!(
            "The user changed it after you read it. Read it again with {tool}."
        )));
    }
    Ok(())
}

fn suggest(sight: &Sight, job: &Job, tool: &str, input: &Input) -> Result<Wanted> {
    let action = match tool {
        "create_task" => create_task(sight, input)?,
        "update_task" => {
            let task = sight.task(&input.needed("id")?)?;
            let edits = edits(sight, input, &task.list_id, Some(&task))?;
            if edits.is_empty() {
                return Err(AppError::invalid(
                    "Nothing would change. The task already is like that, or nothing was given.",
                ));
            }
            let rewrites = edits.iter().any(|edit| matches!(edit, TaskEdit::Description(_)));
            check_read(sight, job, &item(ItemKind::Task, &task.id), rewrites)?;
            Action::EditTasks { ids: vec![task.id], edits }
        }
        "create_doc" => {
            let parent_id = input.filled("parent_id");
            match &parent_id {
                Some(parent) => {
                    sight.doc(parent)?;
                }
                None if !sight.sees_docs() => {
                    return Err(AppError::invalid("You may not see the docs, so you cannot suggest one."));
                }
                None => {}
            }
            Action::CreateDoc { parent_id, title: input.needed("title")?, body: input.needed("body")? }
        }
        _ => {
            let doc = sight.doc(&input.needed("id")?)?;
            check_read(sight, job, &item(ItemKind::Doc, &doc.id), false)?;
            match input.filled("note_id") {
                Some(note) => {
                    sight.note(&note)?;
                    Action::MessageToDoc { id: note, doc_id: doc.id.clone() }
                }
                None => Action::AppendToDoc { id: doc.id.clone(), text: input.needed("text")? },
            }
        }
    };
    let title = suggestions::title_of(sight.conn, &action)?;
    let reason: String = input.filled("reason").unwrap_or_default().chars().take(300).collect();
    Ok(Wanted { title, reason, action })
}

fn create_task(sight: &Sight, input: &Input) -> Result<Action> {
    let title = input.needed("title")?;
    if let Some(parent) = input.filled("parent_id") {
        let parent = sight.task(&parent)?;
        let edits = edits(sight, input, &parent.list_id, None)?;
        return Ok(Action::CreateTask { list_id: parent.list_id, parent_id: Some(parent.id), title, edits });
    }
    let seen: Vec<&List> = sight.structure.lists.iter().filter(|list| sight.sees_list(&list.id)).collect();
    let list_id = match input.filled("list_id") {
        Some(id) => sight.list(&id)?.id.clone(),
        None if seen.len() == 1 => seen[0].id.clone(),
        None => {
            let names: Vec<_> =
                seen.iter().take(30).map(|list| format!("{} = {}", list.id, sight.place(list))).collect();
            return Err(AppError::invalid(format!(
                "list_id is missing. The lists are: {}",
                names.join("; ")
            )));
        }
    };
    let edits = edits(sight, input, &list_id, None)?;
    Ok(match input.filled("note_id") {
        Some(id) => {
            sight.note(&id)?;
            Action::MessageToTask { id, list_id, title, edits }
        }
        None => Action::CreateTask { list_id, parent_id: None, title, edits },
    })
}

/// The changes to a task. What it already is, is left out.
fn edits(sight: &Sight, input: &Input, list_id: &str, task: Option<&Task>) -> Result<Vec<TaskEdit>> {
    let mut edits = Vec::new();
    let mut list_id = list_id.to_string();
    if let Some(task) = task {
        if let Some(title) = input.filled("title").filter(|title| *title != task.title) {
            edits.push(TaskEdit::Title(title));
        }
        if let Some(list) = input.filled("list_id").filter(|list| *list != task.list_id) {
            list_id.clone_from(&sight.list(&list)?.id);
            edits.push(TaskEdit::List(list));
        }
    }
    // An empty text would take away what I wrote. That is as good as deleting it.
    edits.extend(input.filled("description").map(TaskEdit::Description));
    if let Some(name) = input.filled("status") {
        let list = sight.list_of(&list_id).ok_or_else(|| AppError::invalid("There is no such list."))?;
        let set = sight.statuses(list);
        let found = set.iter().find(|status| status.name.to_lowercase() == name.to_lowercase());
        let by_category =
            || set.iter().find(|status| service::word(status.category).is_ok_and(|word| word == name));
        let Some(status) = found.or_else(by_category) else {
            let names: Vec<_> = set.iter().map(|status| status.name.as_str()).collect();
            return Err(AppError::invalid(format!("Its list has these statuses: {}.", names.join(", "))));
        };
        if task.is_none_or(|task| task.status_id != status.id) {
            edits.push(TaskEdit::Status(status.id.clone()));
        }
    }
    if let Some(word) = input.filled("priority") {
        let priority: Priority = serde_json::from_value(word.to_lowercase().into())
            .map_err(|_| AppError::invalid("priority is urgent, high, normal, low or none."))?;
        if task.map_or(Priority::None, |task| task.priority) != priority {
            edits.push(TaskEdit::Priority(priority));
        }
    }
    let is = |of: fn(&Task) -> &Option<String>| task.and_then(|task| of(task).clone());
    if input.text("start").is_some() {
        let day = input.day("start")?;
        if day != is(|task| &task.start_date) {
            edits.push(TaskEdit::Start(day));
        }
    }
    if input.text("due").is_some() {
        let day = input.day("due")?;
        if day != is(|task| &task.due_date) {
            edits.push(TaskEdit::Due(day));
        }
    }
    if input.text("due_time").is_some() {
        let time = input.filled("due_time");
        if time != is(|task| &task.due_time) {
            edits.push(TaskEdit::DueTime(time));
        }
    }
    if input.text("estimate_minutes").is_some() {
        let minutes =
            input.number("estimate_minutes")?.filter(|minutes| *minutes > 0).map(|minutes| minutes as u32);
        if minutes != task.and_then(|task| task.estimate_minutes) {
            edits.push(TaskEdit::Estimate(minutes));
        }
    }
    let tag = |name: &String| {
        sight
            .structure
            .tags
            .iter()
            .find(|tag| tag.name.to_lowercase() == name.to_lowercase())
            .map(|tag| tag.id.clone())
    };
    let has =
        |id: &Option<String>| id.as_ref().is_some_and(|id| task.is_some_and(|task| task.tags.contains(id)));
    edits.extend(input.names("add_tags").into_iter().filter(|name| !has(&tag(name))).map(TaskEdit::AddTag));
    if task.is_some() {
        let gone = input.names("remove_tags").iter().map(tag).filter(has).flatten().collect::<Vec<_>>();
        edits.extend(gone.into_iter().map(TaskEdit::RemoveTag));
        if let Some(blocker) = input.filled("waits_for") {
            edits.push(TaskEdit::AddBlocker(sight.task(&blocker)?.id));
        }
    }
    Ok(edits)
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn no_tool_deletes_and_every_change_needs_a_reason() {
        for api in [AiApi::OpenAi, AiApi::Anthropic] {
            let tools = all(api);
            assert_eq!(tools.len(), 8);
            let words = serde_json::to_string(&tools).unwrap();
            assert!(!words.contains("delete") && !words.contains("trash"), "{words}");
            assert!(words.len() < 6_500, "{} is a lot to send with every question", words.len());
        }
        for tool in TOOLS.iter().filter(|tool| tool.about.starts_with("Suggest")) {
            assert!(tool.required.contains(&"reason"), "{}", tool.name);
        }
    }

    #[test]
    fn a_long_text_is_cut_between_letters() {
        let text = "ภาษา ".repeat(4000);
        let (mut at, mut all) = (0, String::new());
        loop {
            let (part, more) = piece(&text, at);
            all.push_str(part);
            let Some(next) = more else { break };
            at = next;
        }
        assert_eq!(all, text);
        assert_eq!(piece("abc", 99), ("", None));
    }

    #[test]
    fn arguments_are_read_with_patience() {
        let value = json!({ "a": 5, "b": null, "c": " x ", "d": "one, #two", "e": ["#three"], "f": "2026-02-30", "g": "7" });
        let input = Input(&value);
        assert_eq!(
            (input.text("a").as_deref(), input.text("b").as_deref(), input.text("z")),
            (Some("5"), Some(""), None)
        );
        assert_eq!((input.filled("c").as_deref(), input.filled("b")), (Some("x"), None));
        assert_eq!(
            (input.names("d"), input.names("e")),
            (vec!["one".into(), "two".into()], vec!["three".into()])
        );
        assert!(input.day("f").is_err());
        assert_eq!((input.number("g").unwrap(), input.number("c").is_err()), (Some(7), true));
    }
}
