use std::{path::Path, process::Stdio, time::Duration};

use serde::{Deserialize, Serialize};
use tokio::process::{Child, Command};

pub const BANDS: [f64; 10] =
    [31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0];
pub const Q: f64 = 1.41;
pub const MOST: f64 = 12.0;

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
pub struct Settings {
    pub on: bool,
    pub gains: [f64; 10],
}

impl Default for Settings {
    fn default() -> Self {
        Self { on: true, gains: [0.0; 10] }
    }
}

impl Settings {
    pub fn effective(&self) -> [f64; 10] {
        if !self.on {
            return [0.0; 10];
        }
        self.gains.map(|g| if g.is_finite() { g.clamp(-MOST, MOST) } else { 0.0 })
    }

    pub fn preamp(&self) -> f64 {
        let gains = self.effective();
        let steps = (0..=400).map(|i| 20.0 * 1000f64.powf(f64::from(i) / 400.0));
        -steps.map(|f| response(&gains, f)).fold(0.0, f64::max)
    }

    fn params(&self) -> String {
        let bands = self.effective();
        let list = bands.iter().enumerate().map(|(i, g)| format!("\"b{i}:Gain\" {g:.2}"));
        let list = list.collect::<Vec<_>>().join(" ");
        format!("{{ params = [ \"pre:Gain\" {:.2} {list} ] }}", self.preamp())
    }
}

pub fn response(gains: &[f64; 10], frequency: f64) -> f64 {
    let rate = 48_000.0;
    let w = std::f64::consts::TAU * frequency / rate;
    let bands = BANDS.iter().zip(gains).filter(|(_, g)| **g != 0.0);
    bands
        .map(|(center, gain)| {
            let a = 10f64.powf(gain / 40.0);
            let w0 = std::f64::consts::TAU * center / rate;
            let alpha = w0.sin() / (2.0 * Q);
            let mid = -2.0 * w0.cos();
            let power = |x: f64, y: f64, z: f64| {
                let re = x + y * w.cos() + z * (2.0 * w).cos();
                let im = y * w.sin() + z * (2.0 * w).sin();
                re * re + im * im
            };
            let top = power(1.0 + alpha * a, mid, 1.0 - alpha * a);
            let bottom = power(1.0 + alpha / a, mid, 1.0 - alpha / a);
            10.0 * (top / bottom).log10()
        })
        .sum()
}

pub fn config(name: &str) -> String {
    let bands: String = BANDS
        .iter()
        .enumerate()
        .map(|(i, f)| {
            format!("          {{ type = builtin name = b{i} label = bq_peaking control = {{ Freq = {f:.1} Q = {Q} Gain = 0.0 }} }}\n")
        })
        .collect();
    let links: String = (0..BANDS.len())
        .map(|i| {
            let from = if i == 0 { "pre".into() } else { format!("b{}", i - 1) };
            format!("          {{ output = \"{from}:Out\" input = \"b{i}:In\" }}\n")
        })
        .collect();
    format!(
        r#"context.spa-libs = {{ audio.convert.* = audioconvert/libspa-audioconvert support.* = support/libspa-support }}
context.modules = [
  {{ name = libpipewire-module-rt args = {{ nice.level = -11 }} flags = [ ifexists nofail ] }}
  {{ name = libpipewire-module-protocol-native }}
  {{ name = libpipewire-module-client-node }}
  {{ name = libpipewire-module-adapter }}
  {{ name = libpipewire-module-filter-chain
    args = {{
      node.description = "Zoundtrack" media.name = "Zoundtrack" audio.channels = 2 audio.position = [ FL FR ]
      filter.graph = {{
        nodes = [
          {{ type = builtin name = pre label = bq_highshelf control = {{ Freq = 0.0 Q = 1.0 Gain = 0.0 }} }}
{bands}        ]
        links = [
{links}        ]
      }}
      capture.props = {{ node.name = "{name}" media.class = Audio/Sink priority.session = 1 priority.driver = 1 }}
      playback.props = {{ node.name = "{name}.out" application.name = "Zoundtrack" }}
    }}
  }}
]
"#
    )
}

pub struct Equalizer {
    child: Child,
    name: String,
}

impl Equalizer {
    pub async fn start(folder: &Path, name: &str, settings: &Settings) -> Option<Self> {
        if !cfg!(target_os = "linux") {
            return None;
        }
        let file = folder.join("equalizer.conf");
        std::fs::create_dir_all(folder).ok()?;
        std::fs::write(&file, config(name)).ok()?;
        let child = Command::new("pipewire")
            .arg("-c")
            .arg(&file)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .ok()?;
        let mut it = Self { child, name: name.into() };
        for _ in 0..40 {
            if it.child.try_wait().ok()?.is_some() {
                return None;
            }
            if it.set(settings).await {
                return Some(it);
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        None
    }

    pub fn name(&self) -> &str {
        &self.name
    }

    pub async fn set(&self, settings: &Settings) -> bool {
        let run = Command::new("pw-cli")
            .args(["set-param", &self.name, "Props", &settings.params()])
            .stdin(Stdio::null())
            .kill_on_drop(true)
            .output();
        matches!(run.await, Ok(o) if o.status.success() && !String::from_utf8_lossy(&o.stderr).contains("rror") && o.stdout.starts_with(b"Object"))
    }
}
