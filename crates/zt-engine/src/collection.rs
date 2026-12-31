use anyhow::Result;
use http::{HeaderMap, HeaderValue, Method, header};
use librespot_core::Session;
use prost::Message;

const FORMAT: HeaderValue = HeaderValue::from_static("application/vnd.collection-v2.spotify.proto");

#[derive(Clone, PartialEq, Message)]
struct PageRequest {
    #[prost(string, tag = "1")]
    username: String,
    #[prost(string, tag = "2")]
    set: String,
    #[prost(string, tag = "3")]
    pagination_token: String,
    #[prost(int32, tag = "4")]
    limit: i32,
}

#[derive(Clone, PartialEq, Message)]
pub struct SavedItem {
    #[prost(string, tag = "1")]
    pub uri: String,
    #[prost(int32, tag = "2")]
    pub added_at: i32,
    #[prost(bool, tag = "3")]
    pub is_removed: bool,
}

#[derive(Clone, PartialEq, Message)]
struct PageResponse {
    #[prost(message, repeated, tag = "1")]
    items: Vec<SavedItem>,
    #[prost(string, tag = "2")]
    next_page_token: String,
    #[prost(string, tag = "3")]
    sync_token: String,
}

#[derive(Clone, Copy, Debug)]
pub enum Set {
    SongsAndAlbums,
    Artists,
}

impl Set {
    fn name(self) -> &'static str {
        match self {
            Set::SongsAndAlbums => "collection",
            Set::Artists => "artist",
        }
    }
}

pub async fn saved(session: &Session, set: Set) -> Result<Vec<SavedItem>> {
    let mut all = Vec::new();
    let mut token = String::new();
    loop {
        let request = PageRequest {
            username: session.username(),
            set: set.name().into(),
            pagination_token: token,
            limit: 300,
        };
        let mut headers = HeaderMap::new();
        headers.insert(header::CONTENT_TYPE, FORMAT);
        headers.insert(header::ACCEPT, FORMAT);
        let answer = session
            .spclient()
            .request(
                &Method::POST,
                "/collection/v2/paging",
                Some(headers),
                Some(&request.encode_to_vec()),
            )
            .await?;
        let page = PageResponse::decode(answer)?;
        all.extend(page.items.into_iter().filter(|item| !item.is_removed));
        if page.next_page_token.is_empty() {
            break;
        }
        token = page.next_page_token;
    }
    all.sort_by_key(|item| std::cmp::Reverse(item.added_at));
    Ok(all)
}

#[derive(Clone, PartialEq, Message)]
struct WriteRequest {
    #[prost(string, tag = "1")]
    username: String,
    #[prost(string, tag = "2")]
    set: String,
    #[prost(message, repeated, tag = "3")]
    items: Vec<SavedItem>,
    #[prost(string, tag = "4")]
    client_update_id: String,
}

pub async fn like(session: &Session, uri: &str, on: bool) -> Result<()> {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)?;
    let request = WriteRequest {
        username: session.username(),
        set: Set::SongsAndAlbums.name().into(),
        items: vec![SavedItem {
            uri: uri.into(),
            added_at: i32::try_from(now.as_secs())?,
            is_removed: !on,
        }],
        client_update_id: format!("{:x}", now.as_nanos()),
    };
    let mut headers = HeaderMap::new();
    headers.insert(header::CONTENT_TYPE, FORMAT);
    headers.insert(header::ACCEPT, FORMAT);
    let body = request.encode_to_vec();
    let path = "/collection/v2/write";
    session.spclient().request(&Method::POST, path, Some(headers), Some(&body)).await?;
    Ok(())
}
