use std::{fs::File, path::Path, sync::OnceLock, time::Duration};

use rodio::{ChannelCount, SampleRate, Source, source::SeekError};
use symphonia::core::{
    audio::sample::Sample,
    codecs::{
        audio::{AudioDecoder, AudioDecoderOptions},
        registry::CodecRegistry,
    },
    errors::Error,
    formats::{FormatOptions, FormatReader, SeekMode, SeekTo, TrackType, probe::Hint},
    io::{MediaSourceStream, MediaSourceStreamOptions},
    meta::{MetadataOptions, StandardTag},
    packet::Packet,
    units::{Time, TimeBase},
};

use crate::play::Trouble;

fn codecs() -> &'static CodecRegistry {
    static ALL: OnceLock<CodecRegistry> = OnceLock::new();
    ALL.get_or_init(|| {
        let mut all = CodecRegistry::new();
        symphonia::default::register_enabled_codecs(&mut all);
        all.register_audio_decoder::<symphonia_opus::OpusDecoder>();
        all
    })
}

pub struct Sound {
    format: Box<dyn FormatReader>,
    decoder: Box<dyn AudioDecoder>,
    track: u32,
    base: Option<TimeBase>,
    channels: ChannelCount,
    rate: SampleRate,
    total: Option<Duration>,
    part: Vec<f32>,
    at: usize,
    skip: usize,
    goal: Option<f64>,
    held: Option<Packet>,
}

impl Sound {
    pub fn open(path: &Path) -> Result<Self, Trouble> {
        let file = File::open(path).map_err(|_| Trouble::Missing)?;
        let stream = MediaSourceStream::new(
            Box::new(file),
            MediaSourceStreamOptions { buffer_len: 1 << 17 },
        );
        let mut hint = Hint::new();
        if let Some(kind) = path.extension().and_then(|e| e.to_str()) {
            hint.with_extension(&kind.to_lowercase());
        }
        let bad = |_| Trouble::Unreadable;
        let format = symphonia::default::get_probe()
            .probe(&hint, stream, FormatOptions::default(), MetadataOptions::default())
            .map_err(bad)?;
        let options = AudioDecoderOptions::default();
        let known = |t: &symphonia::core::formats::Track| {
            let params = t.codec_params.as_ref()?.audio()?.clone();
            Some((t.id, codecs().make_audio_decoder(&params, &options).ok()?, t.time_base, t.duration))
        };
        let best = format.default_track(TrackType::Audio).and_then(known);
        let (track, decoder, base, length) = best
            .or_else(|| format.tracks().iter().find_map(known))
            .ok_or(Trouble::Unreadable)?;
        let whole = format.media_info();
        let total = base
            .zip(length)
            .or_else(|| whole.time_base.zip(whole.duration))
            .and_then(|(b, l)| b.calc_duration(l));
        let mut sound = Self {
            format,
            decoder,
            track,
            base,
            channels: 0,
            rate: 0,
            total: total.map(|t| Duration::from_secs_f64(t.as_secs_f64().max(0.0))),
            part: Vec::new(),
            at: 0,
            skip: 0,
            goal: None,
            held: None,
        };
        sound.more().then_some(sound).ok_or(Trouble::Unreadable)
    }

    fn time_of(&self, packet: &Packet) -> Option<f64> {
        self.base?.calc_time(packet.pts).map(|t| t.as_secs_f64())
    }
    fn next_of_ours(&mut self) -> Option<Packet> {
        loop {
            let packet = self.format.next_packet().ok()??;
            if packet.track_id == self.track {
                return Some(packet);
            }
        }
    }

    fn more(&mut self) -> bool {
        let mut faults = 0;
        loop {
            let packet = match self.held.take().map_or_else(|| self.format.next_packet(), |p| Ok(Some(p))) {
                Ok(Some(packet)) if packet.track_id == self.track => packet,
                Ok(Some(_)) => continue,
                Ok(None) | Err(_) => return false,
            };
            let begins = self.time_of(&packet);
            match self.decoder.decode(&packet) {
                Ok(piece) => {
                    let form = piece.spec();
                    self.channels = form.channels().count() as ChannelCount;
                    self.rate = form.rate();
                    self.part.resize(piece.samples_interleaved(), f32::MID);
                    piece.copy_to_slice_interleaved(&mut self.part);
                }
                Err(Error::DecodeError(_)) if faults < 100 => {
                    faults += 1;
                    continue;
                }
                Err(_) => return false,
            }
            if let Some(goal) = self.goal.take() {
                let before = begins.map_or(0.0, |b| (goal - b).clamp(0.0, 60.0));
                self.skip = (before * f64::from(self.rate)) as usize * usize::from(self.channels);
            }
            self.at = self.skip.min(self.part.len());
            self.skip -= self.at;
            if self.at < self.part.len() {
                return true;
            }
        }
    }

