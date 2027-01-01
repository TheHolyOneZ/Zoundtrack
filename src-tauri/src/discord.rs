use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::{Value, json};
use tokio::{
    io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt, ReadHalf, WriteHalf},
    sync::{mpsc, watch},
    time::{sleep, timeout},
};

use crate::system::Now;

const ID: &str = "1588413054478188546";
const HOME: &str = "https://zsync.eu/zoundtrack/";
const LOGO: &str =
    "https://raw.githubusercontent.com/TheHolyOneZ/Zoundtrack/main/src-tauri/icons/icon.png";

const HELLO: u32 = 0;
const FRAME: u32 = 1;
const CLOSE: u32 = 2;
const PING: u32 = 3;
const PONG: u32 = 4;

const LARGEST: usize = 1 << 20;
const PATIENCE: Duration = Duration::from_secs(10);
const BETWEEN: Duration = Duration::from_secs(4);
const AGAIN: Duration = Duration::from_secs(20);

trait Pipe: AsyncRead + AsyncWrite + Send + Unpin {}
impl<T: AsyncRead + AsyncWrite + Send + Unpin> Pipe for T {}
type Stream = Box<dyn Pipe>;

pub struct Discord(watch::Sender<Option<Value>>);

impl Discord {
    pub fn start() -> Self {
        let (tell, wanted) = watch::channel(None);
        tauri::async_runtime::spawn(serve(wanted, find));
        Self(tell)
    }

    pub fn tell(&self, on: bool, now: Option<&Now>) {
        let time = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
        let wish = on.then(|| now.map_or(Value::Null, |n| activity(n, time.as_secs_f64())));
        self.0.send_replace(wish);
    }
}

fn fit(text: &str) -> Option<String> {
    let text: String = text.trim().chars().take(128).collect();
    match text.chars().count() {
        0 => None,
        1 => Some(text + "\u{2800}"),
        _ => Some(text),
    }
}

fn activity(now: &Now, time: f64) -> Value {
    if !now.playing {
        return Value::Null;
    }
    let web = |url: &&str, most: usize| url.starts_with("https://") && url.len() <= most;
    let mut all = json!({ "type": 2, "instance": false });
    if let Some(title) = fit(&now.title) {
        all["details"] = title.into();
    }
    if let Some(artist) = fit(&now.artist) {
        all["state"] = artist.into();
    }
    all["assets"] = match now.cover.as_deref().filter(|c| web(c, 256)) {
        Some(cover) => {
            json!({ "large_image": cover, "small_image": LOGO, "small_text": "Zoundtrack" })
        }
        None => json!({ "large_image": LOGO }),
    };
    if let Some(album) = fit(&now.album) {
        all["assets"]["large_text"] = album.into();
    }
    if now.seconds > 0.0 {
        let speed = if now.speed > 0.0 { now.speed } else { 1.0 };
        let start = time - now.at / speed;
        let end = start + now.seconds / speed;
        all["timestamps"] =
            json!({ "start": (start * 1000.0) as u64, "end": (end * 1000.0) as u64 });
    }
    let mut buttons = vec![json!({ "label": "Get Zoundtrack", "url": HOME })];
    if let Some(link) = now.link.as_deref().filter(|l| web(l, 512)) {
        buttons.insert(0, json!({ "label": "Play this song", "url": link }));
    }
    all["buttons"] = buttons.into();
    all
}

fn same(one: &Value, other: &Value) -> bool {
    let apart = |which: &str| {
        let at = |v: &Value| v["timestamps"][which].as_u64().unwrap_or(0);
        at(one).abs_diff(at(other))
    };
    let rest = |v: &Value| {
        let mut v = v.clone();
        if let Some(all) = v.as_object_mut() {
            all.remove("timestamps");
        }
        v
    };
    apart("start") < 1500 && apart("end") < 1500 && rest(one) == rest(other)
}

#[cfg(unix)]
async fn find() -> Option<Line> {
    const INSIDE: [&str; 6] = [
        "",
        "app/com.discordapp.Discord",
        "app/com.discordapp.DiscordCanary",
        ".flatpak/dev.vencord.Vesktop/xdg-run",
        "snap.discord",
        "snap.discord-canary",
    ];
    let named = ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"].into_iter().filter_map(std::env::var_os);
    let mut folders: Vec<std::path::PathBuf> = named.map(Into::into).collect();
    folders.push("/tmp".into());
    for folder in folders {
        for inside in INSIDE {
            for n in 0..10 {
                let path = folder.join(inside).join(format!("discord-ipc-{n}"));
                let Ok(stream) = tokio::net::UnixStream::connect(path).await else { continue };
                if let Some(line) = Line::open(Box::new(stream)).await {
                    return Some(line);
                }
            }
        }
    }
    None
}

