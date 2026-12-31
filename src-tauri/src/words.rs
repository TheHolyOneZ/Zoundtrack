use serde_json::{Value, json};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, State as Shared, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};

use crate::helper::{self, Helper};

pub const ARGUMENT: &str = "--words";
const WIDE: f64 = 1100.0;
const ABOVE: f64 = 64.0;

#[derive(Default)]
pub struct Words(Helper);

#[tauri::command]
pub async fn words_open(
    app: AppHandle,
    words: Shared<'_, Words>,
    high: f64,
    at: Option<(i32, i32)>,
) -> Result<(), String> {
    let mut place = vec![(high.round() as i32).to_string()];
    place.extend(at.into_iter().flat_map(|(x, y)| [x.to_string(), y.to_string()]));
    words.0.start(ARGUMENT, &place, move |said| {
        if let Some(message) = said {
            if message["say"] == "look" {
                crate::system::show(&app);
            }
            let _ = app.emit_to("main", "words", message);
        } else if app.state::<Words>().0.sweep() {
            let _ = app.emit_to("main", "words", json!({"say": "closed"}));
        }
    })
}

#[tauri::command]
pub fn words_close(words: Shared<'_, Words>) {
    words.0.stop();
}

#[tauri::command]
pub fn words_tell(words: Shared<'_, Words>, message: Value) -> bool {
    words.0.tell(&message)
}

#[tauri::command]
fn words_say(message: Value) {
    helper::say(&message);
}

#[tauri::command]
fn words_ready(window: tauri::WebviewWindow) {
    words_say(json!({"say": "ready"}));
    std::thread::spawn(move || {
        helper::listen(|message| {
            if let Some(high) = message["high"].as_f64() {
                grow(&window, high);
            }
            let _ = window.emit("tell", message);
        });
        window.app_handle().exit(0);
    });
}

fn grow(window: &tauri::WebviewWindow, high: f64) {
    let (Ok(scale), Ok(size), Ok(at)) =
        (window.scale_factor(), window.inner_size(), window.outer_position())
    else {
        return;
    };
    let more = (high * scale).round() as i32 - size.height as i32;
    if more.abs() < 2 {
        return;
    }
    #[cfg(target_os = "linux")]
    {
        use gtk::prelude::*;
        let copy = window.clone();
        let _ = window.run_on_main_thread(move || {
            if let Ok(inner) = copy.gtk_window() {
                inner.set_size_request(WIDE as i32, high.round() as i32);
            }
        });
    }
    #[cfg(not(target_os = "linux"))]
    let _ = window.set_size(tauri::LogicalSize::new(WIDE, high));
    let _ = window.set_position(PhysicalPosition::new(at.x, at.y - more));
}

#[derive(Clone, Copy, serde::Deserialize)]
struct Part {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

#[cfg(target_os = "linux")]
#[tauri::command]
fn words_hold(window: tauri::WebviewWindow, part: Option<Part>) {
    use gtk::{cairo, prelude::*};
    let copy = window.clone();
    let _ = window.run_on_main_thread(move || {
        let Some(inner) = copy.gtk_window().ok().and_then(|w| w.window()) else { return };
        let region = part.map_or_else(
            || cairo::RectangleInt::new(0, 0, inner.width(), inner.height()),
            |p| cairo::RectangleInt::new(p.x as i32, p.y as i32, p.width as i32, p.height as i32),
        );
        inner.input_shape_combine_region(&cairo::Region::create_rectangle(&region), 0, 0);
    });
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn words_hold(window: tauri::WebviewWindow, part: Option<Part>) {
    use std::sync::{Mutex, Once};
    static HELD: Mutex<Option<Part>> = Mutex::new(None);
    static FOLLOWS: Once = Once::new();
    *HELD.lock().expect("never poisoned") = part;
    FOLLOWS.call_once(|| {
        std::thread::spawn(move || {
            let mut through = false;
            loop {
                std::thread::sleep(std::time::Duration::from_millis(40));
                let held = *HELD.lock().expect("never poisoned");
                let over = held.is_none_or(|p| {
                    let (Ok(mouse), Ok(at), Ok(scale)) =
                        (window.cursor_position(), window.inner_position(), window.scale_factor())
                    else {
                        return false;
                    };
                    let x = (mouse.x - f64::from(at.x)) / scale - p.x;
                    let y = (mouse.y - f64::from(at.y)) / scale - p.y;
                    (0.0..p.width).contains(&x) && (0.0..p.height).contains(&y)
                });
                if over == through {
                    through = !over;
                    let _ = window.set_ignore_cursor_events(through);
                    if through {
                        let _ = window.emit("hand-left", ());
                    }
                }
            }
        });
    });
}

fn on_a_screen(screens: &[tauri::Monitor], x: i32, y: i32) -> bool {
    screens.iter().any(|m| {
        let (at, size) = (m.position(), m.size());
        x + 200 >= at.x
            && x + 200 < at.x + size.width as i32
            && y >= at.y
            && y + 60 < at.y + size.height as i32
    })
}

pub fn run(mut context: tauri::Context) {
    context.config_mut().app.windows.clear();
    let given: Vec<i32> = std::env::args().skip(2).filter_map(|n| n.parse().ok()).collect();
    let high = given.first().map_or(200.0, |h| f64::from(*h));
    let place = given.get(1..).unwrap_or_default().to_vec();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![words_say, words_ready, words_hold])
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            let window = WebviewWindowBuilder::new(app, "words", WebviewUrl::default())
                .title("Zoundtrack lyrics")
                .initialization_script("globalThis.zoundtrackWords = true")
                .inner_size(WIDE, high)
                .decorations(false)
                .transparent(true)
                .shadow(false)
                .resizable(false)
                .always_on_top(true)
                .visible_on_all_workspaces(true)
                .skip_taskbar(true)
                .focused(false)
                .incognito(true)
                .visible(false)
                .build()?;
            let kept = match place[..] {
                [x, y] if on_a_screen(&window.available_monitors()?, x, y) => {
                    Some(PhysicalPosition::new(x, y))
                }
                _ => None,
            };
            let at = kept.or(window.primary_monitor()?.map(|m| {
                let (size, scale) = (m.size(), m.scale_factor());
                let own = WIDE.min(f64::from(size.width) / scale) * scale;
                PhysicalPosition::new(
                    m.position().x + ((f64::from(size.width) - own) / 2.0) as i32,
                    m.position().y + size.height as i32 - ((high + ABOVE) * scale) as i32,
                )
            }));
            if let Some(at) = at {
                window.set_position(at)?;
            }
            window.show()?;
            #[cfg(target_os = "linux")]
            crate::system::watch_mouse(app.handle(), "words");
            Ok(())
        })
        .on_window_event(|_, event| {
            if let WindowEvent::Moved(at) = event {
                words_say(json!({"say": "moved", "at": [at.x, at.y]}));
            }
        })
        .run(context)
        .expect("the lyrics window could not be opened");
}
