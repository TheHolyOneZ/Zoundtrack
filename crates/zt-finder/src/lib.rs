pub mod apple;
pub mod deezer;
pub mod link;
pub mod matcher;
pub mod people;
pub mod soundcloud;
pub mod spotify;
pub mod youtube;

use std::{sync::Arc, time::Duration};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::{Mutex, Semaphore};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Trouble {
    Offline,
    Missing,
    Changed,
    Unknown,
}
pub type Answer<T> = Result<T, Trouble>;

impl From<reqwest::Error> for Trouble {
    fn from(e: reqwest::Error) -> Self {
        match e.status().map(|s| s.as_u16()) {
            Some(400 | 403 | 404 | 410) => Self::Missing,
            _ if e.is_decode() => Self::Changed,
            _ => Self::Offline,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Song {
    pub id: String,
    pub title: String,
    pub artists: Vec<String>,
    pub album: String,
    pub seconds: f64,
    pub cover: Option<String>,
    pub year: u32,
    pub explicit: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub isrc: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Opened {
    pub kind: &'static str,
    pub from: &'static str,
    pub title: String,
    pub about: String,
    pub cover: Option<String>,
    pub songs: Vec<Song>,
    pub cut: bool,
}

const BROWSER: &str =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

#[derive(Clone)]
pub struct Finder {
    pub(crate) web: reqwest::Client,
    pub(crate) key: Arc<Mutex<Option<String>>>,
    gate: Arc<Semaphore>,
}

impl Default for Finder {
    fn default() -> Self {
        let web = reqwest::Client::builder()
            .user_agent(BROWSER)
            .connect_timeout(Duration::from_secs(8))
            .timeout(Duration::from_secs(20))
            .build()
            .unwrap_or_default();
        Self { web, key: Arc::default(), gate: Arc::new(Semaphore::new(4)) }
    }
}

impl Finder {
    pub(crate) async fn send(&self, ask: reqwest::RequestBuilder) -> Answer<reqwest::Response> {
        let _turn = self.gate.acquire().await.map_err(|_| Trouble::Offline)?;
        Ok(ask.header("Accept-Language", "en").send().await?.error_for_status()?)
    }
    pub(crate) async fn text(&self, address: &str) -> Answer<String> {
        Ok(self.send(self.web.get(address)).await?.text().await?)
    }
    pub(crate) async fn json(&self, ask: reqwest::RequestBuilder) -> Answer<Value> {
        Ok(self.send(ask).await?.json().await?)
    }
}

pub(crate) fn all<'a>(value: &'a Value, name: &str, found: &mut Vec<&'a Value>) {
    match value {
        Value::Object(map) => {
            for (key, inside) in map {
                if key == name {
                    found.push(inside);
                } else {
                    all(inside, name, found);
                }
            }
        }
        Value::Array(list) => list.iter().for_each(|v| all(v, name, found)),
        _ => {}
    }
}
pub(crate) fn first<'a>(value: &'a Value, name: &str) -> Option<&'a Value> {
    let mut found = Vec::new();
    all(value, name, &mut found);
    found.into_iter().next()
}

pub(crate) fn between<'a>(text: &'a str, from: &str, to: &str) -> Option<&'a str> {
    let start = text.find(from)? + from.len();
    let end = text[start..].find(to)? + start;
    Some(&text[start..end])
}

pub(crate) fn clock(text: &str) -> Option<f64> {
    let parts: Vec<_> = text.trim().split(':').collect();
    if !(2..=3).contains(&parts.len()) || parts.iter().any(|p| p.is_empty() || p.len() > 2) {
        return None;
    }
    parts.iter().try_fold(0.0, |all, p| Some(all * 60.0 + f64::from(p.parse::<u32>().ok()?)))
}

pub(crate) fn unescape(text: &str) -> String {
    text.replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}
