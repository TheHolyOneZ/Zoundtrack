use std::{f32::consts::PI, process::Stdio};

use realfft::RealFftPlanner;
use tokio::{
    io::AsyncReadExt,
    process::{Child, Command},
    task::JoinHandle,
};

pub const BARS: usize = 56;
const RATE: usize = 48_000;
pub const WINDOW: usize = 4096;
pub const PER_SECOND: usize = 30;
const LOWEST: f32 = 30.0;
const HIGHEST: f32 = 18_000.0;
const RANGE: (f32, f32) = (-74.0, -14.0);

pub struct Analyser {
    plan: std::sync::Arc<dyn realfft::RealToComplex<f32>>,
    shape: Vec<f32>,
    edges: Vec<f32>,
}

impl Default for Analyser {
    fn default() -> Self {
        Self::new(RATE)
    }
}

impl Analyser {
    pub fn new(rate: usize) -> Self {
        let step = (HIGHEST / LOWEST).powf(1.0 / BARS as f32);
        let hann = |i| 0.5 - 0.5 * (2.0 * PI * i as f32 / WINDOW as f32).cos();
        Self {
            plan: RealFftPlanner::new().plan_fft_forward(WINDOW),
            shape: (0..WINDOW).map(hann).collect(),
            edges: (0..=BARS).map(|i| LOWEST * step.powi(i as i32) * WINDOW as f32 / rate as f32).collect(),
        }
    }

    pub fn bars(&self, samples: &[f32]) -> [u8; BARS] {
        let mut input: Vec<f32> = samples.iter().zip(&self.shape).map(|(s, w)| s * w).collect();
        let mut output = self.plan.make_output_vec();
        let mut bars = [0; BARS];
        if self.plan.process(&mut input, &mut output).is_err() {
            return bars;
        }
        let size = |i: usize| output.get(i).map_or(0.0, |c| c.norm() * 4.0 / WINDOW as f32);
        for (i, bar) in bars.iter_mut().enumerate() {
            let (from, to) = (self.edges[i], self.edges[i + 1]);
            let loud = if to - from < 1.5 {
                let middle = (from + to) / 2.0;
                let low = middle.floor();
                let part = middle - low;
                size(low as usize) * (1.0 - part) + size(low as usize + 1) * part
            } else {
                (from.round() as usize..to.round() as usize).map(size).fold(0.0, f32::max)
            };
            let lift = 3.0 * i as f32 / BARS as f32 * (HIGHEST / LOWEST).log2() - 9.0;
            let db = 20.0 * loud.max(1e-7).log10() + lift;
            let part = (db - RANGE.0) / (RANGE.1 - RANGE.0);
            *bar = (part.clamp(0.0, 1.0) * 255.0) as u8;
        }
        bars
    }
}

pub struct Spectrum {
    child: Child,
    work: JoinHandle<()>,
}

impl Drop for Spectrum {
    fn drop(&mut self) {
        self.work.abort();
        let _ = self.child.start_kill();
    }
}

impl Spectrum {
    pub fn start(name: &str, tell: impl Fn([u8; BARS]) + Send + 'static) -> Option<Self> {
        let mut child = Command::new("pw-record")
            .args(["--target", &format!("{name}.out"), "--rate", &RATE.to_string()])
            .args(["--channels", "1", "--format", "f32", "--latency", "20ms", "--raw"])
            .args(["-P", "{ media.name = \"Zoundtrack spectrum\" stream.monitor = true node.dont-reconnect = true }", "-"])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .ok()?;
        let mut sound = child.stdout.take()?;
        let work = tokio::spawn(async move {
            let analyser = Analyser::default();
            let mut window = vec![0.0; WINDOW];
            let mut part = vec![0; RATE / PER_SECOND * 4];
            while sound.read_exact(&mut part).await.is_ok() {
                window.drain(..RATE / PER_SECOND);
                window.extend(part.as_chunks::<4>().0.iter().map(|b| f32::from_le_bytes(*b)));
                tell(analyser.bars(&window));
            }
        });
        Some(Self { child, work })
    }
}

pub fn pitch(bar: usize) -> f32 {
    LOWEST * (HIGHEST / LOWEST).powf((bar as f32 + 0.5) / BARS as f32)
}
