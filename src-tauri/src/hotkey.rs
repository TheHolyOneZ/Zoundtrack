use std::{
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};

use serde::Serialize;
use tauri::{AppHandle, Emitter, State as Shared};
use tokio::sync::Mutex;

#[derive(Default)]
pub struct Hotkey(Mutex<Kept>);

#[derive(Default)]
struct Kept {
    keys: Option<String>,
    #[cfg(target_os = "linux")]
    portal: Option<portal::Bound>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", tag = "is")]
pub enum Told {
    Ready { keys: Option<String> },
    Taken { by: Option<String> },
    #[cfg(target_os = "linux")]
    Refused,
    #[cfg(target_os = "linux")]
    Impossible,
}

fn wayland() -> bool {
    cfg!(target_os = "linux") && std::env::var_os("WAYLAND_DISPLAY").is_some()
}

#[tauri::command]
pub fn hotkey_by_desktop() -> bool {
    wayland()
}

static LISTENS: AtomicBool = AtomicBool::new(false);
static LAST: std::sync::Mutex<Option<Instant>> = std::sync::Mutex::new(None);

#[tauri::command]
pub fn hotkey_listen(window: tauri::WebviewWindow, on: bool) {
    LISTENS.store(on, Ordering::Relaxed);
    if !on {
        *LAST.lock().expect("never poisoned") = Some(Instant::now());
    }
    #[cfg(target_os = "linux")]
    if wayland() {
        use gtk::{gdk, prelude::*};
        let copy = window.clone();
        let _ = window.run_on_main_thread(move || {
            let Some(inner) = copy.gtk_window().ok().and_then(|w| w.window()) else { return };
            let Some(seat) = inner.display().default_seat() else { return };
            if on {
                seat.grab(&inner, gdk::SeatCapabilities::KEYBOARD, true, None, None, None);
            } else {
                seat.ungrab();
            }
        });
    }
    #[cfg(not(target_os = "linux"))]
    let _ = window;
}

#[tauri::command]
pub async fn hotkey_set(
    app: AppHandle,
    hotkey: Shared<'_, Hotkey>,
    keys: Option<String>,
    chosen: bool,
) -> Result<Told, String> {
    let mut kept = hotkey.0.lock().await;
    #[cfg(not(target_os = "linux"))]
    let _ = chosen;
    #[cfg(target_os = "linux")]
    if wayland() {
        if let (true, Some(keys)) = (chosen, &keys)
            && let Some(by) = kde::take(keys).await
        {
            return Ok(Told::Taken { by: Some(by) });
        }
        let asks = chosen && !portal::kde();
        if !asks && let Some(old) = kept.portal.take() {
            old.end().await;
        }
        let Some(keys) = keys else {
            return Ok(Told::Ready { keys: None });
        };
        let (told, bound) = portal::bind(&app, &keys).await;
        if let Some(bound) = bound
            && let Some(old) = kept.portal.replace(bound)
        {
            old.end().await;
        }
        return Ok(told);
    }
    Ok(direct(&app, &mut kept, keys))
}

fn pressed(app: &AppHandle) {
    if LISTENS.load(Ordering::Relaxed) {
        let _ = app.emit_to("main", "hotkey-same", ());
        return;
    }
    let before = LAST.lock().expect("never poisoned").replace(Instant::now());
    if before.is_none_or(|at| at.elapsed() > Duration::from_millis(250)) {
        crate::overlay::press(app);
    }
}

fn direct(app: &AppHandle, kept: &mut Kept, keys: Option<String>) -> Told {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
    let all = app.global_shortcut();
    let Some(keys) = keys else {
        if let Some(old) = kept.keys.take() {
            let _ = all.unregister(old.as_str());
        }
        return Told::Ready { keys: None };
    };
    let old = kept.keys.clone();
    if old.as_ref() == Some(&keys) {
        return Told::Ready { keys: None };
    }
    let press = |app: &AppHandle, _: &_, event: tauri_plugin_global_shortcut::ShortcutEvent| {
        if event.state() == ShortcutState::Pressed {
            pressed(app);
        }
    };
    match all.on_shortcut(keys.as_str(), press) {
        Ok(()) => {
            kept.keys = Some(keys);
            if let Some(old) = old {
                let _ = all.unregister(old.as_str());
            }
            Told::Ready { keys: None }
        }
        Err(_) => Told::Taken { by: None },
    }
}

#[cfg(target_os = "linux")]
mod kde {
    use ashpd::zbus;

    use super::portal::{APP, ID, TITLE};

    type Keys = (Vec<i32>,);
    type Owner = (String, String, String, String, String, String, Vec<i32>, Vec<i32>);

    pub fn number(keys: &str) -> Option<i32> {
        let mut all = 0;
        for part in keys.split('+') {
            all |= match part {
                "Shift" => 0x0200_0000,
                "Ctrl" => 0x0400_0000,
                "Alt" => 0x0800_0000,
                "Super" => 0x1000_0000,
                "Space" => 0x20,
                "Insert" => 0x0100_0006,
                "Home" => 0x0100_0010,
                "End" => 0x0100_0011,
                "ArrowLeft" => 0x0100_0012,
                "ArrowUp" => 0x0100_0013,
                "ArrowRight" => 0x0100_0014,
                "ArrowDown" => 0x0100_0015,
                "PageUp" => 0x0100_0016,
                "PageDown" => 0x0100_0017,
                _ => match part.strip_prefix("Key").or_else(|| part.strip_prefix("Digit")) {
                    Some(sign) => i32::from(*sign.as_bytes().first()?),
                    None => 0x0100_002f + part.strip_prefix('F')?.parse::<i32>().ok()?,
                },
            };
        }
        Some(all)
    }

