#[cfg(test)]
mod bindings;
mod commands;
pub mod db;
pub mod error;
pub mod model;
pub mod paths;
pub mod service;
pub mod sort_key;

use std::time::Duration;

use tauri::Manager;

pub fn run() {
    let result = tauri::Builder::default()
        .setup(|app| {
            app.manage(commands::Db::new(paths::data_dir(app.handle())));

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
            commands::list_spaces,
            commands::create_space,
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
