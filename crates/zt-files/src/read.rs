use std::{
    collections::HashSet,
    path::{Path, PathBuf},
};

use lofty::{
    file::{AudioFile, TaggedFileExt},
    tag::{Accessor, ItemKey},
};
use serde::Serialize;
use sha2::{Digest, Sha256};

pub const PLAYS: [&str; 20] = [
    "mp3", "flac", "ogg", "oga", "opus", "wav", "m4a", "m4b", "aac", "aif", "aiff", "caf", "mp2",
    "mka", "mp4", "m4v", "mov", "mkv", "webm", "3gp",
];
const NOT_YET: [&str; 4] = ["wma", "ape", "wv", "dsf"];
const MOST: usize = 50_000;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Found {
    pub id: String,
    pub path: PathBuf,
    pub title: String,
    pub artists: Vec<String>,
    pub album: String,
    pub year: u32,
    pub number: u32,
    pub seconds: f64,
    pub genre: String,
    pub kind: String,
    pub kbps: u32,
    pub hz: u32,
    pub size: u64,
    pub changed: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gain: Option<f64>,
    #[serde(skip)]
    pub picture: Option<Vec<u8>>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Why {
    Kind,
    Broken,
}

pub fn plays(path: &Path) -> bool {
    PLAYS.contains(&ending(path).as_str())
}

fn ending(path: &Path) -> String {
    path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase()
}

pub fn collect(paths: &[PathBuf]) -> (Vec<PathBuf>, Vec<PathBuf>) {
    let (mut good, mut bad, mut seen) = (Vec::new(), Vec::new(), HashSet::new());
    for path in paths {
        let all = walkdir::WalkDir::new(path)
            .sort_by_file_name()
            .into_iter()
            .filter_entry(|e| e.depth() == 0 || !e.file_name().to_string_lossy().starts_with('.'))
            .filter_map(Result::ok)
            .filter(|e| e.file_type().is_file() || (e.depth() == 0 && e.path().is_file()));
        for entry in all {
            if good.len() >= MOST {
                return (good, bad);
            }
            let Ok(real) = entry.path().canonicalize() else { continue };
            let kind = ending(&real);
            if !seen.insert(real.clone()) {
                continue;
            }
            if PLAYS.contains(&kind.as_str()) {
                good.push(real);
            } else if NOT_YET.contains(&kind.as_str()) {
                bad.push(real);
            }
        }
    }
    (good, bad)
}

pub fn id_of(path: &Path) -> String {
    let hash = Sha256::digest(path.as_os_str().as_encoded_bytes());
    hash.iter().take(10).fold("file:".into(), |s, b| format!("{s}{b:02x}"))
}

fn from_name(path: &Path) -> (Option<String>, String) {
    let name = path.file_stem().map(|n| n.to_string_lossy().replace('_', " ")).unwrap_or_default();
    let bare = name.trim_start_matches(|c: char| c.is_ascii_digit());
    let bare = match bare.trim_start().chars().next() {
        Some('-' | '.' | ')') if bare.len() < name.len() => {
            bare.trim_start().trim_start_matches(['-', '.', ')']).trim()
        }
        _ => name.trim(),
    };
    match bare.split_once(" - ") {
        Some((artist, title)) if !artist.trim().is_empty() && !title.trim().is_empty() => {
            (Some(artist.trim().into()), title.trim().into())
        }
        _ => (None, if bare.is_empty() { name.clone() } else { bare.into() }),
    }
}

fn filled(text: Option<impl AsRef<str>>) -> Option<String> {
    text.map(|t| t.as_ref().trim().to_owned()).filter(|t| !t.is_empty())
}

pub fn stamp(path: &Path) -> (u64, u64) {
    let Ok(about) = path.metadata() else { return (0, 0) };
    let changed = about.modified().ok().and_then(|m| m.duration_since(std::time::UNIX_EPOCH).ok());
    (about.len(), changed.map_or(0, |d| d.as_millis() as u64))
}

fn read_other(path: &Path) -> Result<Found, Why> {
    let words = crate::sound::Sound::open(path).map_err(|_| Why::Broken)?.words();
    if words.seconds <= 0.0 {
        return Err(Why::Broken);
    }
    let (name_artist, name_title) = from_name(path);
    let (size, changed) = stamp(path);
    Ok(Found {
        id: id_of(path),
        title: filled(words.title).unwrap_or(name_title),
        artists: filled(words.artist).or(name_artist).into_iter().collect(),
        album: filled(words.album).unwrap_or_default(),
        year: 0,
        number: 0,
        seconds: words.seconds,
        genre: String::new(),
        kind: ending(path),
        kbps: (size as f64 * 8.0 / 1000.0 / words.seconds) as u32,
        hz: words.hz,
        size,
        changed,
        gain: None,
        picture: None,
        path: path.into(),
    })
}

pub fn read(path: &Path) -> Result<Found, Why> {
    let Ok(file) = lofty::read_from_path(path) else { return read_other(path) };
    let about = file.properties();
    let seconds = about.duration().as_secs_f64();
    if seconds <= 0.0 {
        return read_other(path);
    }
    let kbps = about.audio_bitrate().or(about.overall_bitrate()).unwrap_or(0);
    let hz = about.sample_rate().unwrap_or(0);
    let (size, changed) = stamp(path);
    let tag = file.primary_tag().or_else(|| file.first_tag());
    let (mut name_artist, mut name_title) = from_name(path);
    if tag.is_none_or(|t| t.title().is_none())
        && let Ok(mut sound) = crate::sound::Sound::open(path)
    {
        let words = sound.words();
        name_title = filled(words.title).unwrap_or(name_title);
        name_artist = filled(words.artist).or(name_artist);
    }
    let mut artists: Vec<String> = tag
        .map(|t| {
            t.get_strings(ItemKey::TrackArtist)
                .flat_map(|a| a.split([';', '\0']))
                .filter_map(|a| filled(Some(a)))
                .collect()
        })
        .unwrap_or_default();
    artists.dedup();
    if artists.is_empty() {
        artists.extend(name_artist);
    }
    Ok(Found {
        id: id_of(path),
        title: tag.and_then(|t| filled(t.title())).unwrap_or(name_title),
        artists,
        album: tag.and_then(|t| filled(t.album())).unwrap_or_default(),
        year: tag.and_then(|t| t.date()).map_or(0, |d| d.year.into()),
        number: tag.and_then(|t| t.track()).unwrap_or(0),
        seconds,
        genre: tag.and_then(|t| filled(t.genre())).unwrap_or_default(),
        kind: ending(path),
        kbps,
        hz,
        size,
        changed,
        gain: tag.and_then(|t| {
            let said = t.get_string(ItemKey::ReplayGainTrackGain)?;
            let number = said.trim().trim_end_matches(['d', 'D', 'b', 'B', ' ']);
            Some((number.parse::<f64>().ok()? + 4.0).clamp(-24.0, 12.0))
        }),
        picture: tag.and_then(|t| t.pictures().first()).map(|p| p.data().to_vec()),
        path: path.into(),
    })
}
