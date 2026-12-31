use std::{
    collections::HashMap,
    io::Read,
    net::{IpAddr, SocketAddr},
    path::{Component, Path, PathBuf},
    time::Duration,
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

type Answer<T = ()> = Result<T, String>;
fn words(e: impl ToString) -> String {
    e.to_string()
}

const MOST: u64 = 6 * 1024 * 1024;
const STORE: usize = 1024 * 1024;
const EDITOR: &str = r#"{
  "compilerOptions": {
    "checkJs": true,
    "strict": false,
    "target": "esnext",
    "module": "esnext",
    "moduleDetection": "force",
    "lib": ["esnext", "webworker"]
  }
}
"#;

fn folder(app: &AppHandle, name: &str) -> Answer<PathBuf> {
    let folder = app.path().app_local_data_dir().map_err(words)?.join(name);
    std::fs::create_dir_all(&folder).map_err(words)?;
    Ok(folder)
}

fn good_id(id: &str) -> Answer<&str> {
    let fine = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-';
    let ok = (2..=48).contains(&id.len()) && id.chars().all(fine) && !id.starts_with('-');
    ok.then_some(id).ok_or_else(|| "The id may only have small letters, numbers and dashes.".into())
}

fn write(file: &Path, text: &[u8]) -> Answer {
    let new = file.with_extension("new");
    std::fs::write(&new, text).and_then(|()| std::fs::rename(new, file)).map_err(words)
}

async fn pick(app: &AppHandle, name: &str, kinds: &[&str]) -> Option<PathBuf> {
    let (tell, told) = tokio::sync::oneshot::channel();
    app.dialog().file().add_filter(name, kinds).pick_file(move |file| drop(tell.send(file)));
    told.await.ok().flatten().and_then(|f| f.into_path().ok())
}

#[tauri::command]
pub async fn themes_read(app: AppHandle) -> Answer<Vec<Value>> {
    let mut all = vec![];
    for file in std::fs::read_dir(folder(&app, "themes")?).map_err(words)?.flatten() {
        let path = file.path();
        if path.extension().is_some_and(|e| e == "json")
            && let Ok(text) = std::fs::read(&path)
            && let Ok(theme) = serde_json::from_slice::<Value>(&text)
        {
            all.push(theme);
        }
    }
    all.sort_by_key(|t| t["name"].as_str().unwrap_or_default().to_lowercase());
    Ok(all)
}

#[tauri::command]
pub async fn theme_save(app: AppHandle, id: String, theme: Value) -> Answer {
    let file = folder(&app, "themes")?.join(format!("{}.json", good_id(&id)?));
    let text = serde_json::to_vec_pretty(&theme).map_err(words)?;
    if text.len() as u64 > MOST {
        return Err("The theme is too large. Take a smaller picture.".into());
    }
    write(&file, &text)
}

#[tauri::command]
pub async fn theme_delete(app: AppHandle, id: String) -> Answer {
    let file = folder(&app, "themes")?.join(format!("{}.json", good_id(&id)?));
    std::fs::remove_file(file).map_err(words)
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Manifest {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(default)]
    pub by: String,
    #[serde(default)]
    pub about: String,
    #[serde(default)]
    pub home: String,
    #[serde(default)]
    pub may: Vec<String>,
}

const MAY: [&str; 5] = ["control", "library", "look", "lyrics", "spectrum"];

fn host_of(wish: &str) -> Option<&str> {
    let host = wish.strip_prefix("internet:")?;
    let fine = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit() || ".-".contains(c);
    (host.contains('.') && !host.starts_with('.') && host.chars().all(fine)).then_some(host)
}

fn check(manifest: &Manifest) -> Answer {
    good_id(&manifest.id)?;
    if manifest.name.trim().is_empty() || manifest.name.len() > 60 {
        return Err("The extension needs a name with at most 60 letters.".into());
    }
    match manifest.may.iter().find(|w| !MAY.contains(&w.as_str()) && host_of(w).is_none()) {
        Some(wish) => Err(format!("Zoundtrack does not know the permission “{wish}”.")),
        None => Ok(()),
    }
}

