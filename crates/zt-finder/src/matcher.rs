use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

use crate::{Answer, Finder, Song};

const OTHER: [&str; 24] = [
    "live", "remix", "sped", "slowed", "nightcore", "karaoke", "cover", "instrumental", "acoustic",
    "acapella", "reverb", "8d", "boosted", "demo", "mashup", "tutorial", "reaction", "loop", "hour",
    "orchestral", "piano", "extended", "concert", "parody",
];
const NOISE: [&str; 34] = [
    "official", "video", "audio", "lyric", "lyrics", "hd", "hq", "4k", "prod", "by", "feat", "ft",
    "featuring", "with", "the", "a", "and", "mv", "visualizer", "visualiser", "remaster",
    "remastered", "version", "album", "single", "original", "explicit", "clean", "music", "full",
    "free", "download", "out", "now",
];
pub const SURE: f64 = 0.84;
const FITS: f64 = 0.62;

fn words(text: &str) -> Vec<String> {
    let plain: String = text
        .replace(['’', '\'', '`'], "")
        .nfkd()
        .filter(|c| !is_combining_mark(*c))
        .flat_map(char::to_lowercase)
        .collect();
    let plain = plain.replace('ß', "ss").replace('$', "s").replace('&', " ");
    plain.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).map(str::to_owned).collect()
}

pub fn short(title: &str) -> String {
    let extra = |part: &str| {
        let list = words(part);
        list.iter().any(|w| {
            matches!(w.as_str(), "feat" | "ft" | "featuring" | "with" | "remaster" | "remastered" | "prod")
                || matches!(w.as_str(), "version" | "mono" | "stereo" | "deluxe" | "bonus" | "from")
        })
    };
    let mut out = title.to_owned();
    for (open, close) in [('(', ')'), ('[', ']')] {
        let mut from = 0;
        while let Some(start) = out[from..].find(open).map(|i| i + from) {
            let Some(end) = out[start..].find(close).map(|i| i + start) else { break };
            if extra(&out[start..end]) {
                out.replace_range(start..=end, "");
            } else {
                from = end;
            }
        }
    }
    if let Some((front, back)) = out.rsplit_once(" - ")
        && extra(back)
    {
        out = front.to_owned();
    }
    let lower = out.to_lowercase();
    if let Some(at) = [" feat.", " ft.", " feat ", " ft "].iter().filter_map(|f| lower.find(f)).min()
        && out.is_char_boundary(at)
    {
        out.truncate(at);
    }
    let out = out.split_whitespace().collect::<Vec<_>>().join(" ");
    if out.is_empty() { title.to_owned() } else { out }
}

fn length(wanted: f64, found: f64) -> f64 {
    if wanted <= 0.0 || found <= 0.0 {
        return 0.8;
    }
    match (wanted - found).abs() {
        d if d <= 2.5 => 1.0,
        d if d <= 5.0 => 0.92,
        d if d <= 10.0 => 0.74,
        d if d <= 20.0 => 0.4,
        d if d <= 40.0 => 0.12,
        _ => 0.0,
    }
}

pub fn score(wanted: &Song, found: &Song) -> f64 {
    if let (Some(a), Some(b)) = (&wanted.isrc, &found.isrc)
        && a.eq_ignore_ascii_case(b)
    {
        return 1.0;
    }
    let title = words(&short(&wanted.title));
    let other = words(&short(&found.title));
    let whole: HashSet<String> = words(&found.title).into_iter().collect();
    let asked: HashSet<String> = words(&wanted.title).into_iter().collect();
    let mut by: HashSet<String> = found.artists.iter().flat_map(|a| words(a)).collect();
    by.extend(whole.iter().cloned());

    let main = wanted.artists.first().map(|a| words(a)).unwrap_or_default();
    let run: String = found.artists.join("").chars().filter(|c| c.is_alphanumeric()).collect();
    let artist = if main.is_empty() {
        0.7
    } else if run.to_lowercase().contains(&main.concat()) {
        1.0
    } else {
        main.iter().filter(|w| by.contains(*w)).count() as f64 / main.len() as f64
    };

    let there = title.iter().filter(|w| whole.contains(*w)).count() as f64;
    let same = title.concat() == other.concat();
    let share = if same { 1.0 } else { there / title.len().max(1) as f64 };
    let names: HashSet<String> = wanted.artists.iter().flat_map(|a| words(a)).collect();
    let too_much = other
        .iter()
        .filter(|w| !asked.contains(*w) && !names.contains(*w) && !NOISE.contains(&w.as_str()))
        .filter(|w| !found.artists.iter().any(|a| words(a).contains(w)))
        .count() as f64;
    let share = (share - (too_much * 0.07).min(0.35)).max(0.0);
    if share < 0.5 || artist < 0.34 {
        return 0.0;
    }

    let marks = |set: &HashSet<String>| -> HashSet<&str> {
        OTHER.into_iter().filter(|m| set.contains(*m)).collect()
    };
    let (theirs, ours) = (marks(&whole), marks(&asked));
    let wrong = theirs.symmetric_difference(&ours).count() as f64;
    let sum = share * 0.44 + artist * 0.3 + length(wanted.seconds, found.seconds) * 0.26;
    (sum - (wrong * 0.3).min(0.6)).clamp(0.0, 0.99)
}

pub fn best(wanted: &Song, found: Vec<Song>) -> Vec<(f64, Song)> {
    let mut all: Vec<_> = found.into_iter().map(|s| (score(wanted, &s), s)).collect();
    all.retain(|(n, _)| *n >= FITS);
    all.sort_by(|a, b| b.0.total_cmp(&a.0));
    all
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Place {
    Youtube,
    Soundcloud,
}

#[derive(Debug, Clone, Serialize)]
pub struct Match {
    pub score: f64,
    pub song: Song,
}

impl Finder {
    pub async fn search(&self, place: Place, text: &str) -> Answer<Vec<Song>> {
        match place {
            Place::Youtube => self.youtube_songs(text).await,
            Place::Soundcloud => self.soundcloud_songs(text).await,
        }
    }

    pub async fn find(&self, wanted: &Song, order: &[Place]) -> Answer<Vec<Match>> {
        let artist = wanted.artists.first().map_or("", String::as_str);
        let text = format!("{artist} {}", short(&wanted.title)).trim().to_owned();
        let mut all: Vec<Match> = Vec::new();
        let mut trouble = None;
        let mut keep = |found: Answer<Vec<Song>>| -> bool {
            match found {
                Ok(found) => all.extend(best(wanted, found).into_iter().map(|(score, song)| Match { score, song })),
                Err(why) => trouble = Some(why),
            }
            all.iter().any(|m| m.score >= SURE)
        };
        for place in order {
            if keep(self.search(*place, &text).await) {
                break;
            }
            if *place == Place::Youtube && keep(self.youtube_videos(&text).await) {
                break;
            }
        }
        if let (true, Some(why)) = (all.is_empty(), trouble) {
            return Err(why);
        }
        all.sort_by(|a, b| b.score.total_cmp(&a.score));
        let mut seen = HashSet::new();
        all.retain(|m| seen.insert(m.song.id.clone()));
        all.truncate(8);
        Ok(all)
    }
}
