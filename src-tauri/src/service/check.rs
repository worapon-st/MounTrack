//! Rules for what I may type. A refusal says what to do instead.

use rusqlite::Connection;

use crate::error::{AppError, Result};

/// One line without extra spaces. `what` finishes "Give the … a name".
pub(super) fn name(text: &str, what: &str) -> Result<String> {
    line(text, &format!("Give the {what} a name."), 200)
}

pub(super) fn line(text: &str, when_empty: &str, limit: usize) -> Result<String> {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if text.is_empty() {
        return Err(AppError::invalid(when_empty));
    }
    if text.chars().count() > limit {
        return Err(AppError::invalid(format!("Use {limit} characters or fewer.")));
    }
    Ok(text)
}

/// A real day as `YYYY-MM-DD`.
pub(super) fn day(conn: &Connection, text: &str) -> Result<()> {
    let real: Option<String> = conn.query_row("SELECT date(?1)", [text], |row| row.get(0))?;
    if real.as_deref() == Some(text) {
        Ok(())
    } else {
        Err(AppError::invalid(format!("{text} is not a date.")))
    }
}

/// A time of day as `HH:MM`.
pub(super) fn time(text: &str) -> Result<()> {
    let real = text.split_once(':').is_some_and(|(hour, minute)| {
        // Only digits, because "+1" is a number too.
        let digits = |part: &str| part.len() == 2 && part.bytes().all(|b| b.is_ascii_digit());
        let within = |part: &str, limit: u8| digits(part) && part.parse::<u8>().is_ok_and(|n| n < limit);
        within(hour, 24) && within(minute, 60)
    });
    if real { Ok(()) } else { Err(AppError::invalid(format!("{text} is not a time. Use 17:30."))) }
}

/// A web or mail address. Only these are ever opened.
pub(super) fn url(text: &str) -> Result<String> {
    let text = text.trim();
    let known = ["https://", "http://", "mailto:"].iter().any(|start| {
        text.get(..start.len()).is_some_and(|head| head.eq_ignore_ascii_case(start))
            && text.len() > start.len()
    });
    if text.contains(|c: char| c.is_whitespace() || c == '\\') || text.chars().count() > 2000 {
        return Err(AppError::invalid("That is not a web address."));
    }
    if known {
        return Ok(text.into());
    }
    if text.contains('.') && !text.contains("://") && !text.starts_with(['.', '/']) {
        return Ok(format!("https://{text}"));
    }
    Err(AppError::invalid("That is not a web address. It starts with https://."))
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn dates_and_times_must_exist() {
        let conn = Connection::open_in_memory().unwrap();
        assert!(day(&conn, "2028-02-29").is_ok());
        for bad in ["2026-02-29", "2026-02-31", "2026-1-5", "tomorrow", "", "now", "2026-12-25T10:00"] {
            assert!(day(&conn, bad).is_err(), "{bad}");
        }
        assert!(time("00:00").is_ok() && time("23:59").is_ok());
        for bad in ["24:00", "9:30", "12:60", "noon", "+1:30"] {
            assert!(time(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn only_web_and_mail_addresses_are_kept() {
        assert_eq!(url("example.com/a").unwrap(), "https://example.com/a");
        assert_eq!(url(" HTTPS://example.com ").unwrap(), "HTTPS://example.com");
        assert_eq!(url("mailto:me@example.com").unwrap(), "mailto:me@example.com");
        for bad in [
            "javascript:alert(1)",
            "file:///C:/x.exe",
            "C:\\x.exe",
            "\\\\server\\x.exe",
            "two words.com",
            "doc:0190-ab",
            "",
            "https://",
        ] {
            assert!(url(bad).is_err(), "{bad}");
        }
    }
}
