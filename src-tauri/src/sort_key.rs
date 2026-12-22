//! Fractional sort keys. Moving an item writes one new key and never renumbers
//! its neighbours. Keys compare as plain bytes, which is SQLite's default.
//!
//! A key is an integer part whose first letter gives its length, then an
//! optional fraction. Appending adds one to the integer, so keys stay short.

use crate::error::{AppError, Result};

const DIGITS: &[u8; 62] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/// Returns a key between `before` and `after`. `None` means the end of the list.
pub fn between(before: Option<&str>, after: Option<&str>) -> Result<String> {
    let no_room = || AppError::storage("There is no place between those two items.");
    if let (Some(a), Some(b)) = (before, after)
        && a >= b
    {
        return Err(no_room());
    }
    Ok(match (before, after) {
        (None, None) => "a0".into(),
        (Some(a), None) => {
            let (int, frac) = split(a)?;
            increment(int).unwrap_or_else(|| format!("{int}{}", midpoint(frac, None)))
        }
        (None, Some(b)) => {
            let (int, frac) = split(b)?;
            if !frac.is_empty() { int.into() } else { decrement(int).ok_or_else(no_room)? }
        }
        (Some(a), Some(b)) => {
            let (int_a, frac_a) = split(a)?;
            let (int_b, frac_b) = split(b)?;
            if int_a == int_b {
                format!("{int_a}{}", midpoint(frac_a, Some(frac_b)))
            } else {
                increment(int_a)
                    .filter(|next| next.as_str() < b)
                    .unwrap_or_else(|| format!("{int_a}{}", midpoint(frac_a, None)))
            }
        }
    })
}

fn digit(byte: u8) -> usize {
    DIGITS.iter().position(|d| *d == byte).unwrap_or(0)
}

fn split(key: &str) -> Result<(&str, &str)> {
    let length = match key.bytes().next() {
        Some(head @ b'a'..=b'z') => usize::from(head - b'a') + 2,
        Some(head @ b'A'..=b'Z') => usize::from(b'Z' - head) + 2,
        _ => 0,
    };
    match key.split_at_checked(length) {
        Some((int, frac)) if length > 0 && key.bytes().all(|b| DIGITS.contains(&b)) => Ok((int, frac)),
        _ => Err(AppError::storage(format!("The sort key {key:?} is damaged."))),
    }
}

/// The shortest fraction strictly between `a` and `b`. `None` for `b` means one.
fn midpoint(a: &str, b: Option<&str>) -> String {
    if let Some(b) = b {
        let shared =
            b.bytes().enumerate().take_while(|(i, d)| a.as_bytes().get(*i).unwrap_or(&b'0') == d).count();
        if shared > 0 {
            let rest = midpoint(a.get(shared..).unwrap_or(""), Some(&b[shared..]));
            return format!("{}{rest}", &b[..shared]);
        }
    }
    let low = a.bytes().next().map_or(0, digit);
    let high = b.and_then(|b| b.bytes().next()).map_or(DIGITS.len(), digit);
    if high - low > 1 {
        return char::from(DIGITS[(low + high).div_ceil(2)]).into();
    }
    match b {
        Some(b) if b.len() > 1 => b[..1].into(),
        _ => format!("{}{}", char::from(DIGITS[low]), midpoint(a.get(1..).unwrap_or(""), None)),
    }
}

fn increment(int: &str) -> Option<String> {
    let mut bytes = int.as_bytes().to_vec();
    for b in bytes[1..].iter_mut().rev() {
        let next = digit(*b) + 1;
        if next < DIGITS.len() {
            *b = DIGITS[next];
            return String::from_utf8(bytes).ok();
        }
        *b = b'0';
    }
    match bytes[0] {
        b'z' => return None,
        b'Z' => return Some("a0".into()),
        head => bytes[0] = head + 1,
    }
    if bytes[0] > b'a' {
        bytes.push(b'0')
    } else {
        bytes.truncate(bytes.len() - 1)
    }
    String::from_utf8(bytes).ok()
}

fn decrement(int: &str) -> Option<String> {
    let mut bytes = int.as_bytes().to_vec();
    for b in bytes[1..].iter_mut().rev() {
        if let Some(previous) = digit(*b).checked_sub(1) {
            *b = DIGITS[previous];
            return String::from_utf8(bytes).ok();
        }
        *b = b'z';
    }
    match bytes[0] {
        b'A' => return None,
        b'a' => return Some("Zz".into()),
        head => bytes[0] = head - 1,
    }
    if bytes[0] < b'Z' {
        bytes.push(b'z')
    } else {
        bytes.truncate(bytes.len() - 1)
    }
    String::from_utf8(bytes).ok()
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn appending_ten_thousand_items_keeps_order_and_short_keys() {
        let mut last = between(None, None).unwrap();
        for _ in 0..10_000 {
            let next = between(Some(&last), None).unwrap();
            assert!(next > last, "{next} should follow {last}");
            last = next;
        }
        assert!(last.len() <= 4, "key grew to {last}");
    }

    #[test]
    fn prepending_keeps_order() {
        let mut first = between(None, None).unwrap();
        for _ in 0..10_000 {
            let next = between(None, Some(&first)).unwrap();
            assert!(next < first, "{next} should come before {first}");
            first = next;
        }
    }

    #[test]
    fn inserting_anywhere_always_finds_a_place() {
        let mut keys = vec![between(None, None).unwrap()];
        let mut seed = 7_usize;
        for _ in 0..2_000 {
            seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
            let at = seed % (keys.len() + 1);
            let before = at.checked_sub(1).map(|i| keys[i].as_str());
            let key = between(before, keys.get(at).map(String::as_str)).unwrap();
            keys.insert(at, key);
        }
        assert!(keys.windows(2).all(|pair| pair[0] < pair[1]));
    }

    #[test]
    fn inserting_repeatedly_in_the_same_gap_works() {
        let low = "a0".to_string();
        let mut high = "a1".to_string();
        for _ in 0..200 {
            let key = between(Some(&low), Some(&high)).unwrap();
            assert!(low < key && key < high);
            high = key;
        }
    }

    #[test]
    fn refuses_reversed_and_damaged_keys() {
        assert!(between(Some("a1"), Some("a0")).is_err());
        assert!(between(Some("a0"), Some("a0")).is_err());
        assert!(between(Some("not a key"), None).is_err());
        assert!(between(Some(""), None).is_err());
    }
}
