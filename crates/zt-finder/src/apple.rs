use serde_json::Value;

use crate::{Answer, Finder, Opened, Song, Trouble, between, first, unescape};

fn artwork(item: &Value) -> Option<String> {
    let art = first(item, "artwork")?;
    let address = first(art, "url")?.as_str()?;
    Some(address.replace("{w}", "600").replace("{h}", "600").replace("{f}", "jpg").replace("{c}", "bb"))
}

fn songs<'a>(value: &'a Value, found: &mut Vec<&'a Value>) {
    match value {
        Value::Object(map) => {
            if map.contains_key("duration") && map.contains_key("title") && map.contains_key("artistName") {
                found.push(value);
            }
            map.values().for_each(|v| songs(v, found));
        }
        Value::Array(list) => list.iter().for_each(|v| songs(v, found)),
        _ => {}
    }
}

fn song(item: &Value, album: &str, cover: Option<&String>) -> Option<Song> {
    let title = item["title"].as_str()?.to_owned();
    let id = first(item, "storeAdamID").or_else(|| item.get("id"));
    let id = id.map(|i| i.as_str().map_or_else(|| i.to_string(), str::to_owned))?;
    let links = item["tertiaryLinks"].as_array();
    let from = links.and_then(|l| l.first()?["title"].as_str()).unwrap_or(album);
    Some(Song {
        id: format!("idea:am:{id}"),
        title,
        artists: item["artistName"].as_str()?.split([',', '&']).map(|a| a.trim().to_owned()).collect(),
        album: from.to_owned(),
        seconds: item["duration"].as_f64()? / 1000.0,
        cover: artwork(item).or_else(|| cover.cloned()),
        explicit: item["showExplicitBadge"].as_bool().unwrap_or(false),
        ..Song::default()
    })
}

pub(crate) fn read(page: &str, kind: &str) -> Answer<Opened> {
    let raw = between(page, "id=\"serialized-server-data\">", "</script>").ok_or(Trouble::Changed)?;
    let data: Value = serde_json::from_str(raw).map_err(|_| Trouble::Changed)?;
    let meta = |name: &str| {
        let text = between(page, &format!("<meta property=\"og:{name}\" content=\""), "\"")?;
        Some(unescape(text))
    };
    let title = meta("title").unwrap_or_default();
    let title = title.trim_end_matches(" on Apple Music");
    let title = title.rsplit_once(" by ").map_or(title, |(name, _)| name).trim().to_owned();
    let title = title.trim_matches(['\u{200e}', '“', '”']).to_owned();
    let cover = meta("image");
    let album = if kind == "album" { title.as_str() } else { "" };
    let mut items = Vec::new();
    songs(&data, &mut items);
    let mut found: Vec<Song> = Vec::new();
    for song in items.into_iter().filter_map(|i| song(i, album, cover.as_ref())) {
        if !found.iter().any(|s| s.id == song.id) {
            found.push(song);
        }
    }
    if found.is_empty() {
        return Err(Trouble::Missing);
    }
    Ok(Opened { kind: "list", from: "Apple Music", title, about: String::new(), cover, songs: found, cut: false })
}

impl Finder {
    pub async fn apple_link(&self, link: &str, kind: &str, song: Option<&str>) -> Answer<Opened> {
        let mut all = read(&self.text(link).await?, kind)?;
        let Some(id) = song.map(|s| format!("idea:am:{s}")) else { return Ok(all) };
        all.songs.retain(|s| s.id == id);
        let only = all.songs.first().ok_or(Trouble::Missing)?;
        (all.kind, all.title) = ("song", only.title.clone());
        Ok(all)
    }
}
