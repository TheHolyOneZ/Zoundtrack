use serde::Deserialize;

use crate::{Line, Word};

pub fn lines(text: &str) -> Vec<Line> {
    let mut out = Vec::new();
    for raw in text.lines() {
        let mut rest = raw.trim();
        let mut times = Vec::new();
        while let Some((time, after)) = rest.strip_prefix('[').and_then(|r| r.split_once(']')) {
            match seconds(time) {
                Some(at) => times.push(at),
                None => break,
            }
            rest = after.trim_start();
        }
        out.extend(times.into_iter().map(|at| Line { at, text: rest.trim().into(), ..Default::default() }));
    }
    out.sort_by(|a, b| a.at.total_cmp(&b.at));
    out
}

fn seconds(time: &str) -> Option<f64> {
    let (minutes, rest) = time.split_once(':')?;
    let minutes: f64 = minutes.trim().parse().ok()?;
    let rest: f64 = rest.trim().replace(':', ".").parse().ok()?;
    (minutes >= 0.0 && rest >= 0.0).then_some(minutes * 60.0 + rest)
}

#[derive(Deserialize)]
struct File {
    #[serde(default)]
    lines: Vec<FileLine>,
}

#[derive(Deserialize)]
struct FileLine {
    #[serde(default)]
    text: String,
    start_ms: Option<f64>,
    end_ms: Option<f64>,
    #[serde(default)]
    words: Vec<FileWord>,
}

#[derive(Deserialize)]
struct FileWord {
    text: String,
    start_ms: f64,
}

pub fn words(file: &str) -> Vec<Line> {
    let Ok(file) = serde_yaml_ng::from_str::<File>(file) else {
        return vec![];
    };
    if !file.lines.iter().any(|l| l.words.len() > 1) {
        return vec![];
    }
    let mut lines: Vec<Line> = file
        .lines
        .into_iter()
        .filter_map(|l| {
            let mut words: Vec<Word> =
                l.words.into_iter().map(|w| Word { at: w.start_ms / 1000.0, text: w.text }).collect();
            words.sort_by(|a, b| a.at.total_cmp(&b.at));
            Some(Line {
                at: l.start_ms? / 1000.0,
                end: l.end_ms.map(|e| e / 1000.0),
                text: l.text.trim().into(),
                words,
            })
        })
        .collect();
    lines.sort_by(|a, b| a.at.total_cmp(&b.at));
    lines
}

pub fn plain(text: &str) -> Vec<Line> {
    text.lines().map(|l| Line { text: l.trim().into(), ..Default::default() }).collect()
}
