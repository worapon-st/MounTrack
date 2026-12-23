//! Full-text search. The trigram index finds any part of a word of three letters
//! or more. Shorter ones are looked for one text at a time.

use rusqlite::{Connection, OptionalExtension, params, params_from_iter};

use super::change::{from_word, word};
use super::links;
use crate::error::Result;
use crate::model::{ItemKind, ItemRef, SearchHit};

/// Kinds with text of their own to find, where it is, and what still shows.
const SOURCES: [(ItemKind, &str, &str); 4] = [
    (ItemKind::Task, "SELECT title, description FROM task WHERE id = ?", "live_task"),
    (ItemKind::Doc, "SELECT title, body FROM doc WHERE id = ?", "live_doc"),
    (ItemKind::Message, "SELECT '', body FROM message WHERE id = ?", "live_message"),
    (ItemKind::Comment, "SELECT '', body FROM comment WHERE id = ?", "live_comment"),
];

pub(super) fn has_text(kind: ItemKind) -> bool {
    SOURCES.iter().any(|(known, ..)| *known == kind)
}

/// Brings search and links up to date with the text of one item. A new name also
/// changes what the texts that link to it say.
pub(super) fn refresh(conn: &Connection, item: &ItemRef, renamed: bool) -> Result<()> {
    index(conn, item)?;
    if !renamed {
        return Ok(());
    }
    let sources = conn
        .prepare_cached("SELECT source_kind, source_id FROM link WHERE target_kind = ? AND target_id = ?")?
        .query_map(params![word(item.kind)?, item.id], |row| {
            Ok(ItemRef { kind: from_word(row.get(0)?)?, id: row.get(1)? })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    sources.iter().try_for_each(|source| index(conn, source))
}

fn index(conn: &Connection, item: &ItemRef) -> Result<()> {
    let Some((_, text, _)) = SOURCES.iter().find(|(kind, ..)| *kind == item.kind) else { return Ok(()) };
    let found =
        conn.prepare_cached(text)?.query_row([&item.id], |r| Ok((r.get(0)?, r.get(1)?))).optional()?;
    let Some((title, body)): Option<(String, String)> = found else { return Ok(()) };
    // Links between items are for tasks and docs. A message only links to what it became.
    let body = if matches!(item.kind, ItemKind::Message | ItemKind::Comment) {
        body
    } else {
        links::save(conn, item, &body)?;
        links::readable(conn, &body)?
    };
    let kind = word(item.kind)?;
    conn.prepare_cached("INSERT OR IGNORE INTO search_item (kind, id) VALUES (?, ?)")?
        .execute(params![kind, item.id])?;
    let number: i64 = conn
        .prepare_cached("SELECT number FROM search_item WHERE kind = ? AND id = ?")?
        .query_row(params![kind, item.id], |row| row.get(0))?;
    conn.prepare_cached("INSERT OR REPLACE INTO search (rowid, title, body) VALUES (?, ?, ?)")?
        .execute(params![number, title, body])?;
    Ok(())
}

/// Forgets items whose rows are gone.
pub(super) fn forget_removed(conn: &Connection) -> Result<()> {
    for (kind, ..) in SOURCES {
        let (kind, table) = (word(kind)?, super::change::table(kind));
        let gone = format!("kind = '{kind}' AND id NOT IN (SELECT id FROM {table})");
        conn.execute(
            &format!("DELETE FROM search WHERE rowid IN (SELECT number FROM search_item WHERE {gone})"),
            [],
        )?;
        conn.execute(&format!("DELETE FROM search_item WHERE {gone}"), [])?;
        conn.execute(
            &format!(
                "DELETE FROM link WHERE source_kind = '{kind}' AND source_id NOT IN (SELECT id FROM {table})"
            ),
            [],
        )?;
    }
    Ok(())
}

/// Items that have every word that was typed, somewhere. A title counts for more.
/// A comment is found as its task, and every item once.
pub fn search(conn: &Connection, typed: &str, limit: usize) -> Result<Vec<SearchHit>> {
    let words: Vec<&str> = typed.split_whitespace().collect();
    if words.is_empty() {
        return Ok(Vec::new());
    }
    let (long, short): (Vec<&str>, Vec<&str>) = words.iter().partition(|word| word.chars().count() >= 3);
    let mut parameters: Vec<String> = Vec::new();
    let mut tests: Vec<String> = Vec::new();
    if !long.is_empty() {
        let quoted: Vec<String> =
            long.iter().map(|word| format!("\"{}\"", word.replace('"', "\"\""))).collect();
        parameters.push(quoted.join(" "));
        tests.push("search MATCH ?".into());
    }
    for word in short {
        let part = format!("%{}%", word.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"));
        parameters.extend([part.clone(), part]);
        tests.push("(title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')".into());
    }
    let live = SOURCES
        .iter()
        .map(|(kind, _, shown)| Ok(format!("(kind = '{}' AND id IN (SELECT id FROM {shown}))", word(kind)?)))
        .collect::<Result<Vec<_>>>()?
        .join(" OR ");
    let rank = if long.is_empty() { "number DESC" } else { "bm25(search, 8.0, 1.0)" };
    let sql = format!(
        "SELECT kind, id, title, body FROM search JOIN search_item ON number = search.rowid
         WHERE {} AND ({live}) ORDER BY {rank} LIMIT {limit}",
        tests.join(" AND ")
    );
    let mut query = conn.prepare_cached(&sql)?;
    let hits = query.query_map(params_from_iter(parameters), |row| {
        let item = ItemRef { kind: from_word(row.get(0)?)?, id: row.get(1)? };
        let body: String = row.get(3)?;
        let text =
            words.iter().find_map(|word| position(&body, word)).map(|(at, size)| around(&body, at, size));
        Ok(SearchHit { item, title: row.get(2)?, text: text.unwrap_or_default() })
    })?;
    let mut found: Vec<SearchHit> = Vec::new();
    for hit in hits {
        let mut hit = hit?;
        if hit.item.kind == ItemKind::Comment {
            (hit.item.id, hit.title) = conn
                .prepare_cached(
                    "SELECT task.id, title FROM comment JOIN task ON task.id = task_id WHERE comment.id = ?",
                )?
                .query_row([&hit.item.id], |row| Ok((row.get(0)?, row.get(1)?)))?;
            hit.item.kind = ItemKind::Task;
        }
        if found.iter().all(|known| known.item != hit.item) {
            found.push(hit);
        }
    }
    Ok(found)
}

/// Where a word starts and how long it is there, whatever its capitals.
fn position(text: &str, word: &str) -> Option<(usize, usize)> {
    if let Some(at) = text.find(word) {
        return Some((at, word.len()));
    }
    let wanted: Vec<char> = word.to_lowercase().chars().collect();
    text.char_indices().find_map(|(at, _)| {
        let mut left = wanted.iter();
        let mut size = 0;
        for c in text[at..].chars() {
            if left.as_slice().is_empty() {
                break;
            }
            if !c.to_lowercase().all(|c| left.next() == Some(&c)) {
                return None;
            }
            size += c.len_utf8();
        }
        left.as_slice().is_empty().then_some((at, size))
    })
}

const AROUND: usize = 60;

/// A line without the signs that only say how it looks.
fn plain(line: &str) -> String {
    let mut line = line.trim();
    if line.starts_with("```") || line.chars().all(|c| "|-: ".contains(c)) {
        return String::new();
    }
    while let Some(rest) =
        ["- ", "* ", "+ ", "> ", "| ", "[ ] ", "[x] "].iter().find_map(|sign| line.strip_prefix(sign))
    {
        line = rest.trim_start();
    }
    if let Some(heading) = line.trim_start_matches('#').strip_prefix(' ') {
        line = heading;
    }
    line.replace("**", "").replace(['`', '|', '\\'], "").split_whitespace().collect::<Vec<_>>().join(" ")
}

/// One line of plain words around a place in a text.
pub(super) fn around(text: &str, at: usize, size: usize) -> String {
    let start = text[..at].char_indices().rev().nth(AROUND).map_or(0, |(i, _)| i);
    let end = text[at + size..].char_indices().nth(AROUND * 2).map_or(text.len(), |(i, _)| at + size + i);
    let words =
        text[start..end].lines().map(plain).filter(|line| !line.is_empty()).collect::<Vec<_>>().join(" ");
    format!("{}{words}{}", if start > 0 { "…" } else { "" }, if end < text.len() { "…" } else { "" })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_words_around_a_place_are_plain() {
        let text = "## Rules\n\n- [ ] Use **C#** and #tags\n> - quoted\n\n| A | B |\n| - | -: |\n| 1 | `x` |\n\n```sql\nSELECT 1;\n```\n---\n-5 degrees";
        assert_eq!(around(text, 0, 0), "Rules Use C# and #tags quoted A B 1 x SELECT 1; -5 degrees");
        let long = format!("{}ภาษาไทย{}", "ก".repeat(200), "ข".repeat(200));
        let found = around(&long, "ก".len() * 200, "ภาษาไทย".len());
        assert!(found.starts_with("…ก") && found.ends_with("ข…") && found.contains("ภาษาไทย"), "{found}");
    }
}
