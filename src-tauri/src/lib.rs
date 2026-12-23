pub mod backup;
#[cfg(test)]
mod bindings;
mod commands;
pub mod day;
pub mod db;
pub mod error;
pub mod export;
pub mod model;
pub mod paths;
pub mod recurrence;
pub mod service;
pub mod sort_key;

use std::time::Duration;

use tauri::Manager;

pub fn run() {
    let result = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            app.manage(commands::Db::new(paths::data_dir(app.handle())));
            commands::keep_backed_up(app.handle().clone());

            // The UI shows the window after its first paint, so there is no flash.
            // If it never gets that far, show the window anyway.
            if let Some(window) = app.get_webview_window("main") {
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(4));
                    let _ = window.show();
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::backup_status,
            commands::back_up,
            commands::choose_backup_folder,
            commands::restore_backup,
            commands::load_structure,
            commands::load_tasks,
            commands::load_task_detail,
            commands::load_changes,
            commands::load_progress,
            commands::load_trash,
            commands::load_doc,
            commands::load_doc_versions,
            commands::load_backlinks,
            commands::load_links,
            commands::load_time,
            commands::load_messages,
            commands::search,
            commands::export_files,
            commands::write,
            commands::undo,
            commands::redo,
            commands::load_favourites,
            commands::save_favourites,
            commands::load_tabs,
            commands::save_tabs,
            commands::load_settings,
            commands::save_settings,
        ])
        .run(tauri::generate_context!());

    if let Err(error) = result {
        eprintln!("Workbench could not start. {error}");
        std::process::exit(1);
    }
}
