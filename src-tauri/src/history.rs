use std::{
    io::{BufRead, Write},
    path::PathBuf,
};

use serde_json::Value;
use tauri::{AppHandle, Manager};

fn file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("history.jsonl"))
}

#[tauri::command]
pub async fn history_read(app: AppHandle) -> Result<Vec<Value>, String> {
    let Ok(file) = std::fs::File::open(file(&app)?) else {
        return Ok(vec![]);
    };
    let lines = std::io::BufReader::new(file).lines().map_while(Result::ok);
    Ok(lines.filter_map(|l| serde_json::from_str(&l).ok()).collect())
}

#[tauri::command]
pub async fn history_add(app: AppHandle, play: Value) -> Result<(), String> {
    let file = file(&app)?;
    if let Some(folder) = file.parent() {
        std::fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    }
    let mut file =
        std::fs::OpenOptions::new().create(true).append(true).open(file).map_err(|e| e.to_string())?;
    writeln!(file, "{play}").map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn history_merge(app: AppHandle, plays: Vec<Value>) -> Result<usize, String> {
    let known = history_read(app.clone()).await?;
    let at = |p: &Value| p["at"].as_i64().unwrap_or(0);
    let there: std::collections::HashSet<i64> = known.iter().map(at).collect();
    let before = known.len();
    let mut all = known;
    all.extend(plays.into_iter().filter(|p| at(p) > 0 && p["song"]["id"].is_string() && !there.contains(&at(p))));
    let fresh = all.len() - before;
    all.sort_by_key(at);
    let file = file(&app)?;
    let text: String = all.iter().map(|p| format!("{p}\n")).collect();
    if let Some(folder) = file.parent() {
        std::fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    }
    let new = file.with_extension("jsonl.new");
    std::fs::write(&new, text).map_err(|e| e.to_string())?;
    std::fs::rename(new, file).map_err(|e| e.to_string())?;
    Ok(fresh)
}

#[tauri::command]
pub async fn history_forget(app: AppHandle) -> Result<(), String> {
    match std::fs::remove_file(file(&app)?) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}
