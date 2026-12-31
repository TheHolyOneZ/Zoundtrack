use url::Url;

use crate::{Answer, Finder, Opened, Trouble};

#[derive(Debug, PartialEq, Clone)]
pub enum Place {
    Spotify { kind: String, id: String },
    YoutubeVideo(String),
    YoutubeList(String),
    Soundcloud(String),
    Apple { link: String, kind: String, song: Option<String> },
    Deezer { kind: String, id: String },
    Short(String),
}

const KINDS: [&str; 3] = ["track", "album", "playlist"];
fn good(id: &str) -> bool {
    !id.is_empty() && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

pub fn read(text: &str) -> Option<Place> {
    let text = text.trim();
    if let Some(rest) = text.strip_prefix("spotify:") {
        let (kind, id) = rest.split_once(':')?;
        let fits = KINDS.contains(&kind) && good(id);
        return fits.then(|| Place::Spotify { kind: kind.into(), id: id.into() });
    }
    let whole = if text.contains("://") { text.to_owned() } else { format!("https://{text}") };
    let address = Url::parse(&whole).ok().filter(|a| matches!(a.scheme(), "http" | "https"))?;
    let host = address.host_str()?.trim_start_matches("www.").trim_start_matches("m.").to_owned();
    let path: Vec<&str> = address.path_segments()?.filter(|p| !p.is_empty()).collect();
    let query = |name: &str| address.query_pairs().find(|(k, _)| k == name).map(|(_, v)| v.into_owned());
    match host.as_str() {
        "open.spotify.com" | "play.spotify.com" => {
            let at = path.iter().position(|p| KINDS.contains(p))?;
            let id = path.get(at + 1).filter(|id| good(id))?;
            Some(Place::Spotify { kind: path[at].into(), id: (*id).into() })
        }
        "youtu.be" => path.first().filter(|p| good(p)).map(|p| Place::YoutubeVideo((*p).into())),
        "youtube.com" | "music.youtube.com" => {
            let video = query("v").or_else(|| {
                let at = path.iter().position(|p| matches!(*p, "shorts" | "embed" | "live"))?;
                Some((*path.get(at + 1)?).to_owned())
            });
            let list = query("list").filter(|l| good(l) && (!l.starts_with("RD") || l.starts_with("RDCLAK")));
            match (path.first().copied(), list, video) {
                (Some("playlist"), Some(list), _) => Some(Place::YoutubeList(list)),
                (_, _, Some(video)) if good(&video) => Some(Place::YoutubeVideo(video)),
                (_, Some(list), _) => Some(Place::YoutubeList(list)),
                _ => None,
            }
        }
        "soundcloud.com" => {
            (!path.is_empty()).then(|| Place::Soundcloud(format!("https://soundcloud.com/{}", path.join("/"))))
        }
        "on.soundcloud.com" | "link.deezer.com" | "deezer.page.link" | "spotify.link" => {
            (!path.is_empty()).then_some(Place::Short(whole))
        }
        "music.apple.com" | "itunes.apple.com" => {
            let kind = path.iter().find(|p| matches!(**p, "album" | "playlist" | "song"))?;
            let link = format!("https://music.apple.com{}", address.path());
            Some(Place::Apple { link, kind: (*kind).into(), song: query("i") })
        }
        "deezer.com" => {
            let at = path.iter().position(|p| KINDS.contains(p))?;
            let id = path.get(at + 1).filter(|id| good(id))?;
            Some(Place::Deezer { kind: path[at].into(), id: (*id).into() })
        }
        _ => None,
    }
}

impl Finder {
    pub async fn open(&self, text: &str) -> Answer<Opened> {
        let mut place = read(text).ok_or(Trouble::Unknown)?;
        if let Place::Short(short) = &place {
            let end = self.send(self.web.get(short)).await?.url().to_string();
            place = read(&end).filter(|p| !matches!(p, Place::Short(_))).ok_or(Trouble::Unknown)?;
        }
        match place {
            Place::Spotify { kind, id } => self.spotify_link(&kind, &id).await,
            Place::YoutubeVideo(id) => self.youtube_video(&id).await,
            Place::YoutubeList(id) => self.youtube_list(&id).await,
            Place::Soundcloud(link) => self.soundcloud_link(&link).await,
            Place::Apple { link, kind, song } => self.apple_link(&link, &kind, song.as_deref()).await,
            Place::Deezer { kind, id } => self.deezer_link(&kind, &id).await,
            Place::Short(_) => Err(Trouble::Unknown),
        }
    }
}
