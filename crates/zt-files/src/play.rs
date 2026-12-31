use std::{
    io::Write,
    path::PathBuf,
    process::Stdio,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc::{RecvTimeoutError, channel},
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use rodio::{OutputStream, OutputStreamBuilder, Sink};
use serde::{Deserialize, Serialize};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, Command},
};
use zt_soloist::{
    equalizer::Settings,
    spectrum::{Analyser, PER_SECOND, WINDOW},
};

use crate::{
    sound::Sound,
    tone::{Shared, Toned},
};

pub const ARGUMENT: &str = "--play";
const EARLY: f64 = 4.0;
const SOFT: f32 = 0.18;

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Track {
    pub id: String,
    pub path: PathBuf,
    pub seconds: f64,
    #[serde(default)]
    pub gain: f64,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Order {
    Play { track: Track, at: f64 },
    Next(Option<Track>),
    Pause,
    Resume,
    Seek(f64),
    Volume(f64),
    Fade(f64),
    Speed(f64),
    Level(bool),
    Tone(Option<Settings>),
    Look(bool),
    Stop,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Trouble {
    Missing,
    Unreadable,
    NoOutput,
}

#[derive(Deserialize, Serialize)]
struct Picture {
    bars: Vec<u8>,
}

pub enum News {
    Said(Said),
    Bars(Vec<u8>),
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub struct Said {
    pub id: String,
    pub playing: bool,
    pub position: f64,
    pub since: f64,
    #[serde(default)]
    pub ended: bool,
    #[serde(default)]
    pub trouble: Option<Trouble>,
}

struct Player {
    stream: Option<OutputStream>,
    sink: Option<Sink>,
    now: Option<Track>,
    next: Option<Track>,
    ready: Option<Track>,
    volume: f32,
    fade: f64,
    speed: f32,
    level: bool,
    leaving: Vec<(Sink, f32, Instant)>,
    coming: Option<Instant>,
    soft: Option<(Instant, bool)>,
    tone: Arc<Shared>,
    looking: Arc<AtomicBool>,
}

fn draw(tone: &Shared, looking: &AtomicBool) {
    let mut analyser = Analyser::default();
    let mut rate = 48_000;
    let mut window = vec![0.0; WINDOW];
    while looking.load(Ordering::Relaxed) {
        std::thread::sleep(Duration::from_millis(1000 / PER_SECOND as u64));
        match tone.take() {
            Some(heard) => {
                if heard.rate != rate {
                    rate = heard.rate;
                    analyser = Analyser::new(rate as usize);
                }
                window.extend(heard.samples);
                window.drain(..window.len() - WINDOW);
            }
            None => window.iter_mut().for_each(|v| *v *= 0.5),
        }
        put(&Picture { bars: analyser.bars(&window).to_vec() });
    }
}

fn put(line: &impl Serialize) {
    let mut out = std::io::stdout().lock();
    let _ = serde_json::to_writer(&mut out, line);
    let _ = out.write_all(b"\n").and_then(|()| out.flush());
}

fn source(track: &Track) -> Result<Sound, Trouble> {
    Sound::open(&track.path)
}

fn curve(part: f32, leaving: bool) -> f32 {
    let part = part.clamp(0.0, 1.0) * std::f32::consts::FRAC_PI_2;
    if leaving { part.cos() } else { part.sin() }
}

impl Player {
    fn say(&self, track: &Track, ended: bool, trouble: Option<Trouble>) {
        let sink = self.sink.as_ref().filter(|_| trouble.is_none() && !ended);
        let said = Said {
            id: track.id.clone(),
            playing: sink.is_some_and(|s| !s.is_paused()) && !self.pausing(),
            position: sink.map_or(0.0, |s| s.get_pos().as_secs_f64()),
            since: SystemTime::now().duration_since(UNIX_EPOCH).map_or(0.0, |d| d.as_secs_f64() * 1000.0),
            ended,
            trouble,
        };
        put(&said);
    }

    fn say_now(&self) {
        if let Some(track) = &self.now {
            self.say(track, false, None);
        }
    }

    fn pausing(&self) -> bool {
        self.soft.is_some_and(|(_, away)| away)
    }

    fn loud(&self, track: &Track) -> f32 {
        let gain = if self.level { track.gain } else { 0.0 };
        self.volume * 10f32.powf(gain as f32 / 20.0)
    }

    fn play(&mut self, track: Track, at: f64) {
        self.ready = None;
        self.coming = None;
        self.soft = None;
        if let Some(old) = self.sink.take() {
            old.stop();
        }
        self.leaving.clear();
        self.now = None;
        let begun = source(&track).and_then(|sound| {
            if self.stream.is_none() {
                let mut stream =
                    OutputStreamBuilder::open_default_stream().map_err(|_| Trouble::NoOutput)?;
                stream.log_on_drop(false);
                self.stream = Some(stream);
            }
            let sink = Sink::connect_new(self.stream.as_ref().ok_or(Trouble::NoOutput)?.mixer());
            sink.set_volume(self.loud(&track));
            sink.set_speed(self.speed);
            sink.append(Toned::new(sound, self.tone.clone()));
            Ok(sink)
        });
        match begun {
            Ok(sink) => {
                if at > 0.5 {
                    let _ = sink.try_seek(Duration::from_secs_f64(at));
                }
                self.sink = Some(sink);
                self.now = Some(track);
                self.say_now();
            }
            Err(trouble) => self.say(&track, false, Some(trouble)),
        }
    }

    fn take(&mut self, order: Order) {
        match order {
            Order::Play { track, at } => return self.play(track, at),
            Order::Next(next) => {
                self.next = next;
                return;
            }
            Order::Volume(volume) => {
                self.volume = (volume.clamp(0.0, 1.0) as f32).powi(2);
                self.weigh();
                return;
            }
            Order::Level(on) => {
                self.level = on;
                self.weigh();
                return;
            }
            Order::Fade(seconds) => {
                self.fade = seconds.clamp(0.0, 12.0);
                return;
            }
            Order::Speed(speed) => {
                self.speed = speed.clamp(0.25, 3.0) as f32;
                if let Some(sink) = &self.sink {
                    sink.set_speed(self.speed);
                }
                self.say_now();
                return;
            }
            Order::Tone(settings) => return self.tone.set(settings),
            Order::Look(on) => {
                if on && !self.looking.swap(true, Ordering::Relaxed) {
                    let (tone, looking) = (self.tone.clone(), self.looking.clone());
                    std::thread::spawn(move || draw(&tone, &looking));
                } else if !on {
                    self.looking.store(false, Ordering::Relaxed);
                }
                return;
            }
            Order::Stop => {
                self.leaving.clear();
                self.coming = None;
                self.sink = None;
                self.now = None;
                self.ready = None;
                self.stream = None;
                return;
            }
            Order::Pause | Order::Resume | Order::Seek(_) => {}
        }
        let Some(sink) = &self.sink else { return };
        match order {
            Order::Pause => {
                self.leaving.clear();
                self.coming = None;
                if !sink.is_paused() {
                    self.soft = Some((Instant::now(), true));
                }
            }
            Order::Resume => {
                sink.play();
                self.soft = Some((Instant::now(), false));
            }
            Order::Seek(to) => {
                let _ = sink.try_seek(Duration::from_secs_f64(to.max(0.0)));
            }
            _ => {}
        }
        self.say_now();
    }

    fn weigh(&mut self) {
        let (Some(sink), Some(now)) = (&self.sink, &self.now) else { return };
        let part = self.coming.map_or(1.0, |since| {
            curve(since.elapsed().as_secs_f32() / self.fade.max(0.1) as f32, false)
        });
        let soft = self.soft.map_or(1.0, |(since, away)| {
            curve(since.elapsed().as_secs_f32() / SOFT, away)
        });
        sink.set_volume(self.loud(now) * part * soft);
    }

    fn fading(&mut self) -> bool {
        if let Some((since, away)) = self.soft
            && since.elapsed().as_secs_f32() >= SOFT
        {
            self.soft = None;
            if away && let Some(sink) = &self.sink {
                sink.pause();
            }
            self.weigh();
        }
        if self.leaving.is_empty() && self.coming.is_none() {
            if self.soft.is_some() {
                self.weigh();
            }
            return self.soft.is_some();
        }
        let whole = self.fade.max(0.1) as f32;
        self.leaving.retain(|(sink, from, since)| {
            let part = since.elapsed().as_secs_f32() / whole;
            sink.set_volume(from * curve(part, true));
            part < 1.0 && !sink.empty()
        });
        if self.coming.is_some_and(|since| since.elapsed().as_secs_f32() >= whole) {
            self.coming = None;
        }
        self.weigh();
        true
    }

    fn cross(&mut self) {
        let Some(next) = self.next.take() else { return };
        let (Ok(sound), Some(stream)) = (source(&next), &self.stream) else { return };
        let sink = Sink::connect_new(stream.mixer());
        sink.set_volume(0.0);
        sink.set_speed(self.speed);
        sink.append(Toned::new(sound, self.tone.clone()));
        if let Some(old) = self.sink.replace(sink) {
            self.leaving.push((old, self.now.as_ref().map_or(self.volume, |t| self.loud(t)), Instant::now()));
        }
        self.coming = Some(Instant::now());
        self.now = Some(next);
        self.say_now();
    }

    fn look(&mut self) {
        let (Some(sink), Some(now)) = (&self.sink, &self.now) else { return };
        if self.ready.is_some() && sink.len() < 2 {
            let begun = self.ready.take();
            let wanted = self.next.take();
            if begun != wanted
                && let Some(wanted) = wanted
            {
                return self.play(wanted, 0.0);
            }
            self.now = begun;
            self.weigh();
            return self.say_now();
        }
        if sink.empty() {
            let done = now.clone();
            self.sink = None;
            self.now = None;
            if let Some(next) = self.next.take() {
                return self.play(next, 0.0);
            }
            return self.say(&done, true, None);
        }
        let left = now.seconds - sink.get_pos().as_secs_f64();
        if self.fade > 0.2 && now.seconds > self.fade * 3.0 {
            if left < self.fade * f64::from(self.speed) && !sink.is_paused() && self.next.is_some() {
                self.cross();
            }
            return;
        }
        if self.ready.is_none()
            && left < EARLY
            && let Some(next) = self.next.clone()
            && let Ok(sound) = source(&next)
        {
            sink.append(Toned::new(sound, self.tone.clone()));
            self.ready = Some(next);
        }
    }
}

pub fn serve() {
    let (tell, told) = channel();
    std::thread::spawn(move || {
        for line in std::io::stdin().lines().map_while(Result::ok) {
            if let Ok(order) = serde_json::from_str::<Order>(&line)
                && tell.send(order).is_err()
            {
                return;
            }
        }
    });
    let mut player = Player { stream: None, sink: None, now: None, next: None, ready: None, volume: 0.5, tone: Arc::default(), looking: Arc::default(), fade: 0.0, speed: 1.0, level: false, leaving: Vec::new(), coming: None, soft: None };
    loop {
        let wait = if player.fading() { 15 } else { 100 };
        match told.recv_timeout(Duration::from_millis(wait)) {
            Ok(order) => player.take(order),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
        player.look();
    }
}

pub struct Runner {
    input: ChildStdin,
    _child: Child,
}

impl Runner {
    pub fn start(
        program: &std::path::Path,
        output: Option<&str>,
        tell: impl Fn(News) + Send + 'static,
    ) -> std::io::Result<Self> {
        let mut command = Command::new(program);
        command
            .arg(ARGUMENT)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true);
        if let Some(output) = output {
            command.env("PIPEWIRE_NODE", output);
        }
        #[cfg(windows)]
        command.creation_flags(0x0800_0000);
        let mut child = command.spawn()?;
        let missing = || std::io::Error::other("no pipe");
        let input = child.stdin.take().ok_or_else(missing)?;
        let mut lines = BufReader::new(child.stdout.take().ok_or_else(missing)?).lines();
        tokio::spawn(async move {
            while let Ok(Some(line)) = lines.next_line().await {
                if let Ok(said) = serde_json::from_str(&line) {
                    tell(News::Said(said));
                } else if let Ok(Picture { bars }) = serde_json::from_str(&line) {
                    tell(News::Bars(bars));
                }
            }
        });
        Ok(Self { input, _child: child })
    }

    pub async fn send(&mut self, order: &Order) -> bool {
        let Ok(mut line) = serde_json::to_vec(order) else { return true };
        line.push(b'\n');
        self.input.write_all(&line).await.is_ok() && self.input.flush().await.is_ok()
    }
}
