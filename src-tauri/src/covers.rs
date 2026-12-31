use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use tauri::{
    AppHandle, Manager,
    http::{Request, Response, StatusCode, header},
};
use url::Url;

const MOST: usize = 8 * 1024 * 1024;
const SIZES: [u32; 3] = [64, 320, 640];

const HOSTS: [&str; 9] = [
    ".scdn.co",
    ".spotifycdn.com",
    ".googleusercontent.com",
    ".ggpht.com",
    ".ytimg.com",
    ".sndcdn.com",
    ".mzstatic.com",
    ".dzcdn.net",
    ".deezer.com",
];
fn allowed(address: &Url) -> bool {
    let host = address.host_str().unwrap_or_default();
    address.scheme() == "https"
        && address.port().is_none()
        && HOSTS.iter().any(|end| host.ends_with(end))
}

#[derive(Debug, PartialEq)]
enum Picture {
    Web(Url),
    Own(String),
}

fn wanted(request: &str) -> Option<(Picture, u32)> {
    let request = Url::parse(request).ok()?;
    let query = request.query_pairs().find(|(k, _)| k == "w")?.1.parse::<u32>().ok()?;
    let size = SIZES.into_iter().find(|s| *s >= query).unwrap_or(640);
    let encoded = request.path().trim_start_matches('/');
    let address = Url::parse(&format!("x:?a={encoded}")).ok()?;
    let address = address.query_pairs().next()?.1.into_owned();
    if let Some(name) = address.strip_prefix("own:") {
        let ours = name.len() == 32 && name.bytes().all(|b| b.is_ascii_hexdigit());
        return ours.then(|| (Picture::Own(name.into()), size));
    }
    let address = Url::parse(&address).ok()?;
    allowed(&address).then_some((Picture::Web(address), size))
}

fn file(folder: &Path, address: &Url, size: u32) -> PathBuf {
    let name = Sha256::digest(address.as_str()).iter().take(16).fold(String::new(), |mut s, b| {
        use std::fmt::Write;
        let _ = write!(s, "{b:02x}");
        s
    });
    folder.join(format!("{name}-{size}.jpg"))
}

async fn load(folder: &Path, address: Url, size: u32) -> Option<Vec<u8>> {
    let target = file(folder, &address, size);
    if let Ok(known) = tokio::fs::read(&target).await {
        return Some(known);
    }
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).build();
    let answer = client.ok()?.get(address).send().await.ok()?.error_for_status().ok()?;
    if answer.content_length().is_some_and(|n| n as usize > MOST) {
        return None;
    }
    let bytes = answer.bytes().await.ok().filter(|b| b.len() <= MOST)?;
    let small = tauri::async_runtime::spawn_blocking(move || shrink(&bytes, size)).await.ok()??;
    let _ = tokio::fs::create_dir_all(folder).await;
    let _ = tokio::fs::write(target, &small).await;
    Some(small)
}

async fn load_own(folder: &Path, name: &str, size: u32) -> Option<Vec<u8>> {
    let bytes = tokio::fs::read(folder.join(format!("{name}.jpg"))).await.ok()?;
    if size == 640 {
        return Some(bytes);
    }
    tauri::async_runtime::spawn_blocking(move || shrink(&bytes, size)).await.ok()?
}

pub fn shrink(bytes: &[u8], size: u32) -> Option<Vec<u8>> {
    let mut reader = image::ImageReader::new(std::io::Cursor::new(bytes)).with_guessed_format().ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(4096);
    limits.max_image_height = Some(4096);
    reader.limits(limits);
    let mut picture = reader.decode().ok()?;
    if picture.width() > size {
        picture = picture.resize(size, size, image::imageops::FilterType::Lanczos3);
    }
    let mut out = Vec::new();
    let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 90);
    picture.to_rgb8().write_with_encoder(encoder).ok()?;
    Some(out)
}

pub fn answer(
    app: &AppHandle,
    request: Request<Vec<u8>>,
    reply: tauri::UriSchemeResponder,
) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let picture = async {
            let (picture, size) = wanted(&request.uri().to_string())?;
            match picture {
                Picture::Own(name) => load_own(&crate::own::pictures(&app)?, &name, size).await,
                Picture::Web(address) => {
                    let folder = app.path().app_cache_dir().ok()?.join("covers");
                    load(&folder, address, size).await
                }
            }
        }
        .await;
        let status = if picture.is_some() { StatusCode::OK } else { StatusCode::NOT_FOUND };
        let answer = Response::builder()
            .status(status)
            .header(header::CONTENT_TYPE, "image/jpeg")
            .header(header::CACHE_CONTROL, "max-age=31536000, immutable")
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .body(picture.unwrap_or_default());
        if let Ok(answer) = answer {
            reply.respond(answer);
        }
    });
}
