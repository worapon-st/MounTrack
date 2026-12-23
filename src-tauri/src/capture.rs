//! A key that opens a small window over other programs, to write something down.

use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use tauri::{
    AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::error::{AppError, Result};

pub const WINDOW: &str = "capture";
/// Mostly see-through: the field is at the top, and its menus open below it.
const SIZE: LogicalSize<f64> = LogicalSize::new(704.0, 620.0);

/// The key in use, and why the chosen one is not. `None` until it was tried once.
#[derive(Default)]
pub struct Key(Mutex<Option<Tried>>);

#[derive(Default, Clone)]
struct Tried {
    key: Option<Shortcut>,
    problem: Option<String>,
}

/// Reads “Ctrl+Alt+KeyN”. It is taken from every other program, so it must be
/// one that nobody types or uses for something common, like Shift+A or Ctrl+C.
fn parse(text: &str) -> Result<Shortcut> {
    let shortcut: Shortcut = text.parse().map_err(|_| {
        AppError::invalid("That key cannot be used here. Try a letter, a digit or F1 to F12.")
    })?;
    let held = [Modifiers::CONTROL, Modifiers::ALT, Modifiers::SHIFT, Modifiers::SUPER];
    if held.into_iter().filter(|key| shortcut.mods.contains(*key)).count() < 2 {
        return Err(AppError::invalid(
            "Hold two of Ctrl, Alt, Shift and Windows with it, so it is not in the way of other programs.",
        ));
    }
    Ok(shortcut)
}

/// “Ctrl+Alt+KeyN” as the key caps say it.
fn spoken(text: &str) -> String {
    text.replace("Key", "").replace("Digit", "").replace("Super", "Windows").replace('+', " + ")
}

fn register(app: &AppHandle, text: &str) -> Result<Shortcut> {
    let shortcut = parse(text)?;
    app.global_shortcut()
        .on_shortcut(shortcut, |app, _, event| {
            if event.state == ShortcutState::Pressed {
                toggle(app);
            }
        })
        .map_err(|error| {
            let error = error.to_string();
            if error.contains("already registered") {
                AppError::invalid(format!(
                    "Another program already uses {}. Choose other keys.",
                    spoken(text)
                ))
            } else {
                AppError::invalid(format!(
                    "Windows did not accept {}. Choose other keys. {error}",
                    spoken(text)
                ))
            }
        })?;
    Ok(shortcut)
}

impl Key {
    /// Turns the saved key on, the first time this is asked. Answers with what is wrong with it.
    pub fn problem(&self, app: &AppHandle, saved: impl FnOnce() -> Result<String>) -> Result<Option<String>> {
        let mut state = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(tried) = &*state {
            return Ok(tried.problem.clone());
        }
        let text = saved()?;
        let tried = match text.as_str() {
            "" => Tried::default(),
            text => match register(app, text) {
                Ok(key) => Tried { key: Some(key), problem: None },
                Err(error) => Tried { key: None, problem: Some(error.message) },
            },
        };
        if tried.key.is_some() {
            prepare(app.clone());
        }
        let problem = tried.problem.clone();
        *state = Some(tried);
        Ok(problem)
    }

    /// Uses another key, or none for an empty text. A key that is refused changes nothing.
    pub fn change(&self, app: &AppHandle, text: &str) -> Result<()> {
        let mut state = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let old = state.as_ref().and_then(|tried| tried.key);
        let new = if text.is_empty() { None } else { Some(parse(text)?) };
        if new != old {
            if new.is_some() {
                register(app, text)?;
                prepare(app.clone());
            }
            if let Some(old) = old {
                let _ = app.global_shortcut().unregister(old);
            }
        }
        *state = Some(Tried { key: new, problem: None });
        Ok(())
    }
}

/// Makes the window before it is needed, once the main one has settled, so the first letters are not lost.
fn prepare(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(2));
        let _ = window(&app);
    });
}

/// Not on the main thread: making a web view there waits for itself on Windows.
fn window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    static MAKING: Mutex<()> = Mutex::new(());
    let _one = MAKING.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(window) = app.get_webview_window(WINDOW) {
        return Ok(window);
    }
    let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("index.html?window=capture".into()))
        .title("Capture")
        .inner_size(SIZE.width, SIZE.height)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible(false)
        .build()?;
    let hidden = window.clone();
    window.on_window_event(move |event| {
        // Alt+F4 puts it away. It stays ready for the next time.
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = hidden.hide();
        }
    });
    Ok(window)
}

fn toggle(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let Ok(window) = window(&app) else { return };
        if window.is_visible().unwrap_or(false) && window.is_focused().unwrap_or(false) {
            let _ = window.hide();
            return;
        }
        let _ = place(&window);
        let _ = window.show();
        let _ = window.set_focus();
    });
}

/// In the upper part of the screen the mouse is on.
fn place(window: &WebviewWindow) -> tauri::Result<()> {
    let mouse = window.cursor_position()?;
    let screen = match window.monitor_from_point(mouse.x, mouse.y)? {
        Some(screen) => screen,
        None => match window.primary_monitor()? {
            Some(screen) => screen,
            None => return Ok(()),
        },
    };
    let area = screen.work_area();
    let width = SIZE.width * screen.scale_factor();
    window.set_position(PhysicalPosition::new(
        f64::from(area.position.x) + (f64::from(area.size.width) - width) / 2.0,
        f64::from(area.position.y) + f64::from(area.size.height) * 0.16,
    ))?;
    // A screen with another scale changes the size of a window that moves there.
    window.set_size(SIZE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_keys_that_are_not_in_the_way_are_accepted() {
        for text in [
            "Ctrl+Alt+KeyN",
            "Ctrl+Shift+Space",
            "Alt+Shift+Digit1",
            "Ctrl+Alt+Shift+F12",
            "Super+Shift+KeyJ",
        ] {
            assert!(parse(text).is_ok(), "{text}");
        }
        for text in ["KeyN", "Shift+KeyN", "Ctrl+KeyC", "F5", "Ctrl+Alt", "Ctrl+Alt+Nonsense", ""] {
            assert!(parse(text).is_err(), "{text}");
        }
        assert_eq!(spoken("Ctrl+Alt+KeyN"), "Ctrl + Alt + N");
    }
}
