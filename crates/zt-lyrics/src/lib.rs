pub mod lrc;
pub mod lrclib;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Word {
    pub at: f64,
    pub text: String,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Line {
    pub at: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end: Option<f64>,
    pub text: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub words: Vec<Word>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Timing {
    #[default]
    None,
    Lines,
    Words,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Lyrics {
    pub source: String,
    pub timing: Timing,
    #[serde(default)]
    pub instrumental: bool,
    pub lines: Vec<Line>,
}

impl Lyrics {
    fn worth(&self) -> (bool, Timing) {
        (!self.lines.is_empty() || self.instrumental, self.timing)
    }
}

pub fn better(first: Option<Lyrics>, second: Option<Lyrics>) -> Option<Lyrics> {
    match (first, second) {
        (Some(a), Some(b)) if b.worth() > a.worth() => Some(b),
        (None, b) => b,
        (a, _) => a,
    }
    .filter(|l| l.worth().0)
}
