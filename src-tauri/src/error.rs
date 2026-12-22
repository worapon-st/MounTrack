use serde::Serialize;
use ts_rs::TS;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum ErrorKind {
    /// The input was refused. The message can be shown next to the field.
    Invalid,
    /// The database could not be read or written.
    Storage,
}

#[derive(Debug, Clone, Serialize, TS)]
pub struct AppError {
    pub kind: ErrorKind,
    pub message: String,
}

pub type Result<T> = std::result::Result<T, AppError>;

impl AppError {
    pub fn invalid(message: impl Into<String>) -> Self {
        Self { kind: ErrorKind::Invalid, message: message.into() }
    }

    pub fn storage(message: impl Into<String>) -> Self {
        Self { kind: ErrorKind::Storage, message: message.into() }
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(error: rusqlite::Error) -> Self {
        Self::storage(format!("The database refused the change. {error}"))
    }
}

impl From<serde_json::Error> for AppError {
    fn from(error: serde_json::Error) -> Self {
        Self::storage(format!("A saved value could not be read. {error}"))
    }
}
