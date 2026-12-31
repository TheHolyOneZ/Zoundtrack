use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Mutex,
};

use serde::Serialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, State as Shared, ipc::Channel};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use zt_files::{play::Track, read};

#[derive(Default)]
pub struct Own(Mutex<HashMap<String, Track>>);

type Answer<T = ()> = Result<T, String>;
fn words(e: impl ToString) -> String {
    e.to_string()
}

fn folder(app: &AppHandle) -> Answer<PathBuf> {
    app.path().app_local_data_dir().map_err(words)
}

impl Own {
    pub fn track(&self, id: &str) -> Option<Track> {
        self.0.lock().expect("never poisoned").get(id).cloned()
    }

    fn learn(&self, all: &Value) {
        let files = all["files"].as_array().into_iter().flatten();
        let tracks = files.filter_map(|f| {
            let id = f["id"].as_str()?.to_owned();
            let path = PathBuf::from(f["path"].as_str()?);
            let gain = f["gain"].as_f64().unwrap_or(0.0);
            Some((id.clone(), Track { id, path, seconds: f["seconds"].as_f64()?, gain }))
        });
        *self.0.lock().expect("never poisoned") = tracks.collect();
    }
}

#[tauri::command]
pub async fn own_read(app: AppHandle, own: Shared<'_, Own>) -> Answer<Option<Value>> {
    let file = folder(&app)?.join("own.json");
    for file in [file.clone(), file.with_extension("json.old")] {
        let Ok(text) = tokio::fs::read(&file).await else { continue };
        if let Ok(all) = serde_json::from_slice::<Value>(&text) {
            own.learn(&all);
            return Ok(Some(all));
        }
    }
    Ok(None)
}

#[tauri::command]
pub async fn own_save(app: AppHandle, own: Shared<'_, Own>, all: Value) -> Answer {
    own.learn(&all);
    let folder = folder(&app)?;
    let text = serde_json::to_vec(&all).map_err(words)?;
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::create_dir_all(&folder)?;
        let (file, new, old) =
            (folder.join("own.json"), folder.join("own.json.new"), folder.join("own.json.old"));
        std::fs::write(&new, text)?;
        if file.exists() {
            std::fs::rename(&file, old)?;
        }
        std::fs::rename(new, file)
    })
    .await
    .map_err(words)?
    .map_err(words)
}

#[derive(Clone, Serialize)]
pub struct Progress {
    done: usize,
    all: usize,
}

#[derive(Serialize)]
pub struct Scanned {
    found: Vec<Value>,
    left_out: Vec<Value>,
}

fn keep_picture(folder: &Path, bytes: &[u8]) -> Option<String> {
    let name = Sha256::digest(bytes).iter().take(16).fold(String::new(), |s, b| format!("{s}{b:02x}"));
    let file = folder.join(format!("{name}.jpg"));
    if !file.exists() {
        let small = crate::covers::shrink(bytes, 640)?;
        std::fs::create_dir_all(folder).ok()?;
        std::fs::write(file, small).ok()?;
    }
    Some(format!("own:{name}"))
}

pub fn pictures(app: &AppHandle) -> Option<PathBuf> {
    Some(folder(app).ok()?.join("own-covers"))
}

pub fn read_all(
    files: &[PathBuf],
    covers: &Path,
    tell: impl Fn(usize),
) -> (Vec<Value>, Vec<Value>) {
    let (mut found, mut left_out) = (Vec::with_capacity(files.len()), Vec::new());
    let mut known: HashMap<Vec<u8>, Option<String>> = HashMap::new();
    for (done, path) in files.iter().enumerate() {
        if done % 8 == 0 {
            tell(done);
        }
        match read::read(path) {
            Ok(mut song) => {
                let cover = song.picture.take().and_then(|picture| {
                    let key = Sha256::digest(&picture).to_vec();
                    known.entry(key).or_insert_with(|| keep_picture(covers, &picture)).clone()
                });
                let mut song = serde_json::to_value(song).unwrap_or_default();
                song["cover"] = cover.into();
                found.push(song);
            }
            Err(why) => left_out.push(json!({"path": path, "why": why})),
        }
    }
    (found, left_out)
}

#[tauri::command]
pub async fn own_scan(
    app: AppHandle,
    paths: Vec<PathBuf>,
    progress: Channel<Progress>,
) -> Answer<Scanned> {
    let covers = pictures(&app).ok_or("no folder")?;
    tauri::async_runtime::spawn_blocking(move || {
        let (good, bad) = read::collect(&paths);
        let mut left_out: Vec<Value> =
            bad.iter().map(|p| json!({"path": p, "why": read::Why::Kind})).collect();
        let (found, broken) = read_all(&good, &covers, |done| {
            let _ = progress.send(Progress { done, all: good.len() });
        });
        left_out.extend(broken);
        Scanned { found, left_out }
    })
    .await
    .map_err(words)
}

#[tauri::command]
pub async fn own_pick(app: AppHandle, folders: bool) -> Answer<Vec<PathBuf>> {
    let (tell, told) = tokio::sync::oneshot::channel();
    let dialog = app.dialog().file();
    let done = move |all: Option<Vec<tauri_plugin_dialog::FilePath>>| drop(tell.send(all));
    if folders {
        dialog.pick_folders(done);
    } else {
        dialog.add_filter("Music and videos", &read::PLAYS).pick_files(done);
    }
    let all = told.await.ok().flatten().unwrap_or_default();
    Ok(all.into_iter().filter_map(|p| p.into_path().ok()).collect())
}

#[tauri::command]
pub async fn own_picture(app: AppHandle) -> Answer<Option<String>> {
    let (tell, told) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("Pictures", &["jpg", "jpeg", "png", "webp"])
        .pick_file(move |file| drop(tell.send(file)));
    let Some(file) = told.await.ok().flatten().and_then(|f| f.into_path().ok()) else {
        return Ok(None);
    };
    let folder = pictures(&app).ok_or("no folder")?;
    let bytes = tokio::fs::read(file).await.map_err(words)?;
    tauri::async_runtime::spawn_blocking(move || keep_picture(&folder, &bytes))
        .await
        .map_err(words)?
        .map(Some)
        .ok_or_else(|| "no picture".into())
}

#[tauri::command]
pub fn own_show(app: AppHandle, own: Shared<'_, Own>, id: &str) -> Answer {
    let track = own.track(id).ok_or("unknown")?;
    app.opener().reveal_item_in_dir(track.path).map_err(words)
}
