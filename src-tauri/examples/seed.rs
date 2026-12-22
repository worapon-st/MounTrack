//! `npm run seed`. Rebuilds a separate database in `.dev-data/seed`. It takes no
//! path, so it cannot be pointed at a real one. Tasks join in Phase 1.

use workbench_lib::service::{Actor, spaces};
use workbench_lib::{db, error::AppError, paths};

fn main() -> Result<(), AppError> {
    let dir = paths::dev_data_dir().join("seed");
    if dir.exists() {
        std::fs::remove_dir_all(&dir)
            .map_err(|e| AppError::storage(format!("Close the app that uses {}. {e}", dir.display())))?;
    }
    let mut conn = db::open(&dir)?;
    for name in ["Personal", "Home", "Side projects", "Electronics bench", "งานบ้านและสวน"]
    {
        spaces::create(&mut conn, Actor::Me, name)?;
    }
    println!("Seeded {} spaces in {}", spaces::list(&conn)?.len(), dir.display());
    Ok(())
}