#[derive(Clone, Default, Deserialize, Serialize)]
struct Decided {
    on: bool,
    code: String,
    may: Vec<String>,
}

#[derive(Serialize)]
pub struct Extension {
    #[serde(flatten)]
    manifest: Manifest,
    on: bool,
    allowed: bool,
    code: String,
}

type Decisions = HashMap<String, Decided>;

fn decisions(app: &AppHandle) -> Answer<(PathBuf, Decisions)> {
    let file = folder(app, "extensions")?.join("decided.json");
    let all = std::fs::read(&file).ok().and_then(|t| serde_json::from_slice(&t).ok());
    Ok((file, all.unwrap_or_default()))
}

fn load(place: &Path) -> Answer<(Manifest, String)> {
    let text = std::fs::read(place.join("extension.json"))
        .map_err(|_| "extension.json is missing.".to_owned())?;
    let manifest: Manifest =
        serde_json::from_slice(&text).map_err(|e| format!("extension.json has a mistake: {e}"))?;
    check(&manifest)?;
    let code = std::fs::read_to_string(place.join("main.js"))
        .map_err(|_| "main.js is missing.".to_owned())?;
    Ok((manifest, code))
}

fn sign(code: &str) -> String {
    Sha256::digest(code).iter().take(12).fold(String::new(), |s, b| format!("{s}{b:02x}"))
}

fn allowed(manifest: &Manifest, code: &str, decided: Option<&Decided>) -> bool {
    decided.is_some_and(|d| d.code == sign(code) && d.may == manifest.may)
}

#[tauri::command]
pub async fn extensions_read(app: AppHandle) -> Answer<Vec<Extension>> {
    let (_, decided) = decisions(&app)?;
    let mut all = vec![];
    for place in std::fs::read_dir(folder(&app, "extensions")?).map_err(words)?.flatten() {
        let Ok((manifest, code)) = load(&place.path()) else { continue };
        if place.file_name().to_str() != Some(&manifest.id) {
            continue;
        }
        let decision = decided.get(&manifest.id);
        let allowed = allowed(&manifest, &code, decision);
        let on = allowed && decision.is_some_and(|d| d.on);
        all.push(Extension { manifest, on, allowed, code: sign(&code) });
    }
    all.sort_by_key(|e| e.manifest.name.to_lowercase());
    Ok(all)
}

#[tauri::command]
pub async fn extension_code(app: AppHandle, id: String) -> Answer<String> {
    let (manifest, code) = load(&folder(&app, "extensions")?.join(good_id(&id)?))?;
    let (_, decided) = decisions(&app)?;
    let decision = decided.get(&id);
    if !allowed(&manifest, &code, decision) || !decision.is_some_and(|d| d.on) {
        return Err("not allowed".into());
    }
    Ok(code)
}

#[tauri::command]
pub async fn extension_decide(app: AppHandle, id: String, on: bool, code: String) -> Answer {
    let (manifest, now) = load(&folder(&app, "extensions")?.join(good_id(&id)?))?;
    if sign(&now) != code {
        return Err("The extension changed in the meantime. Look at it again.".into());
    }
    let (file, mut decided) = decisions(&app)?;
    decided.insert(id, Decided { on, code, may: manifest.may });
    write(&file, &serde_json::to_vec_pretty(&decided).map_err(words)?)
}

