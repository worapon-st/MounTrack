use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use crate::error::{AppError, Result};

/// Development databases live in the project, never next to the real one.
pub fn dev_data_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).with_file_name(".dev-data")
}

/// `WORKBENCH_DATA_DIR` wins, then the project folder in a development build,
/// then the system's place for application data.
pub fn data_dir(app: &AppHandle) -> Result<PathBuf> {
    if let Some(dir) = std::env::var_os("WORKBENCH_DATA_DIR") {
        return Ok(dir.into());
    }
    if cfg!(debug_assertions) {
        return Ok(dev_data_dir().join("app"));
    }
    app.path().app_data_dir().map_err(|e| AppError::storage(format!("No place to store data. {e}")))
}
