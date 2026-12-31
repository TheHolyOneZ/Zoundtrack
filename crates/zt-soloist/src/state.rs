use serde::Serialize;

use crate::protocol::{Entity, Event, Position, Repeat, Status};

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", tag = "is", content = "why")]
pub enum Phase {
    Impossible,
    #[default]
    NotInstalled,
    NoKey,
    Starting,
    Pairing,
    Ready,
    Expired,
    Failed(String),
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Named {
    pub id: String,
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Song {
    pub id: String,
    pub title: String,
    pub artists: Vec<Named>,
    pub album: Named,
    pub cover: Option<String>,
    pub seconds: f64,
    pub explicit: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct State {
    pub phase: Phase,
    pub device: String,
    pub days_left: Option<u32>,
    pub song: Option<Song>,
    pub playing: bool,
    pub buffering: bool,
    pub position: f64,
    pub since: f64,
    pub volume: f64,
    pub shuffle: bool,
    pub repeat: Repeat,
    pub previous: Vec<Song>,
    pub upcoming: Vec<Song>,
    pub quality: Option<String>,
    pub here: bool,
}

fn song(item: &Entity) -> Option<Song> {
    if item.uri.is_empty() {
        return None;
    }
    let d = &item.decorations;
    let album = d.parent.as_ref().map(|p| &p.entity);
    let length = d.playback.as_ref();
    Some(Song {
        id: item.uri.clone(),
        title: item.name(),
        artists: d
            .creators
            .iter()
            .map(|c| Named { id: c.entity.uri.clone(), name: c.entity.name() })
            .filter(|a| !a.name.is_empty())
            .collect(),
        album: Named {
            id: album.map(|a| a.uri.clone()).unwrap_or_default(),
            name: album.map(|a| a.name()).unwrap_or_default(),
        },
        cover: item.cover(),
        seconds: length.map(|l| l.duration_ms / 1000.0).unwrap_or_default(),
        explicit: length.is_some_and(|l| l.content_ratings.iter().any(|r| r == "explicit")),
    })
}

impl State {
    fn place(&mut self, at: Position) {
        self.position = at.position_ms / 1000.0;
        self.since = at.timestamp_ms;
    }

    fn status(&mut self, status: Status) {
        self.playing = matches!(status, Status::Playing | Status::Buffering);
        self.buffering = status == Status::Buffering;
    }

    pub fn take(&mut self, event: Event) -> bool {
        let before = self.clone();
        match event {
            Event::AuthState { logged_in } => {
                self.phase = if logged_in { Phase::Ready } else { Phase::Pairing };
                if !logged_in {
                    *self = State {
                        phase: Phase::Pairing,
                        device: std::mem::take(&mut self.device),
                        days_left: self.days_left,
                        ..Default::default()
                    };
                }
            }
            Event::PlaybackState(p) => {
                self.status(p.status);
                self.place(p.position);
                self.volume = p.volume / 100.0;
                self.shuffle = p.options.shuffle;
                self.repeat = p.options.repeat;
                self.here = p.is_active;
                self.quality = p.audio_quality.map(|q| q.tier).filter(|t| t != "unknown");
                self.song = p.item.as_ref().and_then(song);
            }
            Event::TrackChanged { item } => self.song = song(&item),
            Event::PlaybackChanged { status } => self.status(status),
            Event::VolumeChanged { volume } => self.volume = volume / 100.0,
            Event::PositionSync { position } => self.place(position),
            Event::OptionsChanged { options } => {
                self.shuffle = options.shuffle;
                self.repeat = options.repeat;
            }
            Event::DeviceChanged { is_active } => self.here = is_active,
            Event::QueueChanged { previous, upcoming } => {
                self.previous = previous.iter().rev().filter_map(|q| song(&q.item)).collect();
                self.upcoming = upcoming.iter().filter_map(|q| song(&q.item)).collect();
            }
            Event::Error { message } => log::warn!("Soloist: {message}"),
            Event::Other => {}
        }
        *self != before
    }
}
