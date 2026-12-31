use std::{
    collections::BTreeMap,
    io::{Read, Write},
    path::{Path, PathBuf},
};

use base64::{Engine, engine::general_purpose::STANDARD};
use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

use crate::addons;

type Answer<T = ()> = Result<T, String>;
fn words(e: impl ToString) -> String {
    e.to_string()
}

const MOST: u64 = 120 * 1024 * 1024;
const TEXTS: [&str; 10] =
    ["ztheme", "zlist", "zbackup", "json", "m3u", "m3u8", "csv", "tsv", "txt", "xml"];

#[tauri::command]
pub async fn share_save(app: AppHandle, name: String, label: String, text: String) -> Answer<bool> {
    let Some(file) = place(&app, &name, &label).await else { return Ok(false) };
    tokio::fs::write(file, text).await.map_err(words)?;
    Ok(true)
}

async fn place(app: &AppHandle, name: &str, label: &str) -> Option<PathBuf> {
    let name: String =
        name.chars().map(|c| if r#"/\:*?"<>|"#.contains(c) || c.is_control() { ' ' } else { c }).collect();
    let ending = name.rsplit_once('.').map_or("txt", |(_, e)| e).to_owned();
    let (tell, told) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_file_name(name.trim())
        .add_filter(label, &[ending.as_str()])
        .save_file(move |file| drop(tell.send(file)));
    told.await.ok().flatten()?.into_path().ok()
}

#[derive(Serialize)]
pub struct Read1 {
    path: PathBuf,
    kind: String,
    text: String,
}

#[tauri::command]
pub async fn share_open(app: AppHandle, path: Option<PathBuf>) -> Answer<Option<Read1>> {
    let path = match path {
        Some(path) => path,
        None => {
            let (tell, told) = tokio::sync::oneshot::channel();
            let mut kinds = TEXTS.to_vec();
            kinds.extend(["zext", "zip"]);
            app.dialog()
                .file()
                .add_filter("Playlists, themes, extensions, backups", &kinds)
                .pick_file(move |file| drop(tell.send(file)));
            match told.await.ok().flatten().and_then(|f| f.into_path().ok()) {
                Some(path) => path,
                None => return Ok(None),
            }
        }
    };
    tauri::async_runtime::spawn_blocking(move || read(path).map(Some)).await.map_err(words)?
}

fn read(path: PathBuf) -> Answer<Read1> {
    let kind = path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase();
    if kind == "zext" || kind == "zip" {
        if let Some(all) = spotify_data(&path)? {
            let text = serde_json::to_string(&all).map_err(words)?;
            return Ok(Read1 { path, kind: "spotify".into(), text });
        }
        if let Some(all) = google_data(&path)? {
            let text = serde_json::to_string(&all).map_err(words)?;
            return Ok(Read1 { path, kind: "google".into(), text });
        }
        return Ok(Read1 { path, kind: "zext".into(), text: String::new() });
    }
    if std::fs::metadata(&path).map_err(words)?.len() > MOST {
        return Err("This file is too large.".into());
    }
    if !TEXTS.contains(&kind.as_str()) {
        return Err("Zoundtrack does not know this kind of file.".into());
    }
    let bytes = std::fs::read(&path).map_err(words)?;
    let text = String::from_utf8(bytes)
        .unwrap_or_else(|e| e.into_bytes().iter().map(|b| char::from(*b)).collect());
    Ok(Read1 { path, kind, text })
}

fn spotify_data(path: &Path) -> Answer<Option<BTreeMap<String, Value>>> {
    let file = std::fs::File::open(path).map_err(words)?;
    let mut zip = zip::ZipArchive::new(file).map_err(|_| "This file is broken.".to_owned())?;
    let mut all = BTreeMap::new();
    for i in 0..zip.len() {
        let file = zip.by_index(i).map_err(words)?;
        let name = file.name().rsplit('/').next().unwrap_or_default().to_owned();
        let wanted = name == "YourLibrary.json"
            || (name.starts_with("Playlist") && name.ends_with(".json"))
            || (name.starts_with("StreamingHistory") && name.ends_with(".json"));
        if !wanted || file.size() > MOST {
            continue;
        }
        let mut text = Vec::new();
        file.take(MOST).read_to_end(&mut text).map_err(words)?;
        if let Ok(value) = serde_json::from_slice(&text) {
            all.insert(name, value);
        }
    }
    Ok((!all.is_empty()).then_some(all))
}

fn is_video(cell: &str) -> bool {
    let cell = cell.trim().trim_matches('"');
    cell.len() == 11 && cell.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn google_data(path: &Path) -> Answer<Option<BTreeMap<String, String>>> {
    const ONE: u64 = 8 * 1024 * 1024;
    let file = std::fs::File::open(path).map_err(words)?;
    let mut zip = zip::ZipArchive::new(file).map_err(|_| "This file is broken.".to_owned())?;
    let mut all = BTreeMap::new();
    for i in 0..zip.len() {
        let file = zip.by_index(i).map_err(words)?;
        let name = file.name().rsplit('/').next().unwrap_or_default().to_owned();
        let Some(name) = name.strip_suffix(".csv").map(str::to_owned) else { continue };
        if file.size() > ONE || all.len() >= 1000 {
            continue;
        }
        let mut bytes = Vec::new();
        file.take(ONE).read_to_end(&mut bytes).map_err(words)?;
        let text = String::from_utf8_lossy(&bytes).into_owned();
        let rows = || text.lines().skip(1).filter(|l| !l.trim().is_empty());
        let videos = rows().filter(|l| l.split(',').next().is_some_and(is_video)).count();
        if videos > 0 && videos * 2 >= rows().count() {
            all.insert(name, text);
        }
    }
    Ok((!all.is_empty()).then_some(all))
}

fn zip_up(folder: &Path) -> Answer<Vec<u8>> {
    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    let how = zip::write::SimpleFileOptions::default();
    for file in std::fs::read_dir(folder).map_err(words)?.flatten() {
        if !file.file_type().is_ok_and(|t| t.is_file()) {
            continue;
        }
        zip.start_file(file.file_name().to_string_lossy(), how).map_err(words)?;
        zip.write_all(&std::fs::read(file.path()).map_err(words)?).map_err(words)?;
    }
    Ok(zip.finish().map_err(words)?.into_inner())
}

#[tauri::command]
pub async fn extension_pack(app: AppHandle, id: String) -> Answer<String> {
    zip_up(&addons::place_of(&app, &id)?).map(|b| STANDARD.encode(b))
}

#[tauri::command]
pub async fn extension_share(app: AppHandle, id: String) -> Answer<bool> {
    let bytes = zip_up(&addons::place_of(&app, &id)?)?;
    let Some(file) = place(&app, &format!("{id}.zext"), "Zoundtrack extension").await else {
        return Ok(false);
    };
    std::fs::write(file, bytes).map_err(words)?;
    Ok(true)
}

#[tauri::command]
pub async fn extension_unpack(app: AppHandle, data: String) -> Answer<String> {
    let bytes = STANDARD.decode(data).map_err(|_| "This is not an extension.".to_owned())?;
    let folder = app.path().app_cache_dir().map_err(words)?;
    std::fs::create_dir_all(&folder).map_err(words)?;
    let file = folder.join(format!("{}.zext", uuid::Uuid::new_v4().simple()));
    std::fs::write(&file, bytes).map_err(words)?;
    let done = addons::put_in(&app, &file);
    let _ = std::fs::remove_file(file);
    done
}