fn collect(from: &Path) -> Answer<Vec<(PathBuf, Vec<u8>)>> {
    let mut files: Vec<(PathBuf, Vec<u8>)> = vec![];
    let mut size = 0;
    let mut take = |path: PathBuf, from: &mut dyn Read| -> Answer {
        let harmless = path.components().all(|c| matches!(c, Component::Normal(_)));
        if !harmless || files.len() >= 200 {
            return Err("This is not an extension.".into());
        }
        let mut bytes = vec![];
        from.take(MOST + 1).read_to_end(&mut bytes).map_err(words)?;
        size += bytes.len() as u64;
        if size > MOST {
            return Err("Extensions can have 6 MB at most.".into());
        }
        files.push((path, bytes));
        Ok(())
    };
    if from.is_dir() {
        for file in std::fs::read_dir(from).map_err(words)?.flatten() {
            if file.file_type().is_ok_and(|t| t.is_file()) {
                let mut open = std::fs::File::open(file.path()).map_err(words)?;
                take(file.file_name().into(), &mut open)?;
            }
        }
    } else {
        let file = std::fs::File::open(from).map_err(words)?;
        let mut zip = zip::ZipArchive::new(file).map_err(|_| "This is not an extension.".to_owned())?;
        for i in 0..zip.len() {
            let mut file = zip.by_index(i).map_err(words)?;
            if file.is_file() {
                let name = file.enclosed_name().ok_or("This is not an extension.")?;
                take(name, &mut file)?;
            }
        }
        let first = files.first().and_then(|(p, _)| Some(p.components().next()?.as_os_str().to_owned()));
        if let Some(first) = first
            && files.iter().all(|(p, _)| p.components().count() > 1 && p.starts_with(&first))
        {
            for (path, _) in &mut files {
                *path = path.strip_prefix(&first).map_err(words)?.to_owned();
            }
        }
    }
    Ok(files)
}

fn install(all: &Path, from: &Path) -> Answer<String> {
    let files = collect(from)?;
    let new = all.join(".new");
    let _ = std::fs::remove_dir_all(&new);
    for (path, bytes) in files {
        let target = new.join(path);
        std::fs::create_dir_all(target.parent().ok_or("no folder")?).map_err(words)?;
        std::fs::write(target, bytes).map_err(words)?;
    }
    let done = load(&new).and_then(|(manifest, _)| {
        let place = all.join(&manifest.id);
        if place.exists() {
            std::fs::remove_dir_all(&place).map_err(words)?;
        }
        std::fs::rename(&new, place).map_err(words)?;
        Ok(manifest.id)
    });
    let _ = std::fs::remove_dir_all(&new);
    done
}

pub fn place_of(app: &AppHandle, id: &str) -> Answer<PathBuf> {
    let place = folder(app, "extensions")?.join(good_id(id)?);
    if place.is_dir() { Ok(place) } else { Err("This extension is not there.".into()) }
}
pub fn put_in(app: &AppHandle, file: &Path) -> Answer<String> {
    install(&folder(app, "extensions")?, file)
}

#[tauri::command]
pub async fn extension_add(app: AppHandle, path: Option<PathBuf>) -> Answer<Option<String>> {
    let path = match path {
        Some(path) => path,
        None => match pick(&app, "Zoundtrack extension", &["zext", "zip"]).await {
            Some(path) => path,
            None => return Ok(None),
        },
    };
    install(&folder(&app, "extensions")?, &path).map(Some)
}

#[tauri::command]
pub async fn extension_write(app: AppHandle, manifest: Manifest, code: String) -> Answer<String> {
    check(&manifest)?;
    let place = folder(&app, "extensions")?.join(&manifest.id);
    if place.exists() {
        return Err("An extension with this id is already there.".into());
    }
    std::fs::create_dir_all(&place).map_err(words)?;
    let text = serde_json::to_vec_pretty(&manifest).map_err(words)?;
    std::fs::write(place.join("extension.json"), text).map_err(words)?;
    std::fs::write(place.join("main.js"), code).map_err(words)?;
    std::fs::write(place.join("zoundtrack.d.ts"), include_str!("../../examples/extensions/zoundtrack.d.ts")).map_err(words)?;
    std::fs::write(place.join("jsconfig.json"), EDITOR).map_err(words)?;
    Ok(manifest.id)
}

#[tauri::command]
pub async fn extension_remove(app: AppHandle, id: String) -> Answer {
    let all = folder(&app, "extensions")?;
    std::fs::remove_dir_all(all.join(good_id(&id)?)).map_err(words)?;
    let _ = std::fs::remove_file(folder(&app, "extension-data")?.join(format!("{id}.json")));
    let (file, mut decided) = decisions(&app)?;
    decided.remove(&id);
    write(&file, &serde_json::to_vec_pretty(&decided).map_err(words)?)
}

#[tauri::command]
pub async fn extension_folder(app: AppHandle, id: Option<String>) -> Answer {
    let mut place = folder(&app, "extensions")?;
    if let Some(id) = id {
        place = place.join(good_id(&id)?);
    }
    app.opener().open_path(place.to_string_lossy(), None::<&str>).map_err(words)
}