    pub fn words(&mut self) -> Words {
        let mut words = Words {
            seconds: self.total.map_or(0.0, |t| t.as_secs_f64()),
            hz: self.rate,
            ..Words::default()
        };
        let mut meta = self.format.metadata();
        let Some(said) = meta.skip_to_latest() else { return words };
        for tag in &said.media.tags {
            match &tag.std {
                Some(StandardTag::TrackTitle(t)) => words.title = Some(t.to_string()),
                Some(StandardTag::Artist(a)) => words.artist = Some(a.to_string()),
                Some(StandardTag::Album(a)) => words.album = Some(a.to_string()),
                _ => {}
            }
        }
        words
    }
}

#[derive(Debug, Default)]
pub struct Words {
    pub seconds: f64,
    pub hz: u32,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
}

impl Iterator for Sound {
    type Item = f32;
    fn next(&mut self) -> Option<f32> {
        if self.at >= self.part.len() && !self.more() {
            return None;
        }
        self.at += 1;
        Some(self.part[self.at - 1])
    }
}

impl Source for Sound {
    fn current_span_len(&self) -> Option<usize> {
        Some(self.part.len() - self.at)
    }
    fn channels(&self) -> ChannelCount {
        self.channels
    }
    fn sample_rate(&self) -> SampleRate {
        self.rate
    }
    fn total_duration(&self) -> Option<Duration> {
        self.total
    }
    fn try_seek(&mut self, to: Duration) -> Result<(), SeekError> {
        let no = || SeekError::NotSupported { underlying_source: "file" };
        let to = self.total.map_or(to, |t| to.min(t.saturating_sub(Duration::from_millis(20))));
        let time = Time::try_from_secs_f64(to.as_secs_f64()).ok_or_else(no)?;
        let goal = to.as_secs_f64();
        let mut landed = false;
        for back in [0.0, 6.0, 20.0, f64::MAX] {
            let from = Time::try_from_secs_f64((goal - back).max(0.0)).unwrap_or(time);
            let place = SeekTo::Time { time: from, track_id: Some(self.track) };
            if self.format.seek(SeekMode::Accurate, place).is_err() {
                continue;
            }
            landed = true;
            self.held = self.next_of_ours();
            let begins = self.held.as_ref().and_then(|p| self.time_of(p));
            if begins.is_none_or(|b| b <= goal + 0.05) {
                break;
            }
        }
        if !landed {
            return Err(no());
        }
        self.decoder.reset();
        self.skip = 0;
        self.goal = Some(to.as_secs_f64());
        self.at = self.part.len();
        if self.more() { Ok(()) } else { Err(no()) }
    }
}

pub fn loudness(path: &Path) -> Option<f64> {
    use ebur128::{EbuR128, Mode};
    let mut sound = Sound::open(path).ok()?;
    let (channels, rate) = (sound.channels, sound.rate);
    let mut meter =
        EbuR128::new(channels.into(), rate, Mode::I | Mode::SAMPLE_PEAK).ok()?;
    loop {
        if sound.channels != channels || sound.rate != rate {
            break;
        }
        meter.add_frames_f32(&sound.part[sound.at..]).ok()?;
        if !sound.more() {
            break;
        }
    }
    let loud = meter.loudness_global().ok().filter(|l| l.is_finite())?;
    let peak = (0..channels.into()).filter_map(|c| meter.sample_peak(c).ok()).fold(0.0, f64::max);
    Some(gain(loud, peak))
}

const TARGET: f64 = -14.0;
pub fn gain(loud: f64, peak: f64) -> f64 {
    let room = if peak > 0.0 { -20.0 * peak.log10() } else { 0.0 };
    let wanted = (TARGET - loud).clamp(-24.0, 12.0).min(room.max(0.0) + 1.0);
    (wanted * 100.0).round() / 100.0
}
