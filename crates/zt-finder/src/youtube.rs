use serde_json::{Value, json};

use crate::{Answer, Finder, Opened, Song, Trouble, all, clock, first};

const HOME: &str = "https://music.youtube.com/youtubei/v1";
const SONGS: &str = "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D";
const VIDEOS: &str = "EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D";

fn context() -> Value {
    json!({"client": {"clientName": "WEB_REMIX", "clientVersion": "1.20260101.01.00", "hl": "en"}})
}

fn runs(column: &Value) -> impl Iterator<Item = &Value> {
    let text = first(column, "text").or_else(|| first(column, "title"));
    text.and_then(|t| t["runs"].as_array()).into_iter().flatten()
}

fn large(address: &str) -> String {
    match address.rsplit_once("=w") {
        Some((start, _)) if address.contains("googleusercontent.com") => {
            format!("{start}=w544-h544-l90-rj")
        }
        _ => address.split('?').next().unwrap_or(address).to_owned(),
    }
}

fn song(row: &Value) -> Option<Song> {
    let columns: Vec<&Value> = row["flexColumns"].as_array()?.iter().collect();
    let title = runs(columns.first()?).next()?["text"].as_str()?.to_owned();
    let id = row["playlistItemData"]["videoId"]
        .as_str()
        .or_else(|| first(row, "watchEndpoint")?["videoId"].as_str())?;
    let (mut artists, mut album, mut seconds) = (Vec::new(), String::new(), 0.0);
    let mut plain = Vec::new();
    let fixed = row["fixedColumns"].as_array().into_iter().flatten();
    for run in columns.iter().skip(1).copied().chain(fixed).flat_map(runs) {
        let text = run["text"].as_str().unwrap_or_default();
        let page = first(run, "pageType").and_then(Value::as_str).unwrap_or_default();
        if page.ends_with("ARTIST") || page.ends_with("USER_CHANNEL") {
            artists.push(text.to_owned());
        } else if page.ends_with("ALBUM") {
            text.clone_into(&mut album);
        } else if let Some(length) = clock(text) {
            seconds = length;
        } else {
            plain.push(text);
        }
    }
    if artists.is_empty() {
        let name = plain.iter().find(|t| t.chars().any(char::is_alphanumeric))?;
        artists.push((*name).to_owned());
    }
    let mut pictures = Vec::new();
    all(row, "thumbnails", &mut pictures);
    let cover = pictures
        .first()
        .and_then(|p| p.as_array()?.last()?["url"].as_str())
        .map(large);
    let mut icons = Vec::new();
    all(&row["badges"], "iconType", &mut icons);
    Some(Song {
        id: format!("yt:{id}"),
        title,
        artists,
        album,
        seconds,
        cover,
        explicit: icons.iter().any(|i| i.as_str() == Some("MUSIC_EXPLICIT_BADGE")),
        ..Song::default()
    })
}

pub(crate) fn songs(page: &Value) -> Vec<Song> {
    let mut rows = Vec::new();
    all(page, "musicResponsiveListItemRenderer", &mut rows);
    rows.into_iter().filter_map(song).filter(|s| s.seconds > 0.0).collect()
}

impl Finder {
    async fn youtube(&self, what: &str, mut more: Value) -> Answer<Value> {
        more["context"] = context();
        let ask = self.web.post(format!("{HOME}/{what}?prettyPrint=false"));
        self.json(ask.header("Origin", "https://music.youtube.com").json(&more)).await
    }

    pub async fn youtube_songs(&self, text: &str) -> Answer<Vec<Song>> {
        Ok(songs(&self.youtube("search", json!({"query": text, "params": SONGS})).await?))
    }
    pub async fn youtube_videos(&self, text: &str) -> Answer<Vec<Song>> {
        Ok(songs(&self.youtube("search", json!({"query": text, "params": VIDEOS})).await?))
    }

