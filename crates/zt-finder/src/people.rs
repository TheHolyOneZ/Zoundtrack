use serde::Serialize;
use serde_json::{Value, json};

use crate::{Answer, Finder, Song, Trouble, all, first, matcher::Place, soundcloud::song_or_idea};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Person {
    pub place: Place,
    pub id: String,
    pub name: String,
    pub handle: String,
    pub cover: Option<String>,
    pub likes: Option<u64>,
    pub lists: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Theirs {
    pub link: String,
    pub title: String,
    pub cover: Option<String>,
    pub count: u64,
    pub mark: String,
    pub saved: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Loved {
    pub at: String,
    pub song: Song,
}

const TUBE: &str = "https://www.youtube.com/youtubei/v1";
const LISTS: &str = "EglwbGF5bGlzdHPyBgQKAkIA";
const CHANNELS: &str = "EgIQAg==";
const MOST_LOVED: usize = 5000;
const MOST_LISTS: usize = 300;

fn picture(address: &str) -> String {
    if address.starts_with("//") { format!("https:{address}") } else { address.to_owned() }
}
fn large(cover: &Value) -> Option<String> {
    Some(cover.as_str()?.replace("-large.", "-t500x500."))
}

fn handle(text: &str, hosts: &[&str]) -> Option<String> {
    let text = text.trim();
    let bare = text.trim_start_matches("https://").trim_start_matches("http://");
    let bare = bare.trim_start_matches("www.").trim_start_matches("m.");
    let name = match hosts.iter().find_map(|h| bare.strip_prefix(h)) {
        Some(path) => path.trim_start_matches('/').split(['/', '?', '#']).next()?,
        None => text.trim_start_matches('@'),
    };
    let fits = |c: char| c.is_alphanumeric() || "-_.".contains(c);
    (!name.is_empty() && name.chars().all(fits)).then(|| name.to_owned())
}

fn cloud_person(user: &Value) -> Option<Person> {
    Some(Person {
        place: Place::Soundcloud,
        id: user["id"].as_u64()?.to_string(),
        name: user["username"].as_str()?.trim().to_owned(),
        handle: user["permalink"].as_str()?.to_owned(),
        cover: large(&user["avatar_url"]).filter(|c| !c.contains("default_avatar")),
        likes: user["likes_count"].as_u64(),
        lists: user["playlist_count"].as_u64(),
    })
}

fn cloud_list(list: &Value, saved: bool) -> Option<Theirs> {
    if list["public"].as_bool() == Some(false) {
        return None;
    }
    Some(Theirs {
        link: list["permalink_url"].as_str()?.to_owned(),
        title: list["title"].as_str()?.trim().to_owned(),
        cover: large(&list["artwork_url"]),
        count: list["track_count"].as_u64().unwrap_or(0),
        mark: format!("{} {}", list["last_modified"].as_str().unwrap_or_default(), list["track_count"]),
        saved,
    })
}

fn channel(row: &Value) -> Option<Person> {
    let id = row["channelId"].as_str()?;
    let name = row["title"]["simpleText"].as_str()?;
    if name.ends_with(" - Topic") {
        return None;
    }
    let handle = first(row, "canonicalBaseUrl").and_then(Value::as_str).unwrap_or_default();
    Some(Person {
        place: Place::Youtube,
        id: id.to_owned(),
        name: name.to_owned(),
        handle: handle.trim_start_matches('/').to_owned(),
        cover: row["thumbnail"]["thumbnails"].as_array()?.last()?["url"].as_str().map(picture),
        likes: None,
        lists: None,
    })
}

fn tube_list(row: &Value) -> Option<Theirs> {
    if row["contentType"].as_str()? != "LOCKUP_CONTENT_TYPE_PLAYLIST" {
        return None;
    }
    let id = row["contentId"].as_str()?;
    let mut words = Vec::new();
    all(&row["contentImage"], "text", &mut words);
    let count = words.iter().find_map(|w| {
        let digits: String = w.as_str()?.chars().filter(char::is_ascii_digit).collect();
        digits.parse().ok()
    });
    let sources = first(&row["contentImage"], "sources").and_then(Value::as_array);
    Some(Theirs {
        link: format!("https://www.youtube.com/playlist?list={id}"),
        title: row["metadata"]["lockupMetadataViewModel"]["title"]["content"].as_str()?.to_owned(),
        cover: sources.and_then(|s| s.last()?["url"].as_str()).map(picture),
        count: count.unwrap_or(0),
        mark: String::new(),
        saved: false,
    })
}

impl Finder {
    async fn tube(&self, what: &str, mut more: Value) -> Answer<Value> {
        more["context"] = json!({"client": {"clientName": "WEB", "clientVersion": "2.20260101.00.00", "hl": "en"}});
        self.json(self.web.post(format!("{TUBE}/{what}?prettyPrint=false")).json(&more)).await
    }

    async fn cloud_pages(&self, what: String, most: usize) -> Answer<Vec<Value>> {
        let mut found: Vec<Value> = Vec::new();
        let mut offset = String::new();
        loop {
            let mut ask = vec![("limit", "200")];
            if !offset.is_empty() {
                ask.push(("offset", &offset));
            }
            let mut page = self.soundcloud(&what, &ask).await?;
            let Value::Array(more) = page["collection"].take() else { return Err(Trouble::Changed) };
            let empty = more.is_empty();
            found.extend(more);
            let next = page["next_href"].as_str().and_then(|n| url::Url::parse(n).ok()).and_then(|n| {
                n.query_pairs().find(|(k, _)| k == "offset").map(|(_, v)| v.into_owned())
            });
            match next {
                Some(next) if !empty && next != offset && found.len() < most => offset = next,
                _ => return Ok(found),
            }
        }
    }

    pub async fn people(&self, place: Place, text: &str) -> Answer<Vec<Person>> {
        let mut found: Vec<Person> = Vec::new();
        match place {
            Place::Soundcloud => {
                if let Some(name) = handle(text, &["soundcloud.com"]) {
                    let link = format!("https://soundcloud.com/{name}");
                    match self.soundcloud("resolve", &[("url", &link)]).await {
                        Ok(user) if user["kind"] == "user" => found.extend(cloud_person(&user)),
                        Err(Trouble::Offline) => return Err(Trouble::Offline),
                        _ => {}
                    }
                }
                if !text.contains('/') {
                    let page = self.soundcloud("search/users", &[("q", text), ("limit", "8")]).await?;
                    found.extend(page["collection"].as_array().into_iter().flatten().filter_map(cloud_person));
                }
            }
            Place::Youtube => {
                let exact = text.contains('/') || text.trim_start().starts_with('@');
                let hosts = ["youtube.com", "music.youtube.com"];
                let link = match handle(text, &hosts) {
                    Some(kind) if kind == "channel" || kind == "c" || kind == "user" => {
                        let rest = text.trim().rsplit(['/']).next().unwrap_or_default();
                        Some(format!("https://www.youtube.com/{kind}/{rest}"))
                    }
                    Some(name) => Some(format!("https://www.youtube.com/@{}", name.trim_start_matches('@'))),
                    None => text.contains("youtube.com/@").then(|| text.trim().to_owned()),
                };
                if let Some(link) = link {
                    match self.tube("navigation/resolve_url", json!({"url": link})).await {
                        Ok(page) => {
                            if let Some(id) = first(&page, "browseId").and_then(Value::as_str) {
                                found.extend(self.channel_of(id).await);
                            }
                        }
                        Err(Trouble::Offline) => return Err(Trouble::Offline),
                        Err(_) => {}
                    }
                }
                if !exact {
                    let page = self.tube("search", json!({"query": text, "params": CHANNELS})).await?;
                    let mut rows = Vec::new();
                    all(&page, "channelRenderer", &mut rows);
                    found.extend(rows.into_iter().filter_map(channel));
                }
            }
        }
        let mut seen = std::collections::HashSet::new();
        found.retain(|p| seen.insert(p.id.clone()));
        found.truncate(8);
        Ok(found)
    }

    async fn channel_of(&self, id: &str) -> Option<Person> {
        let page = self.tube("browse", json!({"browseId": id, "params": LISTS})).await.ok()?;
        let about = first(&page, "channelMetadataRenderer")?;
        let mut rows = Vec::new();
        all(&page, "lockupViewModel", &mut rows);
        let vanity = about["vanityChannelUrl"].as_str().unwrap_or_default();
        Some(Person {
            place: Place::Youtube,
            id: about["externalId"].as_str()?.to_owned(),
            name: about["title"].as_str()?.to_owned(),
            handle: vanity.rsplit('/').next().unwrap_or_default().to_owned(),
            cover: about["avatar"]["thumbnails"].as_array()?.last()?["url"].as_str().map(picture),
            likes: None,
            lists: Some(rows.into_iter().filter_map(tube_list).count() as u64),
        })
    }

    pub async fn lists_of(&self, place: Place, id: &str) -> Answer<Vec<Theirs>> {
        match place {
            Place::Soundcloud => {
                let id: u64 = id.parse().map_err(|_| Trouble::Unknown)?;
                let own = self.cloud_pages(format!("users/{id}/playlists_without_albums"), MOST_LISTS);
                let albums = self.cloud_pages(format!("users/{id}/albums"), MOST_LISTS);
                let liked = self.cloud_pages(format!("users/{id}/playlist_likes"), MOST_LISTS);
                let (own, albums, liked) = tokio::try_join!(own, albums, liked)?;
                let mine = own.iter().chain(&albums).filter_map(|l| cloud_list(l, false));
                let theirs = liked.iter().filter_map(|l| cloud_list(&l["playlist"], true));
                Ok(mine.chain(theirs).collect())
            }
            Place::Youtube => {
                let mut page = self.tube("browse", json!({"browseId": id, "params": LISTS})).await?;
                let mut found: Vec<Theirs> = Vec::new();
                for _ in 0..12 {
                    let mut rows = Vec::new();
                    all(&page, "lockupViewModel", &mut rows);
                    for list in rows.into_iter().filter_map(tube_list) {
                        if !found.iter().any(|f| f.link == list.link) {
                            found.push(list);
                        }
                    }
                    let next = first(&page, "continuationItemRenderer").and_then(|c| first(c, "token"));
                    let Some(next) = next.and_then(Value::as_str) else { break };
                    page = self.tube("browse", json!({"continuation": next})).await?;
                }
                Ok(found)
            }
        }
    }

    pub async fn loved_by(&self, place: Place, id: &str) -> Answer<Vec<Loved>> {
        if place != Place::Soundcloud {
            return Ok(Vec::new());
        }
        let id: u64 = id.parse().map_err(|_| Trouble::Unknown)?;
        let rows = self.cloud_pages(format!("users/{id}/track_likes"), MOST_LOVED).await?;
        let loved = rows.iter().filter_map(|row| {
            let at = row["created_at"].as_str().unwrap_or_default().to_owned();
            Some(Loved { at, song: song_or_idea(&row["track"])? })
        });
        Ok(loved.collect())
    }

    pub async fn videos(&self, ids: &[String]) -> Answer<Vec<Song>> {
        let mut found = Vec::new();
        let mut waiting: Vec<&[String]> = ids.chunks(100).rev().collect();
        while let Some(part) = waiting.pop() {
            match self.queue_of(part).await {
                Ok(songs) => found.extend(songs),
                Err(Trouble::Offline) if part.len() == ids.len() => return Err(Trouble::Offline),
                Err(_) if part.len() > 1 => {
                    let (left, right) = part.split_at(part.len() / 2);
                    waiting.extend([right, left]);
                }
                Err(_) => {}
            }
        }
        Ok(found)
    }
}
