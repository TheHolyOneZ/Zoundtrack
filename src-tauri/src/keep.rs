use serde::{Deserialize, Serialize};
use serde_json::Value;

const SERVICE: &str = "eu.zsync.zoundtrack";
const NAME: &str = "spotify";

#[derive(Clone, Deserialize, Serialize)]
pub struct Kept {
    pub device: String,
    pub login: Value,
}

fn entry() -> Option<keyring::Entry> {
    if crate::trial() {
        return None;
    }
    keyring::Entry::new(SERVICE, NAME).ok()
}

pub fn load() -> Option<Kept> {
    #[cfg(debug_assertions)]
    if crate::trial() && std::env::var_os("ZT_LOGIN").is_some() {
        std::thread::sleep(std::time::Duration::from_millis(400));
        return Some(Kept { device: "test".into(), login: Value::from("test") });
    }
    serde_json::from_str(&entry()?.get_password().ok()?).ok()
}

pub fn save(kept: &Kept) -> bool {
    let text = serde_json::to_string(kept).unwrap_or_default();
    entry().is_some_and(|e| e.set_password(&text).is_ok())
}

pub fn forget() {
    if let Some(entry) = entry() {
        let _ = entry.delete_credential();
    }
}
