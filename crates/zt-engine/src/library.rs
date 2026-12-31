use std::collections::{HashMap, HashSet};

use anyhow::{Context, Result, bail};
use http::Method;
use librespot_core::{Session, SpotifyUri};
use librespot_metadata::lyrics::SyncType;
use librespot_protocol::{
    playlist_permission::Capabilities,
    playlist4_external::{Item, ListAttributes, SelectedListContent},
};
use protobuf::{Message, MessageField};

use crate::{
    cache::Cache,
    collection::{self, Set},
    details,
    lists::{self, Entry},
    model::{
        Album, AlbumCard, Artist, ArtistCard, Found, Home, Library, Line, ListCard, Lyrics, Playlist,
        Song,
    },
};

pub const LIKED: &str = "liked";
const DAY: i64 = 86_400_000;

pub struct Reader<'a> {
    pub session: &'a Session,
    pub cache: &'a Cache,
}

fn id_of(address: &str) -> &str {
    address.rsplit(':').next().unwrap_or_default()
}

fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut inside = false;
    for c in text.chars() {
        match c {
            '<' => inside = true,
            '>' if inside => inside = false,
            c if !inside => out.push(c),
            _ => {}
        }
    }
    let signs = [("&quot;", "\""), ("&#x27;", "'"), ("&#39;", "'"), ("&#x2F;", "/"), ("&lt;", "<"), ("&gt;", ">"), ("&amp;", "&")];
    signs.iter().fold(out, |t, (from, to)| t.replace(from, to)).trim().to_owned()
}

fn list_picture(a: &ListAttributes) -> Option<String> {
    if !a.picture().is_empty() {
        return Some(details::picture_at(a.picture()));
    }
    let sizes = a.picture_size.iter().filter(|p| p.url().starts_with("https://"));
    sizes.last().map(|p| p.url().to_owned())
}

fn by_count<T>(all: impl Iterator<Item = (String, T)>) -> Vec<(String, T, usize)> {
    let mut place = HashMap::new();
    let mut list: Vec<(String, T, usize)> = Vec::new();
    for (key, value) in all {
        match place.get(&key) {
            Some(&at) => {
                let entry: &mut (String, T, usize) = &mut list[at];
                entry.2 += 1;
            }
            None => {
                place.insert(key.clone(), list.len());
                list.push((key, value, 1));
            }
        }
    }
    list.sort_by_key(|entry| std::cmp::Reverse(entry.2));
    list
}

