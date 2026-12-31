use std::{collections::HashMap, path::Path, sync::Mutex};

use anyhow::Result;
use rusqlite::{Connection, params};

use crate::model::Song;

pub struct Cache(Mutex<Connection>);

impl Cache {
    pub fn open(file: &Path) -> Result<Self> {
        if let Some(folder) = file.parent() {
            std::fs::create_dir_all(folder)?;
        }
        Self::prepare(Connection::open(file)?)
    }

    pub fn in_memory() -> Result<Self> {
        Self::prepare(Connection::open_in_memory()?)
    }

    fn prepare(db: Connection) -> Result<Self> {
        db.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             CREATE TABLE IF NOT EXISTS songs (id TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;
             CREATE TABLE IF NOT EXISTS pages (key TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;",
        )?;
        Ok(Self(Mutex::new(db)))
    }

    pub fn songs<'a>(&self, ids: impl IntoIterator<Item = &'a str>) -> Result<HashMap<String, Song>> {
        let db = self.0.lock().expect("never poisoned");
        let mut ask = db.prepare_cached("SELECT data FROM songs WHERE id = ?1")?;
        let mut found = HashMap::new();
        for id in ids {
            let data: Option<String> = ask.query_row([id], |row| row.get(0)).ok();
            if let Some(song) = data.and_then(|d| serde_json::from_str(&d).ok()) {
                found.insert(id.to_owned(), song);
            }
        }
        Ok(found)
    }

    pub fn keep_songs<'a>(&self, songs: impl IntoIterator<Item = (&'a String, &'a Song)>) -> Result<()> {
        let mut db = self.0.lock().expect("never poisoned");
        let all = db.transaction()?;
        {
            let mut put = all.prepare_cached("INSERT OR REPLACE INTO songs VALUES (?1, ?2)")?;
            for (id, song) in songs {
                put.execute(params![id, serde_json::to_string(song)?])?;
            }
        }
        all.commit()?;
        Ok(())
    }

    pub fn page(&self, key: &str) -> Option<String> {
        let db = self.0.lock().expect("never poisoned");
        db.query_row("SELECT data FROM pages WHERE key = ?1", [key], |row| row.get(0)).ok()
    }

    pub fn keep_page(&self, key: &str, data: &str) -> Result<bool> {
        if self.page(key).as_deref() == Some(data) {
            return Ok(false);
        }
        let db = self.0.lock().expect("never poisoned");
        db.execute("INSERT OR REPLACE INTO pages VALUES (?1, ?2)", params![key, data])?;
        Ok(true)
    }

    pub fn forget(&self) -> Result<()> {
        let db = self.0.lock().expect("never poisoned");
        db.execute_batch("DELETE FROM songs; DELETE FROM pages; VACUUM;")?;
        Ok(())
    }
}
