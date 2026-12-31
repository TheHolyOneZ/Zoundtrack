use std::{
    collections::HashMap,
    path::PathBuf,
    process::Stdio,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};

use serde::Serialize;
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager, State as Shared};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, Command},
    sync::{oneshot, watch},
};

use crate::keep::{self, Kept};

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Account {
    None,
    Browser,
    Connecting,
    Ready,
    Offline,
    Free,
}

type Answer = Result<Value, String>;
type Waiting = Arc<Mutex<HashMap<u64, oneshot::Sender<Answer>>>>;

struct Engine {
    child: Child,
    input: ChildStdin,
}

pub struct Library {
    cache: PathBuf,
    engine: tokio::sync::Mutex<Option<Engine>>,
    waiting: Waiting,
    account: Mutex<Account>,
    next: AtomicU64,
    opened: watch::Sender<bool>,
}

fn program() -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    if let Some(other) = std::env::var_os("ZT_ENGINE") {
        return Some(other.into());
    }
    let name = if cfg!(windows) { "zt-engine.exe" } else { "zt-engine" };
    Some(std::env::current_exe().ok()?.parent()?.join(name))
}

async fn answer_of(told: oneshot::Receiver<Answer>) -> Answer {
    told.await.unwrap_or_else(|_| Err("the library process ended".into()))
}

const RETRY: Duration = Duration::from_secs(if cfg!(debug_assertions) { 3 } else { 15 });

impl Library {
    pub fn new(app: &AppHandle) -> tauri::Result<Self> {
        Ok(Self {
            cache: app.path().app_local_data_dir()?.join("library.sqlite"),
            engine: Default::default(),
            waiting: Default::default(),
            account: Mutex::new(Account::None),
            next: AtomicU64::new(1),
            opened: watch::Sender::new(false),
        })
    }

    fn set(&self, app: &AppHandle, account: Account) {
        *self.account.lock().expect("never poisoned") = account;
        let _ = app.emit("account", account);
    }

    fn is(&self) -> Account {
        *self.account.lock().expect("never poisoned")
    }

    async fn opened(&self) {
        let _ = self.opened.subscribe().wait_for(|opened| *opened).await;
    }

    pub async fn start(&self, app: &AppHandle) {
        let kept = tauri::async_runtime::spawn_blocking(keep::load).await.ok().flatten();
        let Some(kept) = kept else {
            self.opened.send_replace(true);
            return;
        };
        self.set(app, Account::Connecting);
        let connect = json!({"what": "connect", "login": kept.login});
        loop {
            let asked = self.send(app, connect.clone(), &kept.device).await;
            self.opened.send_replace(true);
            let done = match asked {
                Ok(told) => answer_of(told).await,
                Err(e) => Err(e),
            };
            if !matches!(self.is(), Account::Connecting | Account::Offline | Account::Ready) {
                return;
            }
            match done {
                Ok(login) => {
                    self.set(app, Account::Ready);
                    if login != kept.login {
                        let kept = Kept { login, ..kept };
                        let _ = tauri::async_runtime::spawn_blocking(move || keep::save(&kept)).await;
                    }
                    return;
                }
                Err(e) if e == "refused" => {
                    self.stop().await;
                    let _ = tauri::async_runtime::spawn_blocking(keep::forget).await;
                    return self.set(app, Account::None);
                }
                Err(_) => self.set(app, Account::Offline),
            }
            tokio::time::sleep(RETRY).await;
            if self.is() != Account::Offline {
                return;
            }
        }
    }

