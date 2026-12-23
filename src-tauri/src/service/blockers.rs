//! Tasks that wait for other tasks. What a task waits for is a value of that task,
//! like its tags, so it is logged there and comes back with Undo.

use rusqlite::params;

use super::change::{Change, Row};
use crate::error::{AppError, Result};
use crate::model::ItemKind;

/// The name of the value in the log.
pub(super) const KEY: &str = "blockedBy";

pub(super) fn add(change: &Change, task: &str, blocker: &str) -> Result<()> {
    change.text(ItemKind::Task, blocker, "id")?;
    if task == blocker {
        return Err(AppError::invalid("A task cannot wait for itself."));
    }
    let mut blockers = of(change, task)?;
    if blockers.iter().any(|id| id == blocker) {
        return Ok(());
    }
    if let Some(chain) = chain(change, blocker, task)? {
        return Err(AppError::invalid(in_a_circle(change, &chain)?));
    }
    blockers.push(blocker.into());
    set(change, task, &blockers)
}

pub(super) fn remove(change: &Change, task: &str, blocker: &str) -> Result<()> {
    let mut blockers = of(change, task)?;
    blockers.retain(|id| id != blocker);
    set(change, task, &blockers)
}

fn of(change: &Change, task: &str) -> Result<Vec<String>> {
    let sql = "SELECT blocker_id FROM dependency WHERE blocked_id = ? ORDER BY blocker_id";
    let mut query = change.tx.prepare_cached(sql)?;
    Ok(query.query_map([task], |row| row.get(0))?.collect::<rusqlite::Result<_>>()?)
}

/// Undo comes here too. It only brings back what was fine before.
pub(super) fn set(change: &Change, task: &str, blockers: &[String]) -> Result<()> {
    let before = of(change, task)?;
    let mut after = blockers.to_vec();
    after.sort();
    if before == after {
        return Ok(());
    }
    change.tx.execute("DELETE FROM dependency WHERE blocked_id = ?", [task])?;
    let mut insert =
        change.tx.prepare_cached("INSERT INTO dependency (blocked_id, blocker_id) VALUES (?, ?)")?;
    for blocker in &after {
        insert.execute(params![task, blocker])?;
    }
    let values = |ids: Vec<String>| Row::from_iter([(KEY.to_string(), ids.into())]);
    change.log_values(ItemKind::Task, task, values(before), values(after))
}

/// The shortest row of tasks from one to another, each waiting for the next. Tasks in
/// Trash count, or bringing one back could close a circle.
fn chain(change: &Change, from: &str, to: &str) -> Result<Option<Vec<String>>> {
    let mut query =
        change.tx.prepare_cached("SELECT blocker_id FROM dependency WHERE blocked_id = ? ORDER BY 1")?;
    // Each task found, and the place in this list of the one that waits for it.
    let mut found: Vec<(String, usize)> = vec![(from.into(), 0)];
    let mut seen = std::collections::HashSet::from([from.to_string()]);
    let mut at = 0;
    while at < found.len() {
        if found[at].0 == to {
            let mut chain = vec![to.to_string()];
            while at != 0 {
                at = found[at].1;
                chain.push(found[at].0.clone());
            }
            chain.reverse();
            return Ok(Some(chain));
        }
        let next =
            query.query_map([&found[at].0], |row| row.get(0))?.collect::<rusqlite::Result<Vec<String>>>()?;
        for id in next {
            if seen.insert(id.clone()) {
                found.push((id, at));
            }
        }
        at += 1;
    }
    Ok(None)
}

fn in_a_circle(change: &Change, chain: &[String]) -> Result<String> {
    let mut names = Vec::new();
    for id in chain {
        let sql = "SELECT title, id IN (SELECT id FROM live_task) FROM task WHERE id = ?";
        let (title, shows): (String, bool) =
            change.tx.query_row(sql, [id], |row| Ok((row.get(0)?, row.get(1)?)))?;
        names.push(format!("“{title}”{}", if shows { "" } else { " in Trash" }));
    }
    let (first, last) = (&names[0], &names[names.len() - 1]);
    let through = match &names[1..names.len() - 1] {
        [] => String::new(),
        [one] => format!(" through {one}"),
        [one, rest @ ..] => format!(" through {one} and {} more", rest.len()),
    };
    Ok(format!("{first} already waits for {last}{through}. The other way around too would go in a circle."))
}
