use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(tag = "command", rename_all = "snake_case", rename_all_fields = "snake_case")]
pub enum Command {
    GetState,
    GetQueue,
    Play {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        uri: Option<String>,
    },
    Pause,
    SkipNext,
    SkipPrev,
    Seek { position_ms: u64 },
    SetVolume { volume: u8 },
    SetShuffle { enabled: bool },
    SetRepeatContext { enabled: bool },
    SetRepeatTrack { enabled: bool },
    AddToQueue { uri: String },
    Activate,
}

impl Command {
    pub fn text(&self) -> String {
        let mut json = serde_json::to_value(self).expect("commands are plain data");
        json["type"] = "command".into();
        json.to_string()
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Event {
    AuthState { logged_in: bool },
    PlaybackState(Box<Playback>),
    TrackChanged { item: Entity },
    PlaybackChanged { status: Status },
    VolumeChanged { volume: f64 },
    PositionSync { position: Position },
    OptionsChanged { options: Options },
    DeviceChanged { is_active: bool },
    QueueChanged {
        #[serde(default)]
        previous: Vec<Queued>,
        #[serde(default)]
        upcoming: Vec<Queued>,
    },
    Error { message: String },
    #[serde(other)]
    Other,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    #[default]
    Idle,
    Playing,
    Paused,
    Buffering,
    #[serde(other)]
    Unknown,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all(deserialize = "snake_case", serialize = "lowercase"))]
pub enum Repeat {
    #[default]
    Off,
    #[serde(rename(serialize = "all"))]
    Context,
    #[serde(rename(serialize = "one"))]
    Track,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Playback {
    pub status: Status,
    pub item: Option<Entity>,
    pub position: Position,
    pub volume: f64,
    pub is_active: bool,
    pub options: Options,
    pub audio_quality: Option<Quality>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Quality {
    pub tier: String,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Position {
    pub position_ms: f64,
    pub timestamp_ms: f64,
    pub speed: f64,
}

#[derive(Clone, Copy, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Options {
    pub shuffle: bool,
    pub repeat: Repeat,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Queued {
    pub item: Entity,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Entity {
    pub uri: String,
    pub entity_type: String,
    pub decorations: Decorations,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Decorations {
    pub identity: Option<Identity>,
    pub visual_identity: Option<Visual>,
    pub parent: Option<Box<Nested>>,
    pub creators: Vec<Nested>,
    pub playback: Option<Length>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Identity {
    pub name: String,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Visual {
    pub cover: Vec<Cover>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Cover {
    pub url: String,
    pub size: String,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Nested {
    pub entity: Entity,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Length {
    pub duration_ms: f64,
    pub content_ratings: Vec<String>,
}

impl Entity {
    pub fn name(&self) -> String {
        self.decorations.identity.as_ref().map(|i| i.name.clone()).unwrap_or_default()
    }
    pub fn cover(&self) -> Option<String> {
        let own = self.decorations.visual_identity.iter().flat_map(|v| &v.cover);
        let rank = |c: &&Cover| match c.size.as_str() {
            "large" => 4,
            "xlarge" => 3,
            "default" => 2,
            _ => 1,
        };
        own.filter(|c| c.url.starts_with("https://"))
            .max_by_key(rank)
            .map(|c| c.url.clone())
            .or_else(|| self.decorations.parent.as_ref().and_then(|p| p.entity.cover()))
    }
}
