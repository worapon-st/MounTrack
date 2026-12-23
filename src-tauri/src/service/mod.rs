//! The only code that writes to the database. The UI and the AI assistant both
//! come through here, so validation, the transaction and the activity entry
//! cannot be skipped.

pub mod agent;
mod blockers;
mod change;
mod check;
mod docs;
mod fields;
mod hashtags;
pub(crate) mod links;
mod messages;
mod order;
mod places;
mod progress;
mod read;
mod repeat;
mod search;
mod statuses;
pub mod suggestions;
mod tags;
mod tasks;
mod time;
mod timeline;
mod trash;
mod undo;
mod views;
pub mod workspace;

use rusqlite::Connection;

pub use change::Actor;
use change::{Change, gone, row, write};
pub use docs::{detail as doc_detail, versions as doc_versions};
pub use links::{all as links, backlinks};
pub use messages::list as messages;
pub use progress::progress;
pub use read::{changes, structure, task_detail, tasks};
pub use search::search;
pub use time::between as time_between;
pub use timeline::{comments, timeline};
pub use trash::list as trash;
pub use undo::{redo, undo};

use crate::error::{AppError, Result};
use crate::model::{Action, Delta, ItemKind, ItemRef};

/// Does one thing to my data, completely or not at all.
pub fn apply(conn: &mut Connection, actor: Actor, action: &Action) -> Result<Delta> {
    // What I approve is still what the agent did.
    let actor = if matches!(action, Action::Approve { .. }) { Actor::Ai } else { actor };
    write(conn, actor, |change| run(change, action))
}

fn run(change: &Change, action: &Action) -> Result<Option<String>> {
    match action {
        Action::CreateSpace { name } => return places::create_space(change, name).map(Some),
        Action::CreateFolder { space_id, name } => {
            return places::create_folder(change, space_id, name).map(Some);
        }
        Action::CreateList { space_id, folder_id, name } => {
            return places::create_list(change, space_id, folder_id.as_deref(), name).map(Some);
        }
        Action::AddResource { item, name, url } => {
            return places::add_resource(change, item, name, url).map(Some);
        }
        Action::CreateTask { list_id, parent_id, title, edits } => {
            return tasks::create(change, list_id, parent_id.as_deref(), title, edits).map(Some);
        }
        Action::AddChecklistItem { task_id, text } => {
            return tasks::add_step(change, task_id, text).map(Some);
        }
        Action::CreateStatus { owner, name, category } => {
            return statuses::create(change, owner, name, *category).map(Some);
        }
        Action::CreateField { owner, name, field_type, options } => {
            return fields::create(change, owner, name, *field_type, options).map(Some);
        }
        Action::CreateFieldOption { field_id, name } => {
            return fields::create_option(change, field_id, name).map(Some);
        }
        Action::CreateView { scope, layout, name, config } => {
            return views::create(change, scope, *layout, name, config).map(Some);
        }
        Action::StartTimer { task_id } => return time::start(change, task_id).map(Some),
        Action::AddTime { task_id, started_at, ended_at } => {
            return time::add(change, task_id, started_at, ended_at).map(Some);
        }
        Action::CreateDoc { parent_id, title, body } => {
            return docs::create(change, parent_id.as_deref(), title, body).map(Some);
        }
        Action::CreateMessage { body } => return messages::create(change, body).map(Some),
        Action::AddComment { task_id, body } => {
            return timeline::add_comment(change, task_id, body).map(Some);
        }
        Action::MessageToTask { id, list_id, title, edits } => {
            return messages::to_task(change, id, list_id, title, edits).map(Some);
        }

        Action::EditMessage { id, body } => messages::edit(change, id, body)?,
        Action::EditComment { id, body } => timeline::edit_comment(change, id, body)?,
        Action::MessageToDoc { id, doc_id } => messages::to_doc(change, id, doc_id)?,
        Action::EditDoc { id, edits } => docs::edit(change, id, edits)?,
        Action::AppendToDoc { id, text } => docs::append(change, id, text)?,
        Action::Rename { item, name } => rename(change, item, name)?,
        Action::Place { item, after } => order::place(change, item.kind, &item.id, after.as_deref())?,
        Action::MoveList { id, space_id, folder_id } => {
            places::move_list(change, id, space_id, folder_id.as_deref())?;
        }
        Action::EditProject { item, edits } => places::edit(change, item, edits)?,
        Action::EditTasks { ids, edits } => tasks::edit(change, ids, edits)?,
        Action::EditChecklistItem { id, text, done } => tasks::edit_step(change, id, text, *done)?,
        Action::StopTimer => time::stop(change)?,
        Action::EditTime { id, started_at, ended_at } => {
            time::edit(change, id, started_at, ended_at.as_deref())?;
        }
        Action::SetStatusCategory { id, category } => statuses::set_category(change, id, *category)?,
        Action::DeleteStatus { id, replacement } => statuses::delete(change, id, replacement)?,
        Action::SetOwnStatuses { list_id, own } => statuses::set_own(change, list_id, *own)?,
        Action::SaveView { id, scope, layout, config } => {
            views::save(change, id.as_deref(), scope, *layout, config)?;
        }
        Action::Delete { items } => trash::delete(change, items)?,
        Action::Restore { items } => trash::restore(change, items)?,
        Action::EmptyTrash => trash::empty(change)?,
        Action::Approve { ids } => suggestions::approve(change, ids)?,
        Action::Reject { ids } => suggestions::reject(change, ids)?,
    }
    Ok(None)
}

/// The name of a plain enum value as JSON, SQL and the UI spell it.
pub(crate) fn word(value: impl serde::Serialize) -> Result<String> {
    change::word(value)
}

fn rename(change: &Change, item: &ItemRef, name: &str) -> Result<()> {
    let what = match item.kind {
        ItemKind::Space => "space",
        ItemKind::Folder => "folder",
        ItemKind::List => "list",
        ItemKind::Status => "status",
        ItemKind::Field => "field",
        ItemKind::FieldOption => "option",
        ItemKind::Resource => "link",
        ItemKind::View => "view",
        ItemKind::Tag => return tags::rename(change, &item.id, name),
        ItemKind::Task
        | ItemKind::ChecklistItem
        | ItemKind::Doc
        | ItemKind::TimeEntry
        | ItemKind::Message
        | ItemKind::Comment
        | ItemKind::Suggestion
        | ItemKind::Conversation => return Err(AppError::invalid("That has a title, not a name.")),
    };
    change.update(item.kind, &item.id, row! { "name": check::name(name, what)? })
}

/// The space an item that belongs to a space or a list is in, and the list if any.
fn owner_columns(change: &Change, owner: &ItemRef) -> Result<(String, Option<String>)> {
    match owner.kind {
        ItemKind::Space => {
            change.text(ItemKind::Space, &owner.id, "id")?;
            Ok((owner.id.clone(), None))
        }
        ItemKind::List => {
            let space = change.text(ItemKind::List, &owner.id, "space_id")?.ok_or_else(gone)?;
            Ok((space, Some(owner.id.clone())))
        }
        _ => Err(AppError::invalid("Only a space or a list can have this.")),
    }
}
