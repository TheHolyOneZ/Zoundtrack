use std::{io::Write, path::PathBuf, sync::Arc, time::SystemTime};

use anyhow::{Context, Result};
use librespot_core::{Session, authentication::Credentials};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::{
    io::{AsyncBufReadExt, BufReader},
    sync::Mutex,
};
use zt_engine::{
    cache::Cache,
    collection,
    library::Reader,
    lists::{self, Entry},
    login,
};

#[derive(Deserialize)]
struct Request {
    id: u64,
    ask: Ask,
}

#[derive(Clone, Deserialize)]
#[serde(tag = "what", rename_all = "camelCase")]
enum Ask {
    Login,
    Connect { login: Credentials },
    Forget,
    Home,
    Library,
    Liked,
    Playlist { id: String },
    Album { id: String },
    Artist { id: String },
    Search { text: String },
    Radio { id: String },
    Lyrics { id: String },
    Like { id: String, on: bool },
    ListNew { title: String, songs: Vec<String> },
    ListAdd { id: String, songs: Vec<String> },
    ListRemove { id: String, songs: Vec<Entry> },
    ListMove { id: String, songs: Vec<Entry>, before: Option<Entry> },
    ListName { id: String, title: String },
    ListForget { id: String },
}

impl Ask {
    fn page(&self) -> Option<String> {
        Some(match self {
            Ask::Home => "home".into(),
            Ask::Library => "library".into(),
            Ask::Liked => "liked".into(),
            Ask::Playlist { id } => format!("playlist {id}"),
            Ask::Album { id } => format!("album {id}"),
            Ask::Artist { id } => format!("artist {id}"),
            _ => return None,
        })
    }
}

fn say(message: &Value) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{message}");
    let _ = out.flush();
}

struct Watcher;

impl log::Log for Watcher {
    fn enabled(&self, meta: &log::Metadata) -> bool {
        meta.level() <= log::Level::Error && meta.target().starts_with("librespot")
    }
    fn log(&self, record: &log::Record) {
        let text = record.args().to_string();
        if text.contains("does not support") && text.contains("accounts") {
            say(&json!({"event": "free"}));
        }
    }
    fn flush(&self) {}
}

struct Engine {
    cache: Cache,
    device: String,
    account: Mutex<Account>,
}

#[derive(Default)]
struct Account {
    login: Option<Credentials>,
    session: Option<Session>,
}

impl Engine {
    async fn session(&self) -> Result<Session> {
        let mut account = self.account.lock().await;
        if let Some(session) = account.session.as_ref().filter(|s| !s.is_invalid()) {
            return Ok(session.clone());
        }
        let login = account.login.clone().context("not logged in")?;
        let (session, again) = login::connect(login, &self.device).await?;
        account.login = Some(again);
        account.session = Some(session.clone());
        say(&json!({"event": "connected"}));
        Ok(session)
    }

    async fn log_in(&self, login: Credentials) -> Result<Value> {
        let (session, again) = login::connect(login, &self.device).await?;
        let kept = serde_json::to_value(&again)?;
        let mut account = self.account.lock().await;
        account.login = Some(again);
        account.session = Some(session);
        Ok(kept)
    }

