use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tauri::{
    AppHandle, Emitter, Manager, State as Shared, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};

use crate::helper::{self, Helper};

pub const ARGUMENT: &str = "--overlay-window";
pub const PRESS: &str = "--overlay";

#[derive(Default)]
pub struct Overlay {
    helper: Helper,
    wanted: AtomicBool,
}

fn start(app: &AppHandle) -> Result<(), String> {
    if cfg!(target_os = "macos") {
        return Err("not on a Mac".into());
    }
    let handle = app.clone();
    app.state::<Overlay>().helper.start(ARGUMENT, &[], move |said| {
        let overlay = handle.state::<Overlay>();
        if let Some(message) = said {
            if message["say"] == "ready" && overlay.wanted.swap(false, Ordering::Relaxed) {
                overlay.helper.tell(&json!({"do": "show"}));
            }
            if message["say"] == "main" {
                return crate::system::show(&handle);
            }
            let _ = handle.emit_to("main", "overlay", message);
        } else if overlay.helper.sweep() {
            let _ = handle.emit_to("main", "overlay", json!({"say": "closed"}));
        }
    })
}

pub fn press(app: &AppHandle) {
    let overlay = app.state::<Overlay>();
    if overlay.helper.tell(&json!({"do": "toggle"})) {
        return;
    }
    overlay.wanted.store(true, Ordering::Relaxed);
    if start(app).is_err() {
        let _ = app.emit_to("main", "overlay", json!({"say": "impossible"}));
    }
}

#[tauri::command]
pub fn overlay_press(app: AppHandle) {
    press(&app);
}

#[tauri::command]
pub async fn overlay_warm(app: AppHandle) -> Result<(), String> {
    if app.state::<Overlay>().helper.runs() { Ok(()) } else { start(&app) }
}

#[tauri::command]
pub fn overlay_tell(overlay: Shared<'_, Overlay>, message: Value) -> bool {
    overlay.helper.tell(&message)
}

#[tauri::command]
pub fn overlay_end(overlay: Shared<'_, Overlay>) {
    overlay.helper.stop();
}

static ROUND: AtomicU64 = AtomicU64::new(0);
static OPEN: AtomicBool = AtomicBool::new(false);
static SHOWN: Mutex<Option<Instant>> = Mutex::new(None);
const YOUNG: Duration = Duration::from_millis(1100);

fn cover(window: &WebviewWindow) -> tauri::Result<()> {
    if cfg!(target_os = "linux") {
        return window.set_fullscreen(true);
    }
    let mouse = window.cursor_position()?;
    let screen = match window.monitor_from_point(mouse.x, mouse.y)? {
        Some(screen) => Some(screen),
        None => window.primary_monitor()?,
    };
    if let Some(screen) = screen {
        window.set_position(*screen.position())?;
        window.set_size(*screen.size())?;
    }
    Ok(())
}

fn show(window: &WebviewWindow) {
    if OPEN.swap(true, Ordering::Relaxed) {
        return;
    }
    ROUND.fetch_add(1, Ordering::Relaxed);
    *SHOWN.lock().expect("never poisoned") = Some(Instant::now());
    let _ = window.emit("tell", json!({"open": true}));
    let _ = cover(window);
    let _ = window.show();
    let _ = window.set_always_on_top(true);
    let _ = window.set_focus();
    #[cfg(target_os = "linux")]
    with_keyboard(window);
    helper::say(&json!({"say": "shown"}));
}

#[cfg(target_os = "linux")]
fn with_keyboard(window: &WebviewWindow) {
    use gtk::prelude::*;
    let copy = window.clone();
    let _ = window.run_on_main_thread(move || {
        let Ok(outer) = copy.gtk_window() else { return };
        let Some(inner) = outer.window().and_then(|w| w.downcast::<gdkx11::X11Window>().ok())
        else {
            return;
        };
        let now = gdkx11::x11_get_server_time(&inner);
        inner.set_user_time(now);
        outer.present_with_time(now);
    });
}

fn lost(window: WebviewWindow) {
    let round = ROUND.load(Ordering::Relaxed);
    std::thread::spawn(move || {
        for look in 0.. {
            std::thread::sleep(Duration::from_millis(150));
            let gone = !OPEN.load(Ordering::Relaxed) || ROUND.load(Ordering::Relaxed) != round;
            if gone || window.is_focused().unwrap_or(false) {
                return;
            }
            let young =
                SHOWN.lock().expect("never poisoned").is_some_and(|at| at.elapsed() < YOUNG);
            if !young || look > 8 {
                return leave(&window);
            }
            let _ = window.set_focus();
        }
    });
}

fn leave(window: &WebviewWindow) {
    if !OPEN.load(Ordering::Relaxed) {
        return;
    }
    let _ = window.emit("tell", json!({"open": false}));
    let (window, round) = (window.clone(), ROUND.load(Ordering::Relaxed));
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(400));
        if ROUND.load(Ordering::Relaxed) == round {
            hide(&window);
        }
    });
}

fn hide(window: &WebviewWindow) {
    if !OPEN.swap(false, Ordering::Relaxed) {
        return;
    }
    let _ = window.hide();
    helper::say(&json!({"say": "hidden"}));
}

#[tauri::command]
fn overlay_say(message: Value) {
    helper::say(&message);
}

#[tauri::command]
fn overlay_zoom(window: WebviewWindow, zoom: f64) {
    if (0.5..=3.0).contains(&zoom) {
        let _ = window.set_zoom(zoom);
    }
}

#[tauri::command]
fn overlay_hide(window: WebviewWindow) {
    hide(&window);
}

#[tauri::command]
fn overlay_ready(window: WebviewWindow) {
    helper::say(&json!({"say": "ready"}));
    std::thread::spawn(move || {
        helper::listen(|message| match message["do"].as_str() {
            Some("toggle") if OPEN.load(Ordering::Relaxed) => leave(&window),
            Some("toggle" | "show") => show(&window),
            Some("hide") => leave(&window),
            _ => drop(window.emit("tell", message)),
        });
        window.app_handle().exit(0);
    });
}

pub fn run(mut context: tauri::Context) {
    context.config_mut().app.windows.clear();
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("cover", |context, request, reply| {
            crate::covers::answer(context.app_handle(), request, reply);
        })
        .invoke_handler(tauri::generate_handler![
            overlay_say,
            overlay_zoom,
            overlay_hide,
            overlay_ready
        ])
        .setup(|app| {
            WebviewWindowBuilder::new(app, "overlay", WebviewUrl::default())
                .title("Zoundtrack overlay")
                .initialization_script("globalThis.zoundtrackOverlay = true")
                .inner_size(1280.0, 720.0)
                .decorations(false)
                .transparent(true)
                .shadow(false)
                .resizable(cfg!(target_os = "linux"))
                .always_on_top(true)
                .visible_on_all_workspaces(true)
                .skip_taskbar(true)
                .incognito(true)
                .visible(false)
                .build()?;
            #[cfg(debug_assertions)]
            crate::remote::listen(app.handle(), "ZT_REMOTE_OVERLAY", "overlay");
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Focused(false) = event
                && let Some(window) = window.app_handle().get_webview_window("overlay")
            {
                lost(window);
            }
        })
        .run(context)
        .expect("the overlay could not be opened");
}
