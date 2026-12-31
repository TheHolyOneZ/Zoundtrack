use serde_json::Value;

use crate::{Answer, Finder, Opened, Song, Trouble, between};

const MOST: usize = 100;

pub(crate) fn read(page: &str, kind: &str) -> Answer<Opened> {
    let raw = between(page, "id=\"__NEXT_DATA__\" type=\"application/json\">", "</script>");
    let page: Value =
        serde_json::from_str(raw.ok_or(Trouble::Changed)?).map_err(|_| Trouble::Changed)?;
    let props = &page["props"]["pageProps"];
    if props["status"].as_u64().is_some_and(|s| s >= 400) {
        return Err(Trouble::Missing);
    }
    let entity = &props["state"]["data"]["entity"];
    let title = entity["title"].as_str().or_else(|| entity["name"].as_str());
    let title = title.ok_or(Trouble::Missing)?.to_owned();
    let pictures = entity["coverArt"]["sources"]
        .as_array()
        .or_else(|| entity["visualIdentity"]["image"].as_array());
    let cover = pictures
        .and_then(|all| all.iter().max_by_key(|p| p["maxHeight"].as_u64().or(p["height"].as_u64())))
        .and_then(|p| p["url"].as_str())
        .map(str::to_owned);
    let names = |text: &str| text.split(",\u{a0}").flat_map(|t| t.split(", ")).map(str::to_owned).collect();
    let album = if kind == "album" { title.clone() } else { String::new() };
    if kind == "track" {
        let artists = entity["artists"].as_array().into_iter().flatten();
        let song = Song {
            id: entity["uri"].as_str().ok_or(Trouble::Changed)?.to_owned(),
            title: title.clone(),
            artists: artists.filter_map(|a| Some(a["name"].as_str()?.to_owned())).collect(),
            seconds: entity["duration"].as_f64().unwrap_or(0.0) / 1000.0,
            cover: cover.clone(),
            explicit: entity["isExplicit"].as_bool().unwrap_or(false),
            ..Song::default()
        };
        let songs = vec![song];
        return Ok(Opened { kind: "song", from: "Spotify", title, cover, songs, ..Opened::default() });
    }
    let list = entity["trackList"].as_array().ok_or(Trouble::Changed)?;
    let songs: Vec<Song> = list
        .iter()
        .filter_map(|t| {
            Some(Song {
                id: t["uri"].as_str().filter(|u| u.starts_with("spotify:track:"))?.to_owned(),
                title: t["title"].as_str()?.to_owned(),
                artists: names(t["subtitle"].as_str()?),
                album: album.clone(),
                seconds: t["duration"].as_f64()? / 1000.0,
                cover: cover.clone().filter(|_| kind == "album"),
                explicit: t["isExplicit"].as_bool().unwrap_or(false),
                ..Song::default()
            })
        })
        .collect();
    Ok(Opened {
        kind: "list",
        from: "Spotify",
        title,
        about: String::new(),
        cover,
        cut: kind == "playlist" && songs.len() >= MOST,
        songs,
    })
}

impl Finder {
    pub async fn spotify_link(&self, kind: &str, id: &str) -> Answer<Opened> {
        read(&self.text(&format!("https://open.spotify.com/embed/{kind}/{id}")).await?, kind)
    }
}