#[cfg(windows)]
async fn find() -> Option<Line> {
    for n in 0..10 {
        let name = format!(r"\\.\pipe\discord-ipc-{n}");
        let Ok(stream) = tokio::net::windows::named_pipe::ClientOptions::new().open(name) else {
            continue;
        };
        if let Some(line) = Line::open(Box::new(stream)).await {
            return Some(line);
        }
    }
    None
}

async fn read(stream: &mut ReadHalf<Stream>) -> Option<(u32, Value)> {
    let kind = stream.read_u32_le().await.ok()?;
    let length = stream.read_u32_le().await.ok()? as usize;
    if length > LARGEST {
        return None;
    }
    let mut body = vec![0; length];
    stream.read_exact(&mut body).await.ok()?;
    Some((kind, serde_json::from_slice(&body).ok()?))
}

struct Line {
    write: WriteHalf<Stream>,
    heard: mpsc::Receiver<(u32, Value)>,
    reader: tokio::task::JoinHandle<()>,
    count: u32,
}

impl Drop for Line {
    fn drop(&mut self) {
        self.reader.abort();
    }
}

impl Line {
    async fn open(stream: Stream) -> Option<Self> {
        let (mut from, write) = tokio::io::split(stream);
        let (tell, heard) = mpsc::channel(8);
        let reader = tokio::spawn(async move {
            while let Some(said) = read(&mut from).await {
                if tell.send(said).await.is_err() {
                    return;
                }
            }
        });
        let mut line = Self { write, heard, reader, count: 0 };
        line.send(HELLO, &json!({ "v": 1, "client_id": ID })).await?;
        let said = timeout(PATIENCE, line.next()).await.ok()??;
        (said["evt"] == "READY").then_some(line)
    }

    async fn send(&mut self, kind: u32, what: &Value) -> Option<()> {
        let body = what.to_string();
        let mut all = Vec::with_capacity(body.len() + 8);
        all.extend(kind.to_le_bytes());
        all.extend((body.len() as u32).to_le_bytes());
        all.extend(body.as_bytes());
        timeout(PATIENCE, self.write.write_all(&all)).await.ok()?.ok()
    }

    async fn next(&mut self) -> Option<Value> {
        loop {
            match self.heard.recv().await? {
                (FRAME, said) => return Some(said),
                (PING, said) => self.send(PONG, &said).await?,
                (CLOSE, _) => return None,
                _ => {}
            }
        }
    }

    async fn show(&mut self, what: &Value) -> Option<()> {
        self.count += 1;
        let nonce = self.count.to_string();
        let args = json!({ "pid": std::process::id(), "activity": what });
        self.send(FRAME, &json!({ "cmd": "SET_ACTIVITY", "nonce": nonce, "args": args })).await?;
        let answer = async {
            loop {
                let said = self.next().await?;
                if said["nonce"] == nonce.as_str() {
                    return Some(said);
                }
            }
        };
        let said = timeout(PATIENCE, answer).await.ok()??;
        if said["evt"] == "ERROR" {
            log::warn!("Discord did not take it: {}", said["data"]["message"]);
        }
        Some(())
    }

    async fn gone(&mut self) {
        while self.next().await.is_some() {}
    }
}

async fn serve(mut wanted: watch::Receiver<Option<Value>>, find: impl AsyncFn() -> Option<Line>) {
    let mut line: Option<Line> = None;
    let mut shown = Value::Null;
    loop {
        let wish = wanted.borrow_and_update().clone();
        let something = wish.as_ref().is_some_and(|w| !w.is_null());
        match wish {
            None => line = None,
            Some(wish) if line.is_none() || !same(&wish, &shown) => {
                if line.is_none() && something {
                    line = find().await;
                }
                if let Some(open) = &mut line {
                    if open.show(&wish).await.is_some() {
                        shown = wish;
                        sleep(BETWEEN).await;
                    } else {
                        line = None;
                    }
                }
            }
            Some(_) => {}
        }
        let more = match &mut line {
            Some(open) => tokio::select! {
                more = wanted.changed() => more,
                () = open.gone() => {
                    line = None;
                    Ok(())
                }
            },
            None if something => timeout(AGAIN, wanted.changed()).await.unwrap_or(Ok(())),
            None => wanted.changed().await,
        };
        if more.is_err() {
            return;
        }
    }
}
