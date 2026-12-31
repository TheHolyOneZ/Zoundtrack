use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicU32, Ordering},
    },
    time::Duration,
};

use rodio::{ChannelCount, SampleRate, Source, source::SeekError};
use zt_soloist::{
    equalizer::{BANDS, Q, Settings},
    spectrum::WINDOW,
};

const PART: usize = 512;

#[derive(Default)]
pub struct Shared {
    settings: Mutex<Option<Settings>>,
    round: AtomicU32,
    heard: Mutex<Heard>,
}

#[derive(Default)]
pub struct Heard {
    pub samples: Vec<f32>,
    pub rate: u32,
}

impl Shared {
    pub fn set(&self, settings: Option<Settings>) {
        *self.settings.lock().expect("never poisoned") = settings;
        self.round.fetch_add(1, Ordering::Release);
    }

    pub fn take(&self) -> Option<Heard> {
        let heard = std::mem::take(&mut *self.heard.lock().expect("never poisoned"));
        (!heard.samples.is_empty()).then_some(heard)
    }
}

#[derive(Clone, Copy)]
struct Band {
    b: [f32; 3],
    a: [f32; 2],
}

fn band(center: f64, gain: f64, rate: f64) -> Band {
    let a = 10f64.powf(gain / 40.0);
    let w = std::f64::consts::TAU * center / rate;
    let alpha = w.sin() / (2.0 * Q);
    let all = 1.0 + alpha / a;
    let part = |v: f64| (v / all) as f32;
    let mid = part(-2.0 * w.cos());
    Band {
        b: [part(1.0 + alpha * a), mid, part(1.0 - alpha * a)],
        a: [mid, part(1.0 - alpha / a)],
    }
}

pub struct Toned<S> {
    sound: S,
    shared: Arc<Shared>,
    round: Option<u32>,
    form: (ChannelCount, SampleRate),
    bands: Vec<Band>,
    volume: f32,
    past: Vec<[f32; 2]>,
    channel: usize,
    mono: f32,
    part: Vec<f32>,
}

impl<S: Source> Toned<S> {
    pub fn new(sound: S, shared: Arc<Shared>) -> Self {
        let form = (sound.channels(), sound.sample_rate());
        Self {
            sound,
            shared,
            round: None,
            form,
            bands: vec![],
            volume: 1.0,
            past: vec![],
            channel: 0,
            mono: 0.0,
            part: Vec::with_capacity(PART),
        }
    }

    fn look(&mut self) {
        let form = (self.sound.channels(), self.sound.sample_rate());
        let round = self.shared.round.load(Ordering::Acquire);
        if self.round == Some(round) && self.form == form {
            return;
        }
        self.round = Some(round);
        self.form = form;
        let settings = *self.shared.settings.lock().expect("never poisoned");
        let rate = f64::from(form.1);
        let gains = settings.map_or([0.0; 10], |s| s.effective());
        let before = self.bands.len();
        self.bands = if gains.iter().all(|g| *g == 0.0) {
            vec![]
        } else {
            let there = BANDS.iter().zip(gains).filter(|(f, _)| **f < rate * 0.45);
            there.map(|(f, g)| band(*f, g, rate)).collect()
        };
        self.volume = settings.map_or(1.0, |s| 10f64.powf(s.preamp() / 20.0) as f32);
        let wanted = self.bands.len() * usize::from(form.0);
        if before != self.bands.len() || self.past.len() != wanted {
            self.past = vec![[0.0; 2]; wanted];
        }
    }

    fn show(&mut self) {
        if let Ok(mut heard) = self.shared.heard.try_lock() {
            heard.rate = self.form.1;
            heard.samples.extend_from_slice(&self.part);
            let more = heard.samples.len().saturating_sub(WINDOW);
            heard.samples.drain(..more);
        }
        self.part.clear();
    }
}

impl<S: Source> Iterator for Toned<S> {
    type Item = f32;

    fn next(&mut self) -> Option<f32> {
        if self.channel == 0 {
            self.look();
        }
        let mut v = self.sound.next()? * self.volume;
        let count = self.bands.len();
        for (band, past) in self.bands.iter().zip(&mut self.past[self.channel * count..]) {
            let out = band.b[0] * v + past[0];
            past[0] = band.b[1] * v - band.a[0] * out + past[1];
            past[1] = band.b[2] * v - band.a[1] * out;
            v = out;
        }
        self.mono += v;
        self.channel += 1;
        if self.channel >= usize::from(self.form.0) {
            self.part.push(self.mono / f32::from(self.form.0));
            self.mono = 0.0;
            self.channel = 0;
            if self.part.len() >= PART {
                self.show();
            }
        }
        Some(v)
    }
}

impl<S: Source> Source for Toned<S> {
    fn current_span_len(&self) -> Option<usize> {
        self.sound.current_span_len()
    }
    fn channels(&self) -> ChannelCount {
        self.sound.channels()
    }
    fn sample_rate(&self) -> SampleRate {
        self.sound.sample_rate()
    }
    fn total_duration(&self) -> Option<Duration> {
        self.sound.total_duration()
    }
    fn try_seek(&mut self, to: Duration) -> Result<(), SeekError> {
        self.sound.try_seek(to)?;
        self.past.fill([0.0; 2]);
        self.channel = 0;
        self.mono = 0.0;
        Ok(())
    }
}