    pub async fn youtube_video(&self, id: &str) -> Answer<Opened> {
        let page = self
            .youtube("next", json!({"videoId": id, "isAudioOnly": true}))
            .await?;
        let row = first(&page, "playlistPanelVideoRenderer").ok_or(Trouble::Missing)?;
        let song = coming(row).ok_or(Trouble::Missing)?;
        Ok(Opened {
            kind: "song",
            from: "YouTube",
            title: song.title.clone(),
            cover: song.cover.clone(),
            songs: vec![song],
            ..Opened::default()
        })
    }

    pub(crate) async fn queue_of(&self, ids: &[String]) -> Answer<Vec<Song>> {
        let page = self.youtube("music/get_queue", json!({"videoIds": ids})).await?;
        let mut rows = Vec::new();
        all(&page, "playlistPanelVideoRenderer", &mut rows);
        Ok(rows.into_iter().filter_map(coming).collect())
    }

    async fn youtube_radio(&self, id: &str) -> Answer<Vec<Song>> {
        let ask = json!({"videoId": id, "playlistId": format!("RDAMVM{id}"), "isAudioOnly": true});
        let page = self.youtube("next", ask).await?;
        let mut rows = Vec::new();
        all(&page, "playlistPanelVideoRenderer", &mut rows);
        Ok(rows.into_iter().filter_map(coming).filter(|s| s.id != format!("yt:{id}")).collect())
    }

    pub async fn radio(&self, id: &str) -> Answer<Vec<Song>> {
        match id.split_once(':') {
            Some(("yt", id)) => self.youtube_radio(id).await,
            Some(("sc", id)) => self.soundcloud_related(id).await,
            _ => Err(Trouble::Unknown),
        }
    }

    pub async fn youtube_list(&self, id: &str) -> Answer<Opened> {
        let mut page = self.youtube("browse", json!({"browseId": format!("VL{id}")})).await?;
        let head = first(&page, "musicResponsiveHeaderRenderer").cloned();
        let head = head.as_ref();
        let title = head.map(|h| runs_of(&h["title"])).unwrap_or_default();
        let cover = head
            .and_then(|h| first(h, "thumbnails")?.as_array()?.last()?["url"].as_str())
            .map(large);
        let mut found = songs(&page);
        for _ in 0..60 {
            let Some(ticket) = ticket(&page) else { break };
            page = self.youtube("browse", json!({"continuation": ticket})).await?;
            let more = songs(&page);
            if more.is_empty() {
                break;
            }
            found.extend(more);
        }
        if found.is_empty() {
            return Err(Trouble::Missing);
        }
        let by = head.map(|h| runs_of(&h["straplineTextOne"])).unwrap_or_default();
        for song in &mut found {
            song.cover = song.cover.take().or_else(|| cover.clone());
        }
        Ok(Opened {
            kind: "list",
            from: "YouTube",
            title: if title.is_empty() { "Playlist".into() } else { title },
            about: by,
            cover,
            songs: found,
            ..Opened::default()
        })
    }
}

fn coming(row: &Value) -> Option<Song> {
    let by = runs_of(&row["longBylineText"]);
    let mut parts = by.split(" • ");
    let artists = parts.next()?.split([',', '&']).map(|a| a.trim().to_owned());
    let cover = row["thumbnail"]["thumbnails"].as_array().and_then(|t| t.last()?["url"].as_str());
    Some(Song {
        id: format!("yt:{}", row["videoId"].as_str()?),
        title: runs_of(&row["title"]),
        artists: artists.filter(|a| !a.is_empty()).collect(),
        album: parts.next().filter(|p| !p.contains(" views")).unwrap_or_default().to_owned(),
        seconds: clock(&runs_of(&row["lengthText"]))?,
        cover: cover.map(large),
        ..Song::default()
    })
}

fn runs_of(text: &Value) -> String {
    let parts = text["runs"].as_array().into_iter().flatten();
    parts.filter_map(|r| r["text"].as_str()).collect()
}

fn ticket(page: &Value) -> Option<String> {
    let mut rows = Vec::new();
    all(page, "continuationItemRenderer", &mut rows);
    let new = rows.first().and_then(|r| first(r, "token"));
    let old = || first(page, "nextContinuationData").and_then(|n| n.get("continuation"));
    new.or_else(old)?.as_str().map(str::to_owned)
}
