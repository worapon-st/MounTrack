//! API keys, in the keychain of the system. They are written and used, and never shown again.

use keyring::{Entry, Error};

use crate::error::{AppError, Result};

/// The tests start the app with a folder of their own. They never see my keys.
fn entry(origin: &str) -> Result<Entry> {
    let service =
        if std::env::var_os("WORKBENCH_DATA_DIR").is_some() { "Workbench test" } else { "Workbench" };
    Entry::new(service, origin).map_err(explain)
}

/// The reason, never the key.
fn explain(error: Error) -> AppError {
    let why = match error {
        Error::NoStorageAccess(_) => "It is locked or not available.",
        Error::TooLong(..) => "The key is too long.",
        _ => "It gave no reason.",
    };
    AppError::storage(format!("The keychain of the system could not be used. {why}"))
}

pub fn load(origin: &str) -> Result<Option<String>> {
    match entry(origin)?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(Error::NoEntry) => Ok(None),
        Err(error) => Err(explain(error)),
    }
}

/// An empty key takes the saved one away.
pub fn save(origin: &str, key: &str) -> Result<()> {
    let key = key.trim();
    if key.is_empty() {
        return match entry(origin)?.delete_credential() {
            Ok(()) | Err(Error::NoEntry) => Ok(()),
            Err(error) => Err(explain(error)),
        };
    }
    if !key.bytes().all(|byte| byte.is_ascii_graphic()) {
        return Err(AppError::invalid("A key has no spaces or special letters. Copy it again."));
    }
    entry(origin)?.set_password(key).map_err(explain)
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "writes to the real keychain, and removes it again. Run it by hand"]
    fn the_keychain_keeps_a_key() {
        let origin = "https://keychain-test.invalid";
        save(origin, "not-a-real-key").unwrap();
        assert_eq!(load(origin).unwrap().as_deref(), Some("not-a-real-key"));
        save(origin, "").unwrap();
        assert_eq!(load(origin).unwrap(), None);
    }
}
