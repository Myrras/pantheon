//! The job line over any other app: a shortcut of the whole computer opens a
//! small window of its own, and the app that was in front gets the focus back.

use std::sync::Mutex;

use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, Wry};
use tauri_plugin_global_shortcut::{Builder, GlobalShortcutExt, ShortcutState};

use crate::error::IpcError;

pub const LABEL: &str = "quick";

/// The process that was in front when the line opened.
#[derive(Default)]
pub struct Before(Mutex<Option<i32>>);

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new()
        .with_handler(|app, _, event| {
            if event.state == ShortcutState::Pressed {
                toggle(app);
            }
        })
        .build()
}

/// Listen to `shortcut` and to no other; to none when it is blank. A debug build
/// never does: the installed app has it.
#[tauri::command]
pub fn quick_shortcut_set(app: AppHandle, shortcut: String) -> Result<(), IpcError> {
    if crate::DEV {
        return Ok(());
    }
    let keys = app.global_shortcut();
    let failed = |e: tauri_plugin_global_shortcut::Error| {
        tracing::warn!("could not set the shortcut for a job: {e}");
        IpcError::new(
            "shortcut",
            "Another app uses this shortcut. Choose another.",
        )
    };
    keys.unregister_all().map_err(failed)?;
    if shortcut.is_empty() {
        return Ok(());
    }
    keys.register(shortcut.as_str()).map_err(failed)
}

/// Put the line away and go back to where the user was.
#[tauri::command]
pub fn quick_close(app: AppHandle) {
    let before = app.state::<Before>();
    let before = before.0.lock().expect("quick lock poisoned").take();
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.hide();
    }
    if let Some(process) = before {
        front::give(process);
    }
}

/// The user went on elsewhere: that stays in front, also when a job started just
/// now and the line still has to close.
pub fn left(app: &AppHandle) {
    app.state::<Before>()
        .0
        .lock()
        .expect("quick lock poisoned")
        .take();
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.hide();
    }
}

pub fn toggle(app: &AppHandle) {
    let window = app.get_webview_window(LABEL);
    if window.is_some_and(|window| window.is_visible().unwrap_or(false)) {
        return quick_close(app.clone());
    }
    *app.state::<Before>().0.lock().expect("quick lock poisoned") = front::process();
    // On Windows a window made on this thread would wait for itself.
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = show(&app) {
            tracing::warn!("could not open the job line: {e}");
        }
    });
}

fn show(app: &AppHandle) -> tauri::Result<()> {
    let window = match app.get_webview_window(LABEL) {
        Some(window) => window,
        None => {
            let page = WebviewUrl::App("index.html?quick".into());
            WebviewWindowBuilder::new(app, LABEL, page)
                .title("New job")
                .inner_size(620.0, 170.0)
                .resizable(false)
                .decorations(false)
                .always_on_top(true)
                .visible_on_all_workspaces(true)
                .skip_taskbar(true)
                .disable_drag_drop_handler()
                .visible(false)
                .build()?
        }
    };
    window.center()?;
    window.show()?;
    window.set_focus()
}

#[cfg(target_os = "macos")]
mod front {
    use objc2_app_kit::{NSApplicationActivationOptions, NSRunningApplication, NSWorkspace};

    /// The app in front, unless that is Podium.
    pub fn process() -> Option<i32> {
        let app = NSWorkspace::sharedWorkspace().frontmostApplication()?;
        let process = app.processIdentifier();
        (process != std::process::id() as i32).then_some(process)
    }

    pub fn give(process: i32) {
        let app = NSRunningApplication::runningApplicationWithProcessIdentifier(process);
        if let Some(app) = app {
            app.activateWithOptions(NSApplicationActivationOptions::empty());
        }
    }
}

/// Elsewhere the system itself goes back to the window before.
#[cfg(not(target_os = "macos"))]
mod front {
    pub fn process() -> Option<i32> {
        None
    }

    pub fn give(_: i32) {}
}