impl Reader<'_> {
    async fn songs(&self, ids: &[String]) -> Result<Vec<Song>> {
        let mut known = self.cache.songs(ids.iter().map(String::as_str))?;
        let mut seen = HashSet::new();
        let missing: Vec<String> = ids
            .iter()
            .filter(|id| !known.contains_key(*id) && seen.insert(id.as_str()))
            .cloned()
            .collect();
        if !missing.is_empty() {
            let fresh = details::songs(self.session, &missing).await?;
            self.cache.keep_songs(&fresh)?;
            known.extend(fresh);
        }
        Ok(ids.iter().filter_map(|id| known.get(id).cloned()).collect())
    }

    async fn with_dates(&self, items: Vec<(String, i64)>) -> Result<Vec<Song>> {
        let ids: Vec<String> = items.iter().map(|(id, _)| id.clone()).collect();
        let known: HashMap<String, Song> =
            self.songs(&ids).await?.into_iter().map(|s| (s.id.clone(), s)).collect();
        let dated = items.into_iter().filter_map(|(id, at)| {
            let mut song = known.get(&id)?.clone();
            song.added_at = Some(at);
            Some(song)
        });
        Ok(dated.collect())
    }

    async fn owner(&self, user: &str) -> String {
        if user == self.session.username() {
            return "You".into();
        }
        let key = format!("user {user}");
        if let Some(name) = self.cache.page(&key) {
            return name;
        }
        let profile = self.session.spclient().get_user_profile(user, None, None).await;
        let json = profile.ok().and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok());
        let name = json.and_then(|j| j["name"].as_str().map(str::to_owned));
        let name = name.unwrap_or_else(|| user.to_owned());
        let _ = self.cache.keep_page(&key, &name);
        name
    }

    pub async fn playlists(&self) -> Result<Vec<ListCard>> {
        let bytes = self.session.spclient().get_rootlist(0, Some(1000)).await?;
        let root = SelectedListContent::parse_from_bytes(&bytes)?;
        let mut cards = Vec::new();
        for (item, meta) in root.contents.items.iter().zip(&root.contents.meta_items) {
            if !item.uri().contains(":playlist:") {
                continue;
            }
            let mut cover = list_picture(&meta.attributes);
            if cover.is_none() && meta.length() > 0 {
                cover = self.first_cover(item.uri()).await;
            }
            cards.push(ListCard {
                id: item.uri().into(),
                title: meta.attributes.name().into(),
                owner: self.owner(meta.owner_username()).await,
                cover,
                count: usize::try_from(meta.length()).unwrap_or(0),
                edit: self.may_edit(&meta.capabilities, meta.owner_username()),
            });
        }
        Ok(cards)
    }

    async fn first_cover(&self, id: &str) -> Option<String> {
        let (list, _) = self.list(id, 0, 5).await.ok()?;
        let ids: Vec<String> = list.contents.items.iter().map(|i| i.uri().into()).collect();
        self.songs(&ids).await.ok()?.into_iter().find_map(|s| s.album.cover)
    }

    async fn list(&self, id: &str, from: usize, length: usize) -> Result<(SelectedListContent, usize)> {
        let path = format!("/playlist/v2/playlist/{}?from={from}&length={length}", id_of(id));
        let bytes = self.session.spclient().request(&Method::GET, &path, None, None).await?;
        let list = SelectedListContent::parse_from_bytes(&bytes)?;
        let all = usize::try_from(list.length()).unwrap_or(0);
        Ok((list, all))
    }

    fn may_edit(&self, can: &MessageField<Capabilities>, owner: &str) -> bool {
        owner == self.session.username() || can.can_edit_items()
    }

    async fn whole(&self, id: &str) -> Result<(SelectedListContent, Vec<Item>)> {
        const PART: usize = 500;
        let (mut list, all) = self.list(id, 0, PART).await?;
        let mut items = std::mem::take(&mut list.contents.as_mut().context("an empty answer")?.items);
        while items.len() < all {
            let (mut more, _) = self.list(id, items.len(), PART).await?;
            let part = std::mem::take(&mut more.contents.as_mut().context("an empty answer")?.items);
            if part.is_empty() {
                break;
            }
            items.extend(part);
        }
        Ok((list, items))
    }

    pub async fn playlist(&self, id: &str) -> Result<Playlist> {
        let (list, items) = self.whole(id).await?;
        let dated = items
            .iter()
            .filter(|i| i.uri().starts_with("spotify:track:"))
            .map(|i| (i.uri().to_owned(), i.attributes.timestamp()))
            .collect();
        let songs = self.with_dates(dated).await?;
        let a = &list.attributes;
        Ok(Playlist {
            id: id.into(),
            title: a.name().into(),
            owner: self.owner(list.owner_username()).await,
            about: plain(a.description()),
            cover: list_picture(a).or_else(|| songs.iter().find_map(|s| s.album.cover.clone())),
            edit: self.may_edit(&list.capabilities, list.owner_username()),
            songs,
        })
    }

    pub async fn add_to_list(&self, id: &str, songs: &[String]) -> Result<usize> {
        let (_, there) = self.whole(id).await?;
        let new = lists::missing(&there, songs);
        lists::add(self.session, id, &new).await?;
        Ok(new.len())
    }

    pub async fn remove_from_list(&self, id: &str, songs: &[Entry]) -> Result<usize> {
        let (_, there) = self.whole(id).await?;
        let found = lists::find(&there, songs);
        lists::remove(self.session, id, &found).await?;
        Ok(found.len())
    }

    pub async fn move_in_list(
        &self,
        id: &str,
        songs: &[Entry],
        before: Option<&Entry>,
    ) -> Result<()> {
        let (_, there) = self.whole(id).await?;
        let found = lists::find(&there, songs);
        let before = before.and_then(|e| lists::find(&there, std::slice::from_ref(e)).pop());
        lists::shift(self.session, id, &found, before).await
    }

    pub async fn liked(&self) -> Result<Vec<Song>> {
        let saved = collection::saved(self.session, Set::SongsAndAlbums).await?;
        let songs = saved
            .into_iter()
            .filter(|i| i.uri.starts_with("spotify:track:"))
            .map(|i| (i.uri, i64::from(i.added_at) * 1000));
        self.with_dates(songs.collect()).await
    }

    async fn cards(&self, ids: &[String]) -> Result<Vec<(AlbumCard, i32)>> {
        let mut found = details::albums(self.session, ids).await?;
        Ok(ids.iter().filter_map(|id| found.remove(id)).map(|a| (a.card, a.day)).collect())
    }

    pub async fn album(&self, id: &str) -> Result<Album> {
        let mut found = details::albums(self.session, &[id.to_owned()]).await?;
        let Some(parts) = found.remove(id) else {
            bail!("Spotify does not know this album")
        };
        let songs = self.songs(&parts.songs).await?;
        Ok(Album { album: parts.card.album, artists: parts.card.artists, songs })
    }

    pub async fn artist(&self, id: &str) -> Result<Artist> {
        let mut found = details::artists(self.session, &[id.to_owned()]).await?;
        let Some(mut parts) = found.remove(id) else {
            bail!("Spotify does not know this artist")
        };
        parts.popular.truncate(10);
        parts.albums.truncate(60);
        parts.singles.truncate(60);
        let (popular, albums, singles) = tokio::try_join!(
            self.songs(&parts.popular),
            self.cards(&parts.albums),
            self.cards(&parts.singles)
        )?;
        let sorted = |mut cards: Vec<(AlbumCard, i32)>| {
            cards.sort_by_key(|(_, day)| std::cmp::Reverse(*day));
            cards.into_iter().map(|(card, _)| card).collect()
        };
        Ok(Artist {
            id: id.into(),
            name: parts.name,
            picture: parts.picture,
            popular,
            albums: sorted(albums),
            singles: sorted(singles),
        })
    }

    pub async fn library(&self) -> Result<Library> {
        let (playlists, liked) = tokio::try_join!(self.playlists(), self.liked())?;
        let albums = by_count(liked.iter().map(|s| (s.album.id.clone(), s)));
        let albums = albums
            .into_iter()
            .map(|(_, s, _)| AlbumCard { album: s.album.clone(), artists: s.artists.clone() })
            .collect();
        let artists =
            by_count(liked.iter().flat_map(|s| s.artists.iter().map(|a| (a.id.clone(), a.name.clone()))));
        let first: Vec<String> = artists.iter().take(400).map(|a| a.0.clone()).collect();
        let pictures = details::artists(self.session, &first).await?;
        let artists = artists.into_iter().map(|(id, name, count)| ArtistCard {
            picture: pictures.get(&id).and_then(|a| a.picture.clone()),
            id,
            name,
            count,
        });
        Ok(Library { playlists, albums, artists: artists.collect() })
    }

    pub async fn home(&self, now: i64) -> Result<Home> {
        let (playlists, liked) = tokio::try_join!(self.playlists(), self.liked())?;
        let fresh = self.fresh(&liked).await?;
        let liked_card = liked.first().map(|newest| ListCard {
            id: LIKED.into(),
            title: "Liked songs".into(),
            owner: "You".into(),
            cover: newest.album.cover.clone(),
            count: liked.len(),
            edit: false,
        });
        Ok(Home {
            liked: liked_card,
            playlists,
            fresh,
            memories: memories(&liked, now),
            lately: liked.into_iter().take(8).collect(),
        })
    }

    async fn fresh(&self, liked: &[Song]) -> Result<Vec<AlbumCard>> {
        let first = liked.iter().filter_map(|s| s.artists.first()).map(|a| (a.id.clone(), ()));
        let top: Vec<String> = by_count(first).into_iter().take(40).map(|a| a.0).collect();
        let artists = details::artists(self.session, &top).await?;
        let newest = top.iter().filter_map(|id| artists.get(id)).flat_map(|a| {
            a.albums.first().into_iter().chain(a.singles.first()).cloned()
        });
        let mut cards = self.cards(&newest.collect::<Vec<_>>()).await?;
        cards.sort_by_key(|(_, day)| std::cmp::Reverse(*day));
        let mut seen = HashSet::new();
        let one_each = cards.into_iter().filter(|(card, _)| {
            card.artists.first().is_some_and(|a| seen.insert(a.id.clone()))
        });
        Ok(one_each.map(|(card, _)| card).take(12).collect())
    }

    pub async fn radio(&self, id: &str) -> Result<Vec<Song>> {
        let station = id.replacen("spotify:", "spotify:station:", 1);
        self.context(&station).await
    }

    async fn context(&self, uri: &str) -> Result<Vec<Song>> {
        let context = self.session.spclient().get_context(uri).await?;
        let ids: Vec<String> = context
            .pages
            .iter()
            .flat_map(|p| &p.tracks)
            .filter_map(|t| t.uri.clone())
            .filter(|id| id.starts_with("spotify:track:"))
            .collect();
        self.songs(&ids).await
    }

    pub async fn search(&self, text: &str) -> Result<Found> {
        let words = text.split_whitespace().collect::<Vec<_>>().join("+");
        let words: String = words.chars().filter(|c| !matches!(c, ':' | '/' | '?' | '#' | '%')).collect();
        let songs = self.context(&format!("spotify:search:{words}")).await?;
        let albums = by_count(songs.iter().map(|s| (s.album.id.clone(), s)));
        let word = text.trim().to_lowercase();
        let named = |a: &&crate::model::Named| {
            let name = a.name.to_lowercase();
            name.contains(&word) || word.contains(&name)
        };
        let artists = by_count(
            songs.iter().flat_map(|s| &s.artists).filter(named).map(|a| (a.id.clone(), a.name.clone())),
        );
        let first: Vec<String> = artists.iter().take(4).map(|a| a.0.clone()).collect();
        let pictures = details::artists(self.session, &first).await.unwrap_or_default();
        Ok(Found {
            albums: albums
                .into_iter()
                .take(6)
                .map(|(_, s, _)| AlbumCard { album: s.album.clone(), artists: s.artists.clone() })
                .collect(),
            artists: artists
                .into_iter()
                .take(4)
                .map(|(id, name, _)| ArtistCard {
                    picture: pictures.get(&id).and_then(|a| a.picture.clone()),
                    id,
                    name,
                    count: 0,
                })
                .collect(),
            playlists: vec![],
            songs,
        })
    }

    pub async fn lyrics(&self, id: &str) -> Result<Option<Lyrics>> {
        let SpotifyUri::Track { id } = SpotifyUri::from_uri(id)? else {
            return Ok(None);
        };
        let Ok(found) = librespot_metadata::Lyrics::get(self.session, &id).await else {
            return Ok(None);
        };
        let lines = found.lyrics.lines.into_iter().map(|l| Line {
            at: l.start_time_ms.parse::<f64>().unwrap_or(0.0) / 1000.0,
            text: l.words,
        });
        let synced = matches!(found.lyrics.sync_type, SyncType::LineSynced);
        Ok(Some(Lyrics { synced, lines: lines.collect() }))
    }
}

fn memories(liked: &[Song], now: i64) -> Vec<Song> {
    const YEAR: i64 = 31_556_952_000;
    let mut years: Vec<Vec<&Song>> = Vec::new();
    for back in 1..=12 {
        let day = now - back * YEAR;
        let near = |s: &&Song| s.added_at.is_some_and(|at| (at - day).abs() <= 3 * DAY);
        let found: Vec<&Song> = liked.iter().filter(near).collect();
        if !found.is_empty() {
            years.push(found);
        }
    }
    let mut out = Vec::new();
    for place in 0..12 {
        for year in &years {
            if let Some(song) = year.get(place) {
                out.push((*song).clone());
            }
        }
    }
    out.truncate(12);
    out
}
