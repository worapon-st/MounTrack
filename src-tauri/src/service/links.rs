//! `[[task:ID|label]]` and `[[doc:ID|label]]` in a text. The ID is what counts, so
//! renaming never breaks a link. `![[list:ID|label]]` shows the tasks of a list.

use rusqlite::{Connection, OptionalExtension, params};

use super::change::{from_word, word};
use super::read;
use crate::error::Result;
use crate::model::{Backlink, ItemKind, ItemRef, Link};

/// One link as it is written. `start` and `end` are positions in the text.
#[derive(Debug, PartialEq)]
pub(crate) struct Written<'a> {
    pub start: usize,
    pub end: usize,
    pub embed: bool,
    pub item: ItemRef,
    pub label: &'a str,
}

pub(crate) fn find(text: &str) -> Vec<Written<'_>> {
    let mut found = Vec::new();
    let mut at = 0;
    while let Some(open) = text[at..].find("[[").map(|i| at + i) {
        at = open + 2;
        let Some(close) = text[at..].find("]]").map(|i| at + i) else { break };
        let Some(link) = read_one(text, open, close) else { continue };
        at = link.end;
        found.push(link);
    }
    found
}

fn read_one(text: &str, open: usize, close: usize) -> Option<Written<'_>> {
    let (target, label) = text[open + 2..close].split_once('|')?;
    // In a table the bar has a backslash before it.
    let (kind, id) = target.trim_end_matches('\\').split_once(':')?;
    let kind = match kind {
        "task" => ItemKind::Task,
        "doc" => ItemKind::Doc,
        "list" => ItemKind::List,
        _ => return None,
    };
    let plain = !id.is_empty() && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
    if !plain || label.contains('\n') {
        return None;
    }
    let embed = text[..open].ends_with('!');
    let start = if embed { open - 1 } else { open };
    Some(Written { start, end: close + 2, embed, item: ItemRef { kind, id: id.into() }, label })
}

/// The text with every link replaced.
pub(crate) fn replace(text: &str, mut with: impl FnMut(&Written) -> String) -> String {
    let mut out = String::with_capacity(text.len());
    let mut at = 0;
    for link in find(text) {
        out.push_str(&text[at..link.start]);
        out.push_str(&with(&link));
        at = link.end;
    }
    out.push_str(&text[at..]);
    out
}

/// The name an item has now, also when it is in Trash.
pub(crate) fn title(conn: &Connection, item: &ItemRef) -> Result<Option<String>> {
    let sql = match item.kind {
        ItemKind::Task => "SELECT title FROM task WHERE id = ?",
        ItemKind::Doc => "SELECT title FROM doc WHERE id = ?",
        ItemKind::List => "SELECT name FROM list WHERE id = ?",
        _ => return Ok(None),
    };
    Ok(conn.prepare_cached(sql)?.query_row([&item.id], |row| row.get(0)).optional()?)
}

/// The text the way I read it, with the current name in place of each link.
pub(crate) fn readable(conn: &Connection, text: &str) -> Result<String> {
    let mut failed = None;
    let read = replace(text, |link| match title(conn, &link.item) {
        Ok(name) => name.unwrap_or_else(|| link.label.into()),
        Err(error) => {
            failed = Some(error);
            String::new()
        }
    });
    failed.map_or(Ok(read), Err)
}

/// Writes down what a text links to.
pub(super) fn save(conn: &Connection, source: &ItemRef, text: &str) -> Result<()> {
    let kind = word(source.kind)?;
    conn.prepare_cached("DELETE FROM link WHERE source_kind = ? AND source_id = ?")?
        .execute(params![kind, source.id])?;
    for link in find(text) {
        if !link.embed && link.item.kind != ItemKind::List && link.item != *source {
            conn.prepare_cached(
                "INSERT OR IGNORE INTO link (source_kind, source_id, target_kind, target_id) VALUES (?, ?, ?, ?)",
            )?
            .execute(params![kind, source.id, word(link.item.kind)?, link.item.id])?;
        }
    }
    Ok(())
}

/// Tasks and docs that show, with their text.
const SHOWN: &str = "(SELECT 'task' AS kind, id, title, description AS text FROM live_task
    UNION ALL SELECT 'doc', id, title, body FROM live_doc)";

pub fn backlinks(conn: &Connection, item: &ItemRef) -> Result<Vec<Backlink>> {
    let mut query = conn.prepare_cached(&format!(
        "SELECT source.kind, source.id, source.title, source.text
         FROM link CROSS JOIN {SHOWN} AS source ON source.kind = source_kind AND source.id = source_id
         WHERE target_kind = ? AND target_id = ? ORDER BY source.title COLLATE NOCASE"
    ))?;
    let sources = query
        .query_map(params![word(item.kind)?, item.id], |row| {
            let from = ItemRef { kind: from_word(row.get(0)?)?, id: row.get(1)? };
            Ok((from, row.get(2)?, row.get(3)?))
        })?
        .collect::<rusqlite::Result<Vec<(ItemRef, String, String)>>>()?;
    let from_messages = conn
        .prepare_cached(
            "SELECT id, body FROM live_message
             WHERE CASE ?1 WHEN 'task' THEN task_id WHEN 'doc' THEN doc_id END = ?2 ORDER BY created_at",
        )?
        .query_map(params![word(item.kind)?, item.id], |row| {
            let text: String = row.get(1)?;
            let from = ItemRef { kind: ItemKind::Message, id: row.get(0)? };
            Ok(Ok(Backlink { from, title: String::new(), text: super::search::around(&text, 0, 0) }))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let from_texts = sources.into_iter().map(|(from, title, text)| {
        let at = find(&text).iter().find(|link| link.item == *item).map_or(0, |link| link.start);
        let from_line = text[..at].rfind('\n').map_or(0, |i| i + 1);
        let to_line = text[at..].find('\n').map_or(text.len(), |i| at + i);
        let before = readable(conn, &text[from_line..at])?;
        let line = readable(conn, &text[from_line..to_line])?;
        Ok(Backlink { from, title, text: super::search::around(&line, before.len(), 0) })
    });
    from_texts.chain(from_messages).collect()
}

/// Every link between two items that both show, for the graph.
pub fn all(conn: &Connection) -> Result<Vec<Link>> {
    read::rows(
        conn,
        &format!(
            "WITH shown AS MATERIALIZED (SELECT kind, id FROM {SHOWN})
             SELECT source_kind, source_id, target_kind, target_id FROM link
             WHERE (source_kind, source_id) IN shown AND (target_kind, target_id) IN shown"
        ),
        |row| {
            Ok(Link {
                from: ItemRef { kind: from_word(row.get(0)?)?, id: row.get(1)? },
                to: ItemRef { kind: from_word(row.get(2)?)?, id: row.get(3)? },
            })
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_links_and_leaves_everything_else_alone() {
        let text = "ดู [[task:01-a|งาน]] and ![[list:l1|List]], | [[doc:d1\\|In a table]] |, [[Not a link]], [[doc:|x]], [[doc:a b|x]] [[";
        let found = find(text);
        let ids: Vec<_> = found.iter().map(|l| (l.item.id.as_str(), l.label, l.embed)).collect();
        assert_eq!(ids, [("01-a", "งาน", false), ("l1", "List", true), ("d1", "In a table", false)]);
        assert_eq!(replace(text, |l| text[l.start..l.end].into()), text);
        assert_eq!(replace("a [[doc:d|x]]!", |l| l.label.to_uppercase()), "a X!");
    }
}
