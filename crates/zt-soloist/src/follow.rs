use crate::protocol::Command;

const EARLY: f64 = 12.0;

#[derive(Debug, Default)]
pub struct Follow {
    next: Option<String>,
    handed: Option<String>,
    stale: Vec<String>,
}

impl Follow {
    pub fn want(&mut self, next: Option<String>) {
        if self.handed.is_some() && self.handed != next {
            self.stale.extend(self.handed.take());
        }
        self.next = next;
    }

    pub fn play(&mut self, song: &str) -> Command {
        self.stale.extend(self.handed.take());
        self.next = None;
        self.stale.retain(|s| s != song);
        Command::Play { uri: Some(song.to_owned()) }
    }

    pub fn skip_to(&mut self, song: &str) -> Command {
        if self.handed.as_deref() == Some(song) && self.stale.is_empty() {
            Command::SkipNext
        } else {
            self.play(song)
        }
    }

    pub fn tick(&mut self, left: f64) -> Option<Command> {
        if left > EARLY || self.handed.is_some() {
            return None;
        }
        let next = self.next.clone()?;
        self.handed = Some(next.clone());
        Some(Command::AddToQueue { uri: next })
    }

    pub fn started(&mut self, song: &str) -> Option<Command> {
        if self.handed.as_deref() == Some(song) {
            self.handed = None;
            self.next = None;
            return None;
        }
        let at = self.stale.iter().position(|s| s == song)?;
        self.stale.remove(at);
        Some(Command::SkipNext)
    }
}
