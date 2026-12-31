use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Named {
    pub id: String,
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct AlbumRef {
    pub id: String,
    pub title: String,
    pub cover: Option<String>,
    pub year: i32,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Song {
    pub id: String,
    pub title: String,
    pub artists: Vec<Named>,
    pub album: AlbumRef,
    pub seconds: f64,
    pub number: i32,
    pub explicit: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub added_at: Option<i64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ListCard {
    pub id: String,
    pub title: String,
    pub owner: String,
    pub cover: Option<String>,
    pub count: usize,
    pub edit: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct AlbumCard {
    #[serde(flatten)]
    pub album: AlbumRef,
    pub artists: Vec<Named>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ArtistCard {
    pub id: String,
    pub name: String,
    pub picture: Option<String>,
    pub count: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct Playlist {
    pub id: String,
    pub title: String,
    pub owner: String,
    pub about: String,
    pub cover: Option<String>,
    pub edit: bool,
    pub songs: Vec<Song>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Album {
    #[serde(flatten)]
    pub album: AlbumRef,
    pub artists: Vec<Named>,
    pub songs: Vec<Song>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Artist {
    pub id: String,
    pub name: String,
    pub picture: Option<String>,
    pub popular: Vec<Song>,
    pub albums: Vec<AlbumCard>,
    pub singles: Vec<AlbumCard>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Home {
    pub liked: Option<ListCard>,
    pub playlists: Vec<ListCard>,
    pub fresh: Vec<AlbumCard>,
    pub lately: Vec<Song>,
    pub memories: Vec<Song>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Library {
    pub playlists: Vec<ListCard>,
    pub albums: Vec<AlbumCard>,
    pub artists: Vec<ArtistCard>,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct Found {
    pub songs: Vec<Song>,
    pub albums: Vec<AlbumCard>,
    pub artists: Vec<ArtistCard>,
    pub playlists: Vec<ListCard>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Line {
    pub at: f64,
    pub text: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct Lyrics {
    pub synced: bool,
    pub lines: Vec<Line>,
}
