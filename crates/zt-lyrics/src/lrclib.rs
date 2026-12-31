use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::{Lyrics, Timing, lrc};

const NAME: &str = concat!("Zoundtrack/", env!("CARGO_PKG_VERSION"), " (educational music player)");
const SERVER: &str = "https://lrclib.net/api";

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    #[serde(default)]
    id: u64,
    #[serde(default)]
    album_name: Option<String>,
    #[serde(default)]
    track_name: String,
    #[serde(default)]
    artist_name: String,
    #[serde(default)]
    duration: Option<f64>,
    #[serde(default)]
    instrumental: bool,
    plain_lyrics: Option<String>,
    synced_lyrics: Option<String>,
    lyricsfile: Option<String>,
}

impl Record {
    fn read(&self) -> Lyrics {
        let full = |s: &Option<String>| s.clone().filter(|t| !t.trim().is_empty());
        let words = self.lyricsfile.as_deref().map(lrc::words).unwrap_or_default();
        let (timing, lines) = if !words.is_empty() {
            (Timing::Words, words)
        } else if let Some(synced) = full(&self.synced_lyrics) {
            (Timing::Lines, lrc::lines(&synced))
        } else {
            (Timing::None, full(&self.plain_lyrics).map(|t| lrc::plain(&t)).unwrap_or_default())
        };
        Lyrics { source: "LRCLIB".into(), timing, instrumental: self.instrumental, lines }
    }
}

pub struct Wanted<'a> {
    pub title: &'a str,
    pub artist: &'a str,
    pub album: &'a str,
    pub seconds: f64,
}

pub fn simple(title: &str) -> String {
    const EXTRAS: [&str; 14] = [
        "remaster", "remastered", "feat", "ft.", "with ", "live", "version", "edit", "mix", "mono",
        "stereo", "deluxe", "bonus", "from ",
    ];
    let extra = |part: &str| {
        let part = part.to_lowercase();
        EXTRAS.iter().any(|e| part.contains(e))
    };
    let mut out = title.to_owned();
    for (open, close) in [('(', ')'), ('[', ']')] {
        while let Some(from) = out.find(open) {
            let Some(length) = out[from..].find(close) else { break };
            if !extra(&out[from..from + length]) {
                break;
            }
            out.replace_range(from..=from + length, "");
        }
    }
    if let Some((front, back)) = out.split_once(" - ")
        && extra(back)
    {
        out = front.to_owned();
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn letters(text: &str) -> String {
    text.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect()
}

fn fits(record: &Record, wanted: &Wanted) -> bool {
    let close = record.duration.is_some_and(|d| (d - wanted.seconds).abs() <= 3.0);
    let alike = |a: &str, b: &str| {
        let (a, b) = (letters(a), letters(b));
        !a.is_empty() && !b.is_empty() && (a.contains(&b) || b.contains(&a))
    };
    close
        && alike(&simple(&record.track_name), &simple(wanted.title))
        && alike(&record.artist_name, wanted.artist)
}

#[derive(Clone, Debug, Serialize)]
pub struct Other {
    pub id: u64,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub seconds: f64,
    pub timing: Timing,
}

fn client() -> Result<reqwest::Client, reqwest::Error> {
    reqwest::Client::builder()
        .user_agent(NAME)
        .https_only(true)
        .timeout(Duration::from_secs(12))
        .build()
}

fn sorted(records: Vec<Record>, seconds: f64) -> Vec<Other> {
    let mut all: Vec<Other> = records
        .into_iter()
        .filter(|r| !r.instrumental)
        .map(|r| {
            let timing = r.read().timing;
            Other {
                id: r.id,
                title: r.track_name,
                artist: r.artist_name,
                album: r.album_name.unwrap_or_default(),
                seconds: r.duration.unwrap_or(0.0),
                timing,
            }
        })
        .collect();
    let off = |o: &Other| (o.seconds - seconds).abs();
    all.sort_by(|a, b| b.timing.cmp(&a.timing).then(off(a).total_cmp(&off(b))));
    all.truncate(12);
    all
}

pub async fn others(text: &str, seconds: f64) -> Result<Vec<Other>, reqwest::Error> {
    let answer = client()?.get(format!("{SERVER}/search")).query(&[("q", text)]).send().await?;
    Ok(sorted(answer.error_for_status()?.json().await?, seconds))
}

pub async fn take(id: u64) -> Result<Lyrics, reqwest::Error> {
    let answer = client()?.get(format!("{SERVER}/get/{id}")).send().await?;
    Ok(answer.error_for_status()?.json::<Record>().await?.read())
}

pub async fn find(wanted: &Wanted<'_>) -> Result<Option<Lyrics>, reqwest::Error> {
    let client = client()?;
    let length = format!("{:.0}", wanted.seconds);
    let exact = client
        .get(format!("{SERVER}/get"))
        .query(&[
            ("track_name", wanted.title),
            ("artist_name", wanted.artist),
            ("album_name", wanted.album),
            ("duration", &length),
        ])
        .send()
        .await?;
    let exact = match exact.status().as_u16() {
        404 => None,
        _ => Some(exact.error_for_status()?.json::<Record>().await?.read()),
    };
    if exact.as_ref().is_some_and(|l| l.instrumental || l.timing == Timing::Words) {
        return Ok(exact);
    }
    let title = simple(wanted.title);
    let more = client
        .get(format!("{SERVER}/search"))
        .query(&[("track_name", title.as_str()), ("artist_name", wanted.artist)])
        .send()
        .await
        .and_then(|a| a.error_for_status());
    let more = match more {
        Ok(answer) => answer.json::<Vec<Record>>().await.unwrap_or_default(),
        Err(e) if exact.is_none() => return Err(e),
        Err(_) => vec![],
    };
    let best = more
        .iter()
        .filter(|r| fits(r, wanted))
        .map(Record::read)
        .filter(|l| !l.lines.is_empty())
        .max_by_key(|l| l.timing);
    Ok(crate::better(exact, best))
}