#[tauri::command]
pub async fn extension_data(app: AppHandle, id: String, keep: Option<Value>) -> Answer<Value> {
    let file = folder(&app, "extension-data")?.join(format!("{}.json", good_id(&id)?));
    if let Some(keep) = keep {
        let text = serde_json::to_vec(&keep).map_err(words)?;
        if text.len() > STORE {
            return Err("An extension can keep 1 MB at most.".into());
        }
        write(&file, &text)?;
        return Ok(keep);
    }
    Ok(std::fs::read(file).ok().and_then(|t| serde_json::from_slice(&t).ok()).unwrap_or(json!({})))
}

#[derive(Deserialize)]
pub struct Letter {
    address: String,
    #[serde(default)]
    method: String,
    #[serde(default)]
    headers: HashMap<String, String>,
    #[serde(default)]
    body: Option<String>,
}

fn public(ip: IpAddr) -> bool {
    match ip.to_canonical() {
        IpAddr::V4(ip) => {
            let [a, b, ..] = ip.octets();
            !(ip.is_private()
                || ip.is_loopback()
                || ip.is_link_local()
                || ip.is_unspecified()
                || ip.is_multicast()
                || ip.is_broadcast()
                || a == 0
                || (a == 100 && (64..128).contains(&b)))
        }
        IpAddr::V6(ip) => {
            let first = ip.segments()[0];
            !(ip.is_loopback()
                || ip.is_unspecified()
                || ip.is_multicast()
                || first & 0xfe00 == 0xfc00
                || first & 0xffc0 == 0xfe80)
        }
    }
}

fn may_visit(address: &str, may: &[String]) -> Answer<url::Url> {
    let url = url::Url::parse(address).map_err(|_| "This is not an address.".to_owned())?;
    let host = url.host_str().unwrap_or_default().to_owned();
    if url.scheme() != "https" || url.port().is_some() || !url.username().is_empty() {
        return Err("Only plain https addresses work.".into());
    }
    if !may.iter().filter_map(|w| host_of(w)).any(|allowed| allowed == host) {
        return Err(format!("The extension may not visit {host}."));
    }
    Ok(url)
}

#[tauri::command]
pub async fn extension_fetch(app: AppHandle, id: String, letter: Letter) -> Answer<Value> {
    let (_, decided) = decisions(&app)?;
    let decision = decided.get(good_id(&id)?).filter(|d| d.on).ok_or("not allowed")?;
    let url = may_visit(&letter.address, &decision.may)?;
    let host = url.host_str().unwrap_or_default().to_owned();
    let found = tokio::net::lookup_host((host.as_str(), 443)).await.map_err(|_| "offline")?;
    let found: Vec<SocketAddr> = found.filter(|a| public(a.ip())).collect();
    if found.is_empty() {
        return Err("offline".into());
    }
    let client = reqwest::Client::builder()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .resolve_to_addrs(&host, &found)
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(25))
        .user_agent("Zoundtrack-extension")
        .build()
        .map_err(words)?;
    let method = match letter.method.to_uppercase().as_str() {
        "" | "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        "PUT" => reqwest::Method::PUT,
        "DELETE" => reqwest::Method::DELETE,
        _ => return Err("This method does not work here.".into()),
    };
    let mut request = client.request(method, url);
    for (name, value) in &letter.headers {
        if !["host", "cookie", "content-length", "connection"].contains(&name.to_lowercase().as_str()) {
            request = request.header(name, value);
        }
    }
    if let Some(body) = letter.body {
        request = request.body(body);
    }
    let mut answer = request.send().await.map_err(|_| "offline")?;
    let status = answer.status().as_u16();
    let kind = answer.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or_default().to_owned();
    let mut bytes = vec![];
    while let Some(part) = answer.chunk().await.map_err(|_| "offline")? {
        bytes.extend_from_slice(&part);
        if bytes.len() as u64 > MOST {
            return Err("The answer is too large.".into());
        }
    }
    Ok(json!({"status": status, "kind": kind, "text": String::from_utf8_lossy(&bytes)}))
}