    pub async fn take(keys: &str) -> Option<String> {
        change(keys).await.unwrap_or_else(|why| {
            log::info!("no keys from KDE: {why}");
            None
        })
    }

    async fn change(keys: &str) -> zbus::Result<Option<String>> {
        let Some(wanted) = number(keys) else { return Ok(None) };
        let accel = zbus::Proxy::new(
            &zbus::Connection::session().await?,
            "org.kde.kglobalaccel",
            "/kglobalaccel",
            "org.kde.KGlobalAccel",
        )
        .await?;
        let action = [APP, ID, "Zoundtrack", TITLE];
        let now: Vec<Keys> = accel.call("shortcutKeys", &(&action[..],)).await?;
        if now.is_empty() {
            return Ok(None);
        }
        let wanted: Keys = (vec![wanted, 0, 0, 0],);
        let owners: Vec<Owner> =
            accel.call("globalShortcutsByKey", &(&wanted, &(0_i32,))).await?;
        if let Some((_, does, _, program, ..)) = owners.into_iter().find(|o| o.2 != APP) {
            return Ok(Some(format!("{program}: {does}")));
        }
        accel.call::<_, _, ()>("setForeignShortcutKeys", &(&action[..], &[wanted][..])).await?;
        Ok(None)
    }
}

#[cfg(target_os = "linux")]
mod portal {
    use ashpd::desktop::{
        CreateSessionOptions,
        global_shortcuts::{BindShortcutsOptions, GlobalShortcuts, NewShortcut},
    };
    use futures_util::StreamExt;
    use tauri::{AppHandle, async_runtime::JoinHandle};
    use tokio::sync::oneshot;

    use super::Told;

    pub use crate::desktop::APP;
    pub const ID: &str = "overlay";
    pub const TITLE: &str = "Open the music overlay";
    const USUAL: &str = "Ctrl+Alt+KeyJ";

    pub fn kde() -> bool {
        std::env::var("XDG_CURRENT_DESKTOP").is_ok_and(|d| d.contains("KDE"))
    }

    pub fn name(keys: &str, kde: bool) -> String {
        if kde || keys == USUAL {
            return ID.to_owned();
        }
        format!("{ID}-{}", keys.to_lowercase().replace('+', "-"))
    }

    pub struct Bound {
        stop: oneshot::Sender<()>,
        task: JoinHandle<()>,
    }
    impl Bound {
        pub async fn end(self) {
            let _ = self.stop.send(());
            let _ = tokio::time::timeout(std::time::Duration::from_secs(2), self.task).await;
        }
    }

    pub fn trigger(keys: &str) -> String {
        let one = |part: &str| match part {
            "Ctrl" => "CTRL".to_owned(),
            "Alt" => "ALT".to_owned(),
            "Shift" => "SHIFT".to_owned(),
            "Super" => "LOGO".to_owned(),
            "Space" => "space".to_owned(),
            "PageUp" => "Prior".to_owned(),
            "PageDown" => "Next".to_owned(),
            _ => match part.strip_prefix("Key").or_else(|| part.strip_prefix("Digit")) {
                Some(letter) => letter.to_lowercase(),
                None => part.strip_prefix("Arrow").unwrap_or(part).to_owned(),
            },
        };
        keys.split('+').map(one).collect::<Vec<_>>().join("+")
    }

    pub async fn bind(app: &AppHandle, keys: &str) -> (Told, Option<Bound>) {
        crate::desktop::introduce();
        if let Ok(id) = ashpd::AppID::try_from(APP) {
            let _ = ashpd::register_host_app(id).await;
        }
        match ask(app, keys).await {
            Ok(done) => done,
            Err(ashpd::Error::Response(_)) => (Told::Refused, None),
            Err(why) => {
                log::warn!("no key from this desktop: {why}");
                (Told::Impossible, None)
            }
        }
    }

    async fn ask(app: &AppHandle, keys: &str) -> ashpd::Result<(Told, Option<Bound>)> {
        let portal = GlobalShortcuts::new().await?;
        let session = portal.create_session(CreateSessionOptions::default()).await?;
        let id = name(keys, kde());
        let mut presses = portal.receive_activated().await?;
        let wish = NewShortcut::new(id.as_str(), TITLE)
            .preferred_trigger(Some(trigger(keys).as_str()));
        let answer = portal
            .bind_shortcuts(&session, &[wish], None, BindShortcutsOptions::default())
            .await?
            .response()?;
        let Some(got) = answer.shortcuts().iter().find(|s| s.id() == id) else {
            return Ok((Told::Refused, None));
        };
        let named = Some(got.trigger_description().to_owned()).filter(|t| !t.is_empty());
        let app = app.clone();
        let (stop, mut stopped) = oneshot::channel();
        let task = tauri::async_runtime::spawn(async move {
            loop {
                tokio::select! {
                    press = presses.next() => match press {
                        Some(press) if press.shortcut_id() == id => {
                            super::pressed(&app);
                        }
                        Some(_) => {}
                        None => return,
                    },
                    _ = &mut stopped => break,
                }
            }
            let _ = session.close().await;
        });
        Ok((Told::Ready { keys: named }, Some(Bound { stop, task })))
    }
}
