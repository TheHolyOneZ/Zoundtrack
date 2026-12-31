use std::collections::HashMap;

use anyhow::Result;
use futures_util::{StreamExt, TryStreamExt, stream};
use librespot_core::{Session, SpotifyId};
use librespot_protocol::{
    extended_metadata::{BatchedEntityRequest, EntityRequest, ExtensionQuery},
    extension_kind::ExtensionKind,
    metadata::{self as proto, image::Size},
};
use protobuf::{EnumOrUnknown, Message};

use crate::model::{AlbumCard, AlbumRef, Named, Song};

const AT_ONCE: usize = 200;

async fn ask<M: Message>(
    session: &Session,
    kind: ExtensionKind,
    ids: &[String],
) -> Result<HashMap<String, M>> {
    let mut parts = Vec::new();
    for part in ids.chunks(AT_ONCE) {
        let entity = |id: &String| EntityRequest {
            entity_uri: id.clone(),
            query: vec![ExtensionQuery {
                extension_kind: EnumOrUnknown::new(kind),
                ..Default::default()
            }],
            ..Default::default()
        };
        let request = BatchedEntityRequest {
            entity_request: part.iter().map(entity).collect(),
            ..Default::default()
        };
        let session = session.clone();
        parts.push(async move { session.spclient().get_extended_metadata(request).await });
    }
    let answers: Vec<_> = stream::iter(parts).buffered(4).try_collect().await?;
    let mut found = HashMap::with_capacity(ids.len());
    for data in answers.into_iter().flat_map(|a| a.extended_metadata).flat_map(|d| d.extension_data) {
        let Some(any) = data.extension_data.as_ref() else { continue };
        if let Ok(message) = M::parse_from_bytes(&any.value) {
            found.insert(data.entity_uri, message);
        }
    }
    Ok(found)
}

pub fn address(kind: &str, gid: &[u8]) -> Option<String> {
    let id = SpotifyId::from_raw(gid).ok()?.to_base62().ok()?;
    Some(format!("spotify:{kind}:{id}"))
}

fn picture(images: &[proto::Image]) -> Option<String> {
    let rank = |i: &&proto::Image| match i.size() {
        Size::LARGE => 4,
        Size::XLARGE => 3,
        Size::DEFAULT => 2,
        Size::SMALL => 1,
    };
    let best = images.iter().filter(|i| !i.file_id().is_empty()).max_by_key(rank)?;
    Some(picture_at(best.file_id()))
}

pub fn picture_at(file: &[u8]) -> String {
    let name: String = file.iter().map(|b| format!("{b:02x}")).collect();
    format!("https://i.scdn.co/image/{name}")
}

fn people(artists: &[proto::Artist]) -> Vec<Named> {
    artists
        .iter()
        .filter_map(|a| Some(Named { id: address("artist", a.gid())?, name: a.name().into() }))
        .collect()
}

fn album_ref(album: &proto::Album) -> Option<AlbumRef> {
    let group = album.cover_group.image.as_slice();
    Some(AlbumRef {
        id: address("album", album.gid())?,
        title: album.name().into(),
        cover: picture(if group.is_empty() { &album.cover } else { group }),
        year: album.date.year(),
    })
}

fn song(id: &str, track: &proto::Track) -> Option<Song> {
    Some(Song {
        id: id.into(),
        title: track.name().into(),
        artists: people(&track.artist),
        album: album_ref(&track.album)?,
        seconds: f64::from(track.duration()) / 1000.0,
        number: track.number(),
        explicit: track.explicit(),
        added_at: None,
    })
}

pub async fn songs(session: &Session, ids: &[String]) -> Result<HashMap<String, Song>> {
    let tracks: HashMap<String, proto::Track> = ask(session, ExtensionKind::TRACK_V4, ids).await?;
    Ok(tracks.into_iter().filter_map(|(id, t)| song(&id, &t).map(|s| (id, s))).collect())
}

pub struct AlbumParts {
    pub card: AlbumCard,
    pub songs: Vec<String>,
    pub day: i32,
}

pub async fn albums(session: &Session, ids: &[String]) -> Result<HashMap<String, AlbumParts>> {
    let albums: HashMap<String, proto::Album> = ask(session, ExtensionKind::ALBUM_V4, ids).await?;
    let parts = albums.into_iter().filter_map(|(id, a)| {
        let card = AlbumCard { album: album_ref(&a)?, artists: people(&a.artist) };
        let tracks = a.disc.iter().flat_map(|d| &d.track);
        let songs = tracks.filter_map(|t| address("track", t.gid())).collect();
        let day = a.date.year() * 10_000 + a.date.month() * 100 + a.date.day();
        Some((id, AlbumParts { card, songs, day }))
    });
    Ok(parts.collect())
}

pub struct ArtistParts {
    pub name: String,
    pub picture: Option<String>,
    pub popular: Vec<String>,
    pub albums: Vec<String>,
    pub singles: Vec<String>,
}

pub async fn artists(session: &Session, ids: &[String]) -> Result<HashMap<String, ArtistParts>> {
    let found: HashMap<String, proto::Artist> = ask(session, ExtensionKind::ARTIST_V4, ids).await?;
    let country = session.country();
    let parts = found.into_iter().map(|(id, a)| {
        let group = a.portrait_group.image.as_slice();
        let here = a.top_track.iter().find(|t| t.country() == country).or(a.top_track.first());
        let first = |groups: &[proto::AlbumGroup]| {
            let ids = groups.iter().filter_map(|g| address("album", g.album.first()?.gid()));
            ids.collect::<Vec<_>>()
        };
        let parts = ArtistParts {
            name: a.name().into(),
            picture: picture(if group.is_empty() { &a.portrait } else { group }),
            popular: here
                .into_iter()
                .flat_map(|t| &t.track)
                .filter_map(|t| address("track", t.gid()))
                .collect(),
            albums: first(&a.album_group),
            singles: first(&a.single_group),
        };
        (id, parts)
    });
    Ok(parts.collect())
}
