use std::{
    cell::RefCell,
    sync::{
        Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::Duration,
};

use serde::{Deserialize, Serialize};
use souvlaki::{
    MediaControlEvent as Event, MediaControls, MediaMetadata, MediaPlayback, MediaPosition,
    PlatformConfig, SeekDirection,
};
use tauri::{
    AppHandle, Emitter, Manager, State as Shared, Wry,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{TrayIcon, TrayIconBuilder},
};

use crate::discord::Discord;

#[derive(Clone, Deserialize)]
pub struct Now {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover: Option<String>,
    pub link: Option<String>,
    pub seconds: f64,
    pub playing: bool,
    pub at: f64,
    pub speed: f64,
}

#[derive(Clone, Serialize)]
#[serde(tag = "what", rename_all = "camelCase")]
enum Wish {
    Play,
    Pause,
    Toggle,
    Next,
    Previous,
    SeekBy { seconds: f64 },
    SeekTo { seconds: f64 },
    Volume { volume: f64 },
}

#[derive(Default)]
pub struct System {
    tray: Mutex<Option<Tray>>,
    again: AtomicBool,
}

struct Tray {
    icon: TrayIcon<Wry>,
    song: MenuItem<Wry>,
    toggle: MenuItem<Wry>,
}

thread_local! {
    static CONTROLS: RefCell<Option<MediaControls>> = const { RefCell::new(None) };
}

fn wish(app: &AppHandle, wish: Wish) {
    let _ = app.emit_to("main", "wish", wish);
}

pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn heard(app: &AppHandle, event: Event) {
    let sign = |way: SeekDirection| if way == SeekDirection::Forward { 1.0 } else { -1.0 };
    wish(
        app,
        match event {
            Event::Play => Wish::Play,
            Event::Pause | Event::Stop => Wish::Pause,
            Event::Toggle => Wish::Toggle,
            Event::Next => Wish::Next,
            Event::Previous => Wish::Previous,
            Event::Seek(way) => Wish::SeekBy { seconds: 10.0 * sign(way) },
            Event::SeekBy(way, by) => Wish::SeekBy { seconds: by.as_secs_f64() * sign(way) },
            Event::SetPosition(MediaPosition(at)) => Wish::SeekTo { seconds: at.as_secs_f64() },
            Event::SetVolume(volume) => Wish::Volume { volume: volume.clamp(0.0, 1.0) },
            Event::Raise => return show(app),
            Event::Quit => return app.exit(0),
            _ => return,
        },
    );
}

pub fn start(app: &AppHandle) {
    #[cfg(windows)]
    let hwnd = app.get_webview_window("main").and_then(|w| w.hwnd().ok()).map(|h| h.0);
    #[cfg(not(windows))]
    let hwnd = None;
    let config = PlatformConfig { display_name: "Zoundtrack", dbus_name: "zoundtrack", hwnd };
    let Ok(mut controls) = MediaControls::new(config) else { return };
    let handle = app.clone();
    if controls.attach(move |event| heard(&handle, event)).is_ok() {
        CONTROLS.with(|c| *c.borrow_mut() = Some(controls));
    }
}

#[cfg(target_os = "linux")]
pub fn watch_mouse(app: &AppHandle, name: &'static str) {
    use gtk::prelude::*;
    use std::{cell::Cell, rc::Rc};
    let Some(window) = app.get_webview_window(name) else { return };
    let handle = app.clone();
    let _ = window.with_webview(move |view| {
        let away = Rc::new(Cell::new(false));
        let back = away.clone();
        view.inner().connect_enter_notify_event(move |_, _| {
            back.set(false);
            gtk::glib::Propagation::Proceed
        });
        view.inner().connect_leave_notify_event(move |_, event| {
            if event.mode() == gtk::gdk::CrossingMode::Normal {
                away.set(true);
                let (handle, away) = (handle.clone(), away.clone());
                gtk::glib::timeout_add_local_once(Duration::from_millis(40), move || {
                    if away.get() {
                        let _ = handle.emit_to(name, "hand-left", ());
                    }
                });
            }
            gtk::glib::Propagation::Proceed
        });
    });
}

fn tell(now: Option<&Now>) {
    CONTROLS.with(|c| {
        let mut controls = c.borrow_mut();
        let Some(controls) = controls.as_mut() else { return };
        let Some(now) = now else {
            let _ = controls.set_playback(MediaPlayback::Stopped);
            return;
        };
        let time = |s: f64| Duration::try_from_secs_f64(s).unwrap_or_default();
        let _ = controls.set_metadata(MediaMetadata {
            title: Some(&now.title),
            artist: Some(&now.artist),
            album: Some(&now.album),
            cover_url: now.cover.as_deref(),
            duration: Some(time(now.seconds)),
        });
        let progress = Some(MediaPosition(time(now.at)));
        let _ = controls.set_playback(if now.playing {
            MediaPlayback::Playing { progress }
        } else {
            MediaPlayback::Paused { progress }
        });
    });
}

#[tauri::command]
pub fn system_now(
    app: AppHandle,
    system: Shared<'_, System>,
    friends: Shared<'_, Discord>,
    now: Option<Now>,
    discord: bool,
) {
    friends.tell(discord, now.as_ref());
    if let Some(tray) = system.tray.lock().expect("never poisoned").as_ref() {
        let song = now.as_ref().map(|n| format!("{}, {}", n.title, n.artist));
        let _ = tray.song.set_text(song.as_deref().unwrap_or("Nothing plays"));
        let playing = now.as_ref().is_some_and(|n| n.playing);
        let _ = tray.toggle.set_text(if playing { "Pause" } else { "Play" });
        let _ = tray.icon.set_tooltip(Some(song.as_deref().unwrap_or("Zoundtrack")));
    }
    let _ = app.run_on_main_thread(move || tell(now.as_ref()));
}

pub const HIDDEN: &str = "--hidden";

#[tauri::command]
pub fn start_hidden() -> bool {
    std::env::args().any(|a| a == HIDDEN)
}

#[tauri::command]
pub fn system_show(app: AppHandle) {
    show(&app);
}

#[tauri::command]
pub fn system_quit(app: AppHandle) {
    app.exit(0);
}

#[derive(Serialize)]
pub struct Light {
    on: bool,
    now: bool,
}

#[tauri::command]
pub async fn system_light(on: Option<bool>) -> Result<Light, String> {
    #[cfg(target_os = "linux")]
    return crate::desktop::light(on).map(|(on, now)| Light { on, now }).map_err(|e| e.to_string());
    #[cfg(not(target_os = "linux"))]
    {
        let _ = on;
        Ok(Light { on: false, now: false })
    }
}

#[tauri::command]
pub fn system_again(app: AppHandle) {
    app.state::<System>().again.store(true, Ordering::Relaxed);
    app.exit(0);
}

pub fn leave(app: &AppHandle) {
    #[cfg(target_os = "linux")]
    if app.state::<System>().again.load(Ordering::Relaxed) {
        crate::desktop::start_again();
    }
    #[cfg(not(target_os = "linux"))]
    let _ = app;
}

fn tray(app: &AppHandle) -> tauri::Result<Tray> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let song = MenuItem::with_id(app, "song", "Nothing plays", false, None::<&str>)?;
    let toggle = item("toggle", "Play")?;
    let menu = Menu::with_items(
        app,
        &[
            &song,
            &toggle,
            &item("next", "Next")?,
            &item("previous", "Previous")?,
            &PredefinedMenuItem::separator(app)?,
            &item("open", "Open Zoundtrack")?,
            &item("quit", "Quit Zoundtrack")?,
        ],
    )?;
    let mac = cfg!(target_os = "macos");
    let picture = if mac {
        tauri::include_image!("icons/tray-mac.png")
    } else {
        tauri::include_image!("icons/tray.png")
    };
    let builder = TrayIconBuilder::with_id("main");
    let builder = if mac { builder.icon_templated(picture) } else { builder.icon(picture) };
    let icon = builder
        .tooltip("Zoundtrack")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle" => wish(app, Wish::Toggle),
            "next" => wish(app, Wish::Next),
            "previous" => wish(app, Wish::Previous),
            "open" => show(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            use tauri::tray::{MouseButton::Left, MouseButtonState::Up, TrayIconEvent::Click};
            if let Click { button: Left, button_state: Up, .. } = event {
                show(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(Tray { icon, song, toggle })
}

#[tauri::command]
pub async fn system_tray() -> bool {
    #[cfg(target_os = "linux")]
    return crate::desktop::shows_tray().await;
    #[cfg(not(target_os = "linux"))]
    true
}

#[tauri::command]
pub async fn system_stay(app: AppHandle, on: bool, patient: bool) -> bool {
    #[cfg(target_os = "linux")]
    if on {
        let mut left = if patient { 60 } else { 0 };
        while !crate::desktop::shows_tray().await {
            if left == 0 {
                return false;
            }
            left -= 1;
            tokio::time::sleep(Duration::from_millis(500)).await;
        }
    }
    #[cfg(not(target_os = "linux"))]
    let _ = patient;
    let (told, hear) = tokio::sync::oneshot::channel();
    let handle = app.clone();
    let asked = app.run_on_main_thread(move || {
        let system = handle.state::<System>();
        let mut kept = system.tray.lock().expect("never poisoned");
        if !on {
            *kept = None;
            handle.remove_tray_by_id("main");
        } else if kept.is_none() {
            let made = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| tray(&handle)));
            *kept = made.ok().and_then(Result::ok);
        }
        let _ = told.send(kept.is_some());
    });
    asked.is_ok() && hear.await.unwrap_or(false)
}

pub fn stays(app: &AppHandle) -> bool {
    app.state::<System>().tray.lock().expect("never poisoned").is_some()
}

#[tauri::command]
pub async fn system_say(app: AppHandle, title: String, text: String) {
    use tauri_plugin_notification::NotificationExt;
    let short = |t: String| t.chars().take(200).collect::<String>();
    let _ = app.notification().builder().title(short(title)).body(short(text)).show();
}

#[tauri::command]
pub async fn system_autostart(app: AppHandle, on: Option<bool>) -> Result<bool, String> {
    if cfg!(debug_assertions) && on == Some(true) && !crate::trial() {
        return Err("Only a finished Zoundtrack can do that, not the one started with pnpm app.".into());
    }
    #[cfg(target_os = "linux")]
    {
        let _ = app;
        if let Some(on) = on {
            crate::desktop::start_with_computer(on).map_err(|e| e.to_string())?;
        }
        Ok(crate::desktop::starts())
    }
    #[cfg(not(target_os = "linux"))]
    {
        use tauri_plugin_autostart::ManagerExt;
        let start = app.autolaunch();
        match on {
            Some(true) => start.enable().map_err(|e| e.to_string())?,
            Some(false) => start.disable().map_err(|e| e.to_string())?,
            None => {}
        }
        Ok(start.is_enabled().unwrap_or(false))
    }
}

pub async fn refresh_autostart(app: AppHandle) {
    if !cfg!(debug_assertions) && system_autostart(app.clone(), None).await == Ok(true) {
        let _ = system_autostart(app, Some(true)).await;
    }
}