    async fn run(&self, app: &AppHandle, device: &str) -> Option<Engine> {
        let mut command = Command::new(program()?);
        command
            .arg(&self.cache)
            .arg(device)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true);
        #[cfg(windows)]
        command.creation_flags(0x0800_0000);
        let mut child = command.spawn().ok()?;
        let input = child.stdin.take()?;
        let mut lines = BufReader::new(child.stdout.take()?).lines();
        let (app, waiting) = (app.clone(), self.waiting.clone());
        tauri::async_runtime::spawn(async move {
            while let Ok(Some(line)) = lines.next_line().await {
                let Ok(mut message) = serde_json::from_str::<Value>(&line) else { continue };
                if let Some(id) = message["id"].as_u64() {
                    let answer = match message["error"].as_str() {
                        Some(error) => Err(error.to_owned()),
                        None => Ok(message["ok"].take()),
                    };
                    let asker = waiting.lock().expect("never poisoned").remove(&id);
                    if let Some(asker) = asker {
                        let _ = asker.send(answer);
                    }
                    continue;
                }
                match message["event"].as_str() {
                    Some("fresh") => drop(app.emit("fresh", message)),
                    Some("connected") => {
                        let library = app.state::<Library>();
                        if matches!(library.is(), Account::Connecting | Account::Offline) {
                            library.set(&app, Account::Ready);
                        }
                    }
                    Some("free") => {
                        keep::forget();
                        app.state::<Library>().set(&app, Account::Free);
                    }
                    _ => {}
                }
            }
            waiting.lock().expect("never poisoned").clear();
        });
        Some(Engine { child, input })
    }

    async fn ask(&self, app: &AppHandle, ask: Value) -> Answer {
        self.opened().await;
        self.ask_as(app, ask, "").await
    }

    async fn ask_as(&self, app: &AppHandle, ask: Value, device: &str) -> Answer {
        answer_of(self.send(app, ask, device).await?).await
    }

    async fn send(
        &self,
        app: &AppHandle,
        ask: Value,
        device: &str,
    ) -> Result<oneshot::Receiver<Answer>, String> {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let (tell, told) = oneshot::channel();
        {
            let mut engine = self.engine.lock().await;
            let running = engine.as_mut().is_some_and(|e| matches!(e.child.try_wait(), Ok(None)));
            if !running {
                if device.is_empty() {
                    return Err("not logged in".into());
                }
                *engine = self.run(app, device).await;
            }
            let engine = engine.as_mut().ok_or("the library process is missing")?;
            self.waiting.lock().expect("never poisoned").insert(id, tell);
            let line = format!("{}\n", json!({"id": id, "ask": ask}));
            engine.input.write_all(line.as_bytes()).await.map_err(|e| e.to_string())?;
            engine.input.flush().await.map_err(|e| e.to_string())?;
        }
        Ok(told)
    }

    async fn stop(&self) {
        self.engine.lock().await.take();
    }
}

#[tauri::command]
pub async fn account_state(library: Shared<'_, Library>) -> Result<Account, String> {
    library.opened().await;
    Ok(library.is())
}

#[tauri::command]
pub async fn account_login(app: AppHandle, library: Shared<'_, Library>) -> Result<bool, String> {
    library.opened().await;
    library.stop().await;
    library.set(&app, Account::Browser);
    let device = uuid::Uuid::new_v4().to_string();
    match library.ask_as(&app, json!({"what": "login"}), &device).await {
        Ok(login) => {
            library.set(&app, Account::Ready);
            let kept = Kept { device, login };
            let saved = tauri::async_runtime::spawn_blocking(move || keep::save(&kept)).await;
            Ok(saved.unwrap_or(false))
        }
        Err(e) => {
            if library.is() != Account::Free {
                library.set(&app, Account::None);
            }
            Err(e)
        }
    }
}

#[tauri::command]
pub async fn account_cancel(app: AppHandle, library: Shared<'_, Library>) -> Result<(), String> {
    library.stop().await;
    library.set(&app, Account::None);
    Ok(())
}

#[tauri::command]
pub async fn account_logout(app: AppHandle, library: Shared<'_, Library>) -> Result<(), String> {
    let _ = library.ask(&app, json!({"what": "forget"})).await;
    library.stop().await;
    let _ = tauri::async_runtime::spawn_blocking(keep::forget).await;
    library.set(&app, Account::None);
    Ok(())
}

#[tauri::command]
pub async fn library_ask(
    app: AppHandle,
    library: Shared<'_, Library>,
    ask: Value,
) -> Result<Value, String> {
    let known = [
        "home",
        "library",
        "liked",
        "playlist",
        "album",
        "artist",
        "search",
        "radio",
        "like",
        "listNew",
        "listAdd",
        "listRemove",
        "listMove",
        "listName",
        "listForget",
    ];
    if !ask["what"].as_str().is_some_and(|w| known.contains(&w)) {
        return Err("unknown question".into());
    }
    library.ask(&app, ask).await
}

pub async fn spotify_lyrics(app: &AppHandle, id: &str) -> Option<Value> {
    let ask = json!({"what": "lyrics", "id": id});
    app.state::<Library>().ask(app, ask).await.ok().filter(|v| !v.is_null())
}
