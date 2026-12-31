use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};

use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter, State as Shared};
use tokio::sync::mpsc;
use zt_files::read;

type Answer<T = ()> = Result<T, String>;

const SILENCE: Duration = Duration::from_millis(1800);

#[derive(Default)]
pub struct Folders(Mutex<Option<RecommendedWatcher>>);

#[tauri::command]
pub fn folders_watch(app: AppHandle, folders: Shared<'_, Folders>, paths: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut now = folders.0.lock().expect("never poisoned");
    *now = None;
    if paths.is_empty() {
        return Vec::new();
    }
    let (tell, mut told) = mpsc::unbounded_channel::<PathBuf>();
    let mut left_out = Vec::new();
    let made = notify::recommended_watcher(move |news: notify::Result<notify::Event>| {
        let Ok(news) = news else { return };
        if matches!(news.kind, notify::EventKind::Access(_)) {
            return;
        }
        for path in news.paths {
            let _ = tell.send(path);
        }
    });
    let Ok(mut watcher) = made else { return paths };
    for path in &paths {
        if watcher.watch(path, RecursiveMode::Recursive).is_err() {
            left_out.push(path.clone());
        }
    }
    tauri::async_runtime::spawn(async move {
        while let Some(first) = told.recv().await {
            let mut touched = vec![first];
            while let Ok(Some(more)) = tokio::time::timeout(SILENCE, told.recv()).await {
                touched.push(more);
            }
            for folder in paths.iter().filter(|f| touched.iter().any(|t| t.starts_with(f))) {
                let _ = app.emit("folder", folder);
            }
        }
    });
    *now = Some(watcher);
    left_out
}

#[derive(Deserialize)]
pub struct Known {
    id: String,
    path: PathBuf,
    #[serde(default)]
    size: u64,
    #[serde(default)]
    changed: u64,
}

#[derive(Default, Serialize)]
pub struct Looked {
    found: Vec<Value>,
    gone: Vec<String>,
    all: usize,
}

fn compare(folder: &Path, known: &[Known]) -> (Vec<PathBuf>, Vec<String>, usize) {
    let (here, _) = read::collect(&[folder.to_path_buf()]);
    let old: HashMap<&Path, &Known> = known.iter().map(|k| (k.path.as_path(), k)).collect();
    let fresh = here
        .iter()
        .filter(|p| {
            old.get(p.as_path()).is_none_or(|k| k.size > 0 && read::stamp(p) != (k.size, k.changed))
        })
        .cloned()
        .collect();
    let gone = known.iter().filter(|k| !k.path.exists()).map(|k| k.id.clone()).collect();
    (fresh, gone, here.len())
}

#[tauri::command]
pub async fn folder_look(app: AppHandle, folder: PathBuf, known: Vec<Known>) -> Answer<Looked> {
    let covers = crate::own::pictures(&app).ok_or("no folder")?;
    tauri::async_runtime::spawn_blocking(move || {
        if !folder.is_dir() {
            return Err("missing".to_owned());
        }
        let (fresh, gone, all) = compare(&folder, &known);
        Ok(Looked { found: crate::own::read_all(&fresh, &covers, |_| {}).0, gone, all })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn own_loudness(path: PathBuf) -> Answer<Option<f64>> {
    tauri::async_runtime::spawn_blocking(move || zt_files::sound::loudness(&path))
        .await
        .map_err(|e| e.to_string())
}
