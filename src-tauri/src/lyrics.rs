use std::path::{Path, PathBuf};

use serde::Deserialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};
use zt_lyrics::{Line, Lyrics, Timing, better, lrclib};

#[derive(Deserialize)]
pub struct Song {
    id: String,
    title: String,
    artist: String,
    album: String,
    seconds: f64,
}

#[derive(Deserialize)]
struct Theirs {
    synced: bool,
    lines: Vec<Line>,
}

fn file_of(app: &AppHandle, song: &str) -> Result<PathBuf, String> {
    let name: String = Sha256::digest(song).iter().take(12).map(|b| format!("{b:02x}")).collect();
    let folder = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("lyrics");
    Ok(folder.join(format!("{name}.json")))
}

async fn keep(file: &Path, lyrics: &Lyrics) {
    if let Some(folder) = file.parent() {
        let _ = tokio::fs::create_dir_all(folder).await;
    }
    let _ = tokio::fs::write(file, serde_json::to_vec(lyrics).unwrap_or_default()).await;
}

async fn from_spotify(app: &AppHandle, song: &str) -> Option<Lyrics> {
    let answer = crate::library::spotify_lyrics(app, song).await?;
    let theirs = serde_json::from_value::<Theirs>(answer).ok()?;
    Some(Lyrics {
        source: "Spotify".into(),
        timing: if theirs.synced { Timing::Lines } else { Timing::None },
        instrumental: false,
        lines: theirs.lines,
    })
}

#[tauri::command]
pub async fn lyrics_others(text: String, seconds: f64) -> Result<Vec<lrclib::Other>, String> {
    lrclib::others(&text, seconds).await.map_err(|_| "offline".into())
}

#[tauri::command]
pub async fn lyrics_take(
    app: AppHandle,
    song: String,
    id: Option<u64>,
) -> Result<Option<Lyrics>, String> {
    let lyrics = match id {
        Some(id) => Some(lrclib::take(id).await.map_err(|_| "offline")?),
        None => from_spotify(&app, &song).await,
    };
    if let Some(lyrics) = &lyrics {
        keep(&file_of(&app, &song)?, lyrics).await;
    }
    Ok(lyrics)
}

#[tauri::command]
pub async fn lyrics_get(app: AppHandle, song: Song) -> Result<Option<Lyrics>, String> {
    let file = file_of(&app, &song.id)?;
    if let Ok(text) = tokio::fs::read(&file).await
        && let Ok(kept) = serde_json::from_slice::<Lyrics>(&text)
    {
        return Ok(Some(kept));
    }
    let wanted = lrclib::Wanted {
        title: &song.title,
        artist: &song.artist,
        album: &song.album,
        seconds: song.seconds,
    };
    let first = lrclib::find(&wanted).await;
    let offline = first.is_err();
    let first = first.ok().flatten();
    let timed = first.as_ref().is_some_and(|l| l.instrumental || l.timing > Timing::None);
    let second = if timed {
        None
    } else {
        from_spotify(&app, &song.id).await
    };
    let best = better(first, second);
    if let Some(best) = &best {
        keep(&file, best).await;
    } else if offline {
        return Err("offline".into());
    }
    Ok(best)
}
