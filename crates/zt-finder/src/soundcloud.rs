use serde_json::Value;

use crate::{Answer, Finder, Opened, Song, Trouble};

const HOME: &str = "https://api-v2.soundcloud.com";

fn plays(track: &Value) -> bool {
    let policy = track["policy"].as_str().unwrap_or("ALLOW");
    let from = track["embeddable_by"].as_str().unwrap_or("all");
    !matches!(policy, "SNIP" | "BLOCK") && from == "all"
}
fn song(track: &Value) -> Option<Song> {
    plays(track).then(|| read(track))?
}

pub(crate) fn song_or_idea(track: &Value) -> Option<Song> {
    let mut song = read(track)?;
    if plays(track) {
        return Some(song);
    }
    song.id = format!("idea:{}", song.id);
    let named = track["publisher_metadata"]["artist"].as_str().is_some_and(|a| !a.trim().is_empty());
    let parts = song.title.split_once(" - ").map(|(a, t)| (a.trim().to_owned(), t.trim().to_owned()));
    if let Some((artist, title)) = parts.filter(|(a, t)| !named && !a.is_empty() && !t.is_empty()) {
        song.artists = vec![artist];
        song.title = title;
    }
    Some(song)
}

fn read(track: &Value) -> Option<Song> {
    let label = &track["publisher_metadata"];
    let artist = label["artist"]
        .as_str()
        .filter(|a| !a.trim().is_empty())
        .or_else(|| track["user"]["username"].as_str())?;
    let cover = track["artwork_url"].as_str().or_else(|| track["user"]["avatar_url"].as_str());
    let made = track["release_date"].as_str().or_else(|| track["created_at"].as_str());
    Some(Song {
        id: format!("sc:{}", track["id"].as_u64()?),
        title: track["title"].as_str()?.trim().to_owned(),
        artists: vec![artist.trim().to_owned()],
        album: label["album_title"].as_str().unwrap_or_default().to_owned(),
        seconds: track["full_duration"].as_f64().or_else(|| track["duration"].as_f64())? / 1000.0,
        cover: cover.map(|c| c.replace("-large.", "-t500x500.")),
        year: made.and_then(|d| d.get(..4)?.parse().ok()).unwrap_or(0),
        isrc: label["isrc"].as_str().filter(|i| !i.is_empty()).map(str::to_owned),
        explicit: label["explicit"].as_bool().unwrap_or(false),
    })
}

fn key_in(script: &str) -> Option<String> {
    script.match_indices("client_id").find_map(|(at, name)| {
        let rest = script[at + name.len()..].trim_start_matches([':', '=', '"', ' ']);
        let key: String = rest.chars().take_while(char::is_ascii_alphanumeric).collect();
        (key.len() == 32).then_some(key)
    })
}

impl Finder {
    async fn soundcloud_key(&self, fresh: bool) -> Answer<String> {
        let mut kept = self.key.lock().await;
        if let Some(key) = kept.as_ref().filter(|_| !fresh) {
            return Ok(key.clone());
        }
        let page = self.text("https://soundcloud.com/discover").await?;
        let scripts: Vec<&str> = page
            .split("src=\"")
            .filter_map(|p| p.split('"').next())
            .filter(|s| s.starts_with("https://a-v2.sndcdn.com/assets/"))
            .collect();
        for script in scripts.into_iter().rev() {
            if let Some(key) = key_in(&self.text(script).await?) {
                *kept = Some(key.clone());
                return Ok(key);
            }
        }
        Err(Trouble::Changed)
    }

    pub(crate) async fn soundcloud(&self, what: &str, more: &[(&str, &str)]) -> Answer<Value> {
        for fresh in [false, true] {
            let key = self.soundcloud_key(fresh).await?;
            let ask = self.web.get(format!("{HOME}/{what}")).query(more).query(&[("client_id", key)]);
            let _turn = self.gate.acquire().await.map_err(|_| Trouble::Offline)?;
            let answer = ask.send().await?;
            if !fresh && matches!(answer.status().as_u16(), 401 | 403) {
                continue;
            }
            return Ok(answer.error_for_status()?.json().await?);
        }
        Err(Trouble::Changed)
    }

    pub async fn soundcloud_songs(&self, text: &str) -> Answer<Vec<Song>> {
        let page = self.soundcloud("search/tracks", &[("q", text), ("limit", "20")]).await?;
        Ok(page["collection"].as_array().into_iter().flatten().filter_map(song).collect())
    }

    pub(crate) async fn soundcloud_related(&self, id: &str) -> Answer<Vec<Song>> {
        if !id.bytes().all(|b| b.is_ascii_digit()) {
            return Err(Trouble::Unknown);
        }
        let page = self.soundcloud(&format!("tracks/{id}/related"), &[("limit", "40")]).await?;
        Ok(page["collection"].as_array().into_iter().flatten().filter_map(song).collect())
    }

    pub async fn soundcloud_link(&self, link: &str) -> Answer<Opened> {
        let found = self.soundcloud("resolve", &[("url", link)]).await?;
        let title = found["title"].as_str().or_else(|| found["username"].as_str());
        let title = title.unwrap_or("SoundCloud").to_owned();
        let art = |v: &Value| Some(v["artwork_url"].as_str()?.replace("-large.", "-t500x500."));
        let made = |kind, songs: Vec<Song>| {
            let cover = art(&found).or_else(|| songs.first()?.cover.clone());
            let about = found["description"].as_str().unwrap_or_default().trim().to_owned();
            let about = if kind == "list" { about } else { String::new() };
            Ok(Opened { kind, from: "SoundCloud", title, about, cover, songs, cut: false })
        };
        match found["kind"].as_str() {
            Some("track") => made("song", vec![song_or_idea(&found).ok_or(Trouble::Missing)?]),
            Some("playlist" | "system-playlist") => {
                let tracks = found["tracks"].as_array().ok_or(Trouble::Changed)?;
                let ids: Vec<String> =
                    tracks.iter().filter_map(|t| Some(t["id"].as_u64()?.to_string())).collect();
                let mut songs = Vec::new();
                for part in ids.chunks(50) {
                    let page = self.soundcloud("tracks", &[("ids", &part.join(","))]).await?;
                    let all = page.as_array().ok_or(Trouble::Changed)?;
                    let find = |id: &String| {
                        let id: u64 = id.parse().ok()?;
                        all.iter().find(|t| t["id"].as_u64() == Some(id))
                    };
                    songs.extend(part.iter().filter_map(find).filter_map(song_or_idea));
                }
                made("list", songs)
            }
            Some("user") => {
                let id = found["id"].as_u64().ok_or(Trouble::Changed)?;
                let what = format!("users/{id}/tracks");
                let page = self.soundcloud(&what, &[("limit", "200")]).await?;
                let all = page["collection"].as_array().into_iter().flatten();
                made("list", all.filter_map(song).collect())
            }
            _ => Err(Trouble::Unknown),
        }
    }
}
