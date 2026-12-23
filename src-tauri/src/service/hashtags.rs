//! `#tags` inside a text. The UI has the same rule in `src/lib/hashtags.ts`.

/// What ends a tag. A dash and an underscore can be in one.
const SIGNS: &str = "!\"#$%&'()*+,./:;<=>?@[\\]^`{|}~“”‘’…–—、。，！？฿";
const LONGEST: usize = 50;

/// Where the name of each tag is, without the sign. Code is left alone.
fn find(text: &str) -> Vec<(usize, usize)> {
    let mut found = Vec::new();
    let mut in_code = false;
    let mut at = 0;
    for line in text.split_inclusive('\n') {
        let fence = line.trim_start().starts_with("```");
        if !fence && !in_code {
            in_line(line, at, &mut found);
        }
        in_code ^= fence;
        at += line.len();
    }
    found
}

fn in_line(line: &str, offset: usize, found: &mut Vec<(usize, usize)>) {
    let mut before = ' ';
    let mut ticks = 0;
    for (i, c) in line.char_indices() {
        if c == '#' && ticks % 2 == 0 && (before.is_whitespace() || before == '(') {
            let rest = &line[i + 1..];
            let end = rest.find(|c: char| c.is_whitespace() || SIGNS.contains(c)).unwrap_or(rest.len());
            let name = &rest[..end];
            // A number alone is the number of something, as in “#12”.
            let says = name.chars().any(|c| !c.is_ascii_digit() && c != '-' && c != '_');
            if says && name.chars().count() <= LONGEST {
                found.push((offset + i + 1, offset + i + 1 + end));
            }
        }
        ticks += usize::from(c == '`');
        before = c;
    }
}

pub(super) fn names(text: &str) -> Vec<&str> {
    find(text).into_iter().map(|(start, end)| &text[start..end]).collect()
}

/// The text with another name for one tag. A name that cannot be written as a
/// `#tag` leaves the text as it is.
pub(super) fn rename(text: &str, from: &str, to: &str) -> String {
    if names(&format!("#{to}")) != [to] {
        return text.into();
    }
    let mut out = String::new();
    let mut at = 0;
    for (start, end) in find(text) {
        if text[start..end].to_lowercase() == from.to_lowercase() {
            out.push_str(&text[at..start]);
            out.push_str(to);
            at = end;
        }
    }
    out + &text[at..]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_tags_in_thai_and_english_and_nothing_else() {
        let text = "#home ซื้อ #ของใช้ในบ้าน, (#to-do) a#b #12 #1st # Heading\n## Two\n`#code` https://x.y/#z #ก่อน.\n```\n#include\n```\n#last";
        assert_eq!(names(text), ["home", "ของใช้ในบ้าน", "to-do", "1st", "ก่อน", "last"]);
        assert_eq!(names(&format!("#{}", "a".repeat(51))), Vec::<&str>::new());
    }

    #[test]
    fn a_new_name_replaces_only_that_tag() {
        assert_eq!(rename("#Home and #home-work home #home", "home", "บ้าน"), "#บ้าน and #home-work home #บ้าน");
        assert_eq!(rename("#home", "home", "v1.2"), "#home");
    }
}
