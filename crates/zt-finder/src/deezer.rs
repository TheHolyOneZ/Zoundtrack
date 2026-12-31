use serde_json::Value;

use crate::{Answer, Finder, Opened, Song, Trouble, matcher};

const HOME: &str = "https://api.deezer.com";

fn song(track: &Value) -> Option<Song> {
    let album = &track["album"];
    let cover = ["cover_xl", "cover_big"].iter().find_map(|c| album[*c].as_str());
    Some(Song {
        id: format!("idea:dz:{}", track["id"].as_u64()?),
        title: track["title"].as_str()?.to_owned(),
        artists: vec![track["artist"]["name"].as_str()?.to_owned()],
        album: album["title"].as_str().unwrap_or_default().to_owned(),
        seconds: track["duration"].as_f64()?,
        cover: cover.map(str::to_owned),
        isrc: track["isrc"].as_str().map(str::to_owned),
        explicit: track["explicit_lyrics"].as_bool().unwrap_or(false),
        ..Song::default()
    })
}

impl Finder {
    async fn deezer(&self, what: &str, more: &[(&str, &str)]) -> Answer<Value> {
        let page = self.json(self.web.get(format!("{HOME}/{what}")).query(more)).await?;
        match page["error"]["code"].as_u64() {
            None => Ok(page),
            Some(4) => Err(Trouble::Offline),
            Some(_) => Err(Trouble::Missing),
        }
    }

    pub async fn dress(&self, wanted: &Song) -> Answer<Option<Song>> {
        let artist = wanted.artists.first().map_or("", String::as_str);
        let text = format!("{artist} {}", matcher::short(&wanted.title));
        let page = self.deezer("search", &[("q", &text), ("limit", "15")]).await?;
        let found = page["data"].as_array().into_iter().flatten().filter_map(song).collect();
        Ok(matcher::best(wanted, found).into_iter().next().map(|(_, s)| s))
    }

    pub async fn deezer_link(&self, kind: &str, id: &str) -> Answer<Opened> {
        let head = self.deezer(&format!("{kind}/{id}"), &[]).await?;
        let title = head["title"].as_str().ok_or(Trouble::Changed)?.to_owned();
        if kind == "track" {
            let song = song(&head).ok_or(Trouble::Changed)?;
            let cover = song.cover.clone();
            return Ok(Opened {
                kind: "song",
                from: "Deezer",
                title,
                cover,
                songs: vec![song],
                ..Opened::default()
            });
        }
        let picture = ["picture_xl", "cover_xl"].iter().find_map(|c| head[*c].as_str());
        let mut songs: Vec<Song> = Vec::new();
        loop {
            let from = songs.len().to_string();
            let ask = [("limit", "500"), ("index", from.as_str())];
            let page = self.deezer(&format!("{kind}/{id}/tracks"), &ask).await?;
            let more = page["data"].as_array().into_iter().flatten().filter_map(song);
            let before = songs.len();
            songs.extend(more);
            if page["next"].is_null() || songs.len() == before || songs.len() > 9000 {
                break;
            }
        }
        for song in songs.iter_mut().filter(|s| s.album.is_empty() && kind == "album") {
            song.album.clone_from(&title);
            song.cover = picture.map(str::to_owned);
        }
        Ok(Opened {
            kind: "list",
            from: "Deezer",
            title,
            about: head["description"].as_str().unwrap_or_default().to_owned(),
            cover: picture.map(str::to_owned),
            songs,
            cut: false,
        })
    }
}