    async fn load(&self, ask: &Ask) -> Result<Value> {
        fn json(value: impl Serialize) -> Result<Value> {
            Ok(serde_json::to_value(value)?)
        }
        let session = self.session().await?;
        let reader = Reader { session: &session, cache: &self.cache };
        match ask {
            Ask::Home => {
                let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH)?;
                json(reader.home(i64::try_from(now.as_millis())?).await?)
            }
            Ask::Library => json(reader.library().await?),
            Ask::Liked => json(reader.liked().await?),
            Ask::Playlist { id } => json(reader.playlist(id).await?),
            Ask::Album { id } => json(reader.album(id).await?),
            Ask::Artist { id } => json(reader.artist(id).await?),
            Ask::Search { text } => json(reader.search(text).await?),
            Ask::Radio { id } => json(reader.radio(id).await?),
            Ask::Lyrics { id } => json(reader.lyrics(id).await?),
            Ask::Like { id, on } => json(collection::like(&session, id, *on).await?),
            Ask::ListNew { title, songs } => json(lists::create(&session, title, songs).await?),
            Ask::ListAdd { id, songs } => json(reader.add_to_list(id, songs).await?),
            Ask::ListRemove { id, songs } => json(reader.remove_from_list(id, songs).await?),
            Ask::ListMove { id, songs, before } => {
                json(reader.move_in_list(id, songs, before.as_ref()).await?)
            }
            Ask::ListName { id, title } => json(lists::rename(&session, id, title).await?),
            Ask::ListForget { id } => json(lists::forget(&session, id).await?),
            Ask::Login | Ask::Connect { .. } | Ask::Forget => unreachable!("handled before"),
        }
    }

    async fn answer(self: Arc<Self>, Request { id, ask }: Request) {
        let done = match &ask {
            Ask::Login => match login::in_browser().await {
                Ok(login) => self.log_in(login).await,
                Err(e) => Err(e),
            },
            Ask::Connect { .. } => match self.session().await {
                Ok(_) => serde_json::to_value(&self.account.lock().await.login).map_err(Into::into),
                Err(e) => Err(e),
            },
            Ask::Forget => {
                *self.account.lock().await = Account::default();
                self.cache.forget().map(|()| Value::Null)
            }
            ask => match ask.page() {
                Some(key) => return self.page(id, ask, &key).await,
                None => self.load(ask).await,
            },
        };
        match done {
            Ok(ok) => say(&json!({"id": id, "ok": ok})),
            Err(e) => say(&json!({"id": id, "error": short(&e)})),
        }
    }

    async fn page(&self, id: u64, ask: &Ask, key: &str) {
        let kept = self.cache.page(key).and_then(|p| serde_json::from_str::<Value>(&p).ok());
        let waiting = kept.is_none();
        if let Some(kept) = kept {
            say(&json!({"id": id, "ok": kept}));
        }
        match self.load(ask).await {
            Ok(page) => {
                let new = self.cache.keep_page(key, &page.to_string()).unwrap_or(true);
                if waiting {
                    say(&json!({"id": id, "ok": page}));
                } else if new {
                    say(&json!({"event": "fresh", "key": key, "data": page}));
                }
            }
            Err(e) if waiting => say(&json!({"id": id, "error": short(&e)})),
            Err(_) => {}
        }
    }
}

fn short(e: &anyhow::Error) -> String {
    let text = e.to_string();
    if text.contains("Bad credentials") {
        return "refused".into();
    }
    if text.contains("Premium account required") {
        say(&json!({"event": "free"}));
    }
    text.split(['{', '\n']).next().unwrap_or_default().trim().to_owned()
}

#[tokio::main]
async fn main() -> Result<()> {
    log::set_logger(&Watcher).expect("the first logger");
    log::set_max_level(log::LevelFilter::Error);
    let mut args = std::env::args_os().skip(1);
    let file: PathBuf = args.next().context("the first argument is the cache file")?.into();
    let device = args.next().context("the second argument is the device id")?;
    let engine = Arc::new(Engine {
        cache: Cache::open(&file)?,
        device: device.to_string_lossy().into_owned(),
        account: Mutex::default(),
    });
    let mut lines = BufReader::new(tokio::io::stdin()).lines();
    while let Some(line) = lines.next_line().await? {
        match serde_json::from_str::<Request>(&line) {
            Ok(request) => {
                if let Ask::Connect { login } = &request.ask {
                    engine.account.lock().await.login.get_or_insert_with(|| login.clone());
                }
                tokio::spawn(engine.clone().answer(request));
            }
            Err(e) => say(&json!({"event": "misunderstood", "why": e.to_string()})),
        }
    }
    Ok(())
}
