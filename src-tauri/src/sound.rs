use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State as Shared, ipc::Channel};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use tokio::sync::Mutex;
use zt_files::play::{self, Order};
use crate::own::Own;
use zt_soloist::{
    Paths, Problem,
    equalizer::{Equalizer, Settings},
    firewall::{self, Opening},
    install, key,
    protocol::Command,
    run::{self, Options, Runner},
    spectrum::Spectrum,
    state::{Phase, State},
};

const DEVICE: &str = "Zoundtrack";

pub struct Sound {
    paths: Paths,
    settings_file: PathBuf,
    running: Mutex<Running>,
}

#[derive(Default)]
struct Running {
    soloist: Option<Runner>,
    equalizer: Option<Equalizer>,
    spectrum: Option<Spectrum>,
    files: Option<play::Runner>,
    files_play: bool,
    looking: Looking,
    volume: f64,
    settings: Settings,
    manner: Manner,
}

#[derive(Clone, Copy, Deserialize)]
pub struct Manner {
    fade: f64,
    speed: f64,
    level: bool,
}
impl Default for Manner {
    fn default() -> Self {
        Self { fade: 0.0, speed: 1.0, level: false }
    }
}
impl Manner {
    fn orders(self) -> [Order; 3] {
        [Order::Fade(self.fade), Order::Speed(self.speed), Order::Level(self.level)]
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
enum Reach {
    All,
    Files,
    Later,
}

type Looking = std::sync::Arc<std::sync::Mutex<Option<Channel<Vec<u8>>>>>;

#[derive(Serialize)]
pub struct EqualizerState {
    reach: Reach,
    #[serde(flatten)]
    settings: Settings,
}

#[derive(Clone, Serialize)]
pub struct Progress {
    bytes: u64,
    total: Option<u64>,
}

impl Sound {
    pub fn new(app: &AppHandle) -> tauri::Result<Self> {
        let settings_file = app.path().app_config_dir()?.join("equalizer.json");
        let settings = std::fs::read(&settings_file)
            .ok()
            .and_then(|text| serde_json::from_slice(&text).ok())
            .unwrap_or_default();
        Ok(Self {
            paths: Paths::new(app.path().app_local_data_dir()?.join("soloist")),
            settings_file,
            running: Mutex::new(Running { settings, volume: 0.6, ..Default::default() }),
        })
    }

    fn resting(&self) -> State {
        let phase = if !install::available() {
            Phase::Impossible
        } else if !self.paths.installed() {
            Phase::NotInstalled
        } else if !key::saved(&self.paths) {
            Phase::NoKey
        } else {
            Phase::Starting
        };
        State { phase, device: DEVICE.into(), ..Default::default() }
    }

    async fn state(&self) -> State {
        match &self.running.lock().await.soloist {
            Some(runner) => runner.state(),
            None => self.resting(),
        }
    }

    async fn equalize(&self, running: &mut Running) {
        if running.equalizer.is_some() {
            return;
        }
        let name = match std::process::id() {
            id if crate::trial() => format!("zoundtrack.eq.{id}"),
            _ => "zoundtrack.eq".into(),
        };
        let settings = running.settings;
        running.equalizer = Equalizer::start(&self.paths.root, &name, &settings).await;
    }

    async fn file_order(&self, app: &AppHandle, running: &mut Running, order: &Order) -> Answer {
        self.equalize(running).await;
        for _ in 0..2 {
            if running.files.is_none() {
                let output = running.equalizer.as_ref().map(|e| e.name().to_owned());
                let window = app.clone();
                let program = std::env::current_exe()?;
                let looking = running.looking.clone();
                let mut runner = play::Runner::start(&program, output.as_deref(), move |news| match news {
                    play::News::Said(said) => drop(window.emit("own", said)),
                    play::News::Bars(bars) => {
                        if let Some(pictures) = &*looking.lock().expect("never poisoned") {
                            let _ = pictures.send(bars);
                        }
                    }
                })?;
                if running.equalizer.is_none() {
                    runner.send(&Order::Tone(Some(running.settings))).await;
                    let look = running.looking.lock().expect("never poisoned").is_some();
                    runner.send(&Order::Look(look)).await;
                }
                runner.send(&Order::Volume(running.volume)).await;
                for order in running.manner.orders() {
                    runner.send(&order).await;
                }
                running.files = Some(runner);
            }
            if let Some(files) = &mut running.files
                && files.send(order).await
            {
                return Ok(());
            }
            running.files = None;
        }
        Err(Problem::System("the player for files does not start".into()))
    }

    pub async fn start(&self, app: &AppHandle) {
        let mut running = self.running.lock().await;
        if let Some(old) = running.soloist.take() {
            old.stop().await;
        }
        let rest = self.resting();
        if rest.phase != Phase::Starting {
            let _ = app.emit("sound", rest);
            return;
        }
        self.equalize(&mut running).await;
        let options = Options {
            device: DEVICE.into(),
            output: running.equalizer.as_ref().map(|e| e.name().to_owned()),
            volume: 0.6,
        };
        let window = app.clone();
        running.soloist = Some(run::start(self.paths.clone(), options, move |state| {
            let _ = window.emit("sound", state);
        }));
    }

    pub async fn stop(&self) {
        let mut running = self.running.lock().await;
        if let Some(soloist) = running.soloist.take() {
            soloist.stop().await;
        }
        running.spectrum = None;
        running.files = None;
        running.files_play = false;
        running.equalizer = None;
    }
}

type Answer<T = ()> = Result<T, Problem>;

#[tauri::command]
pub async fn sound_state(sound: Shared<'_, Sound>) -> Answer<State> {
    Ok(sound.state().await)
}

#[tauri::command]
pub async fn sound_download(
    app: AppHandle,
    sound: Shared<'_, Sound>,
    progress: Channel<Progress>,
) -> Answer {
    sound.stop().await;
    let done = install::download(&sound.paths, |bytes, total| {
        let _ = progress.send(Progress { bytes, total });
    })
    .await;
    sound.start(&app).await;
    done
}

#[tauri::command]
pub async fn sound_pick_file(app: AppHandle, sound: Shared<'_, Sound>) -> Answer<bool> {
    let (tell, told) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("Soloist", &["gz", "zip"])
        .pick_file(move |file| {
            let _ = tell.send(file);
        });
    let Some(file) = told.await.ok().flatten().and_then(|f| f.into_path().ok()) else {
        return Ok(false);
    };
    sound.stop().await;
    let done = install::from_file(&sound.paths, &file).await;
    sound.start(&app).await;
    done.map(|()| true)
}

#[tauri::command]
pub async fn sound_save_key(app: AppHandle, sound: Shared<'_, Sound>, key: String) -> Answer {
    sound.stop().await;
    let done = key::save(&sound.paths, &key).await;
    sound.start(&app).await;
    done
}

#[tauri::command]
pub async fn sound_forget(app: AppHandle, sound: Shared<'_, Sound>) -> Answer {
    sound.stop().await;
    key::forget(&sound.paths)?;
    sound.start(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn sound_restart(app: AppHandle, sound: Shared<'_, Sound>) -> Answer {
    sound.start(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn sound_send(app: AppHandle, sound: Shared<'_, Sound>, command: Command) -> Answer {
    let mut running = sound.running.lock().await;
    if let Command::SetVolume { volume } = command {
        running.volume = f64::from(volume) / 100.0;
        if running.files.is_some() {
            let order = Order::Volume(running.volume);
            sound.file_order(&app, &mut running, &order).await?;
        }
    } else if running.files_play {
        let order = match command {
            Command::Play { uri: None } => Order::Resume,
            Command::Pause => Order::Pause,
            Command::Seek { position_ms } => Order::Seek(position_ms as f64 / 1000.0),
            _ => return Ok(()),
        };
        return sound.file_order(&app, &mut running, &order).await;
    }
    match &running.soloist {
        Some(runner) => runner.send(command),
        None if running.files.is_some() => {}
        None => return Err(Problem::NotInstalled),
    }
    Ok(())
}

#[tauri::command]
pub async fn sound_song(
    app: AppHandle,
    sound: Shared<'_, Sound>,
    own: Shared<'_, Own>,
    how: &str,
    song: Option<String>,
    at: Option<f64>,
) -> Answer {
    let mut running = sound.running.lock().await;
    let file = match song.as_deref() {
        Some(id) if id.starts_with("file:") => {
            Some(own.track(id).ok_or_else(|| Problem::System("missing".into()))?)
        }
        Some(id) if !id.starts_with("spotify:track:") => {
            return Err(Problem::System("not a song".into()));
        }
        _ => None,
    };
    if how == "want" {
        if running.files_play {
            return sound.file_order(&app, &mut running, &Order::Next(file)).await;
        }
        if let Some(runner) = &running.soloist {
            runner.want(song.filter(|_| file.is_none()));
        }
        return Ok(());
    }
    if let Some(track) = file {
        if !running.files_play {
            if let Some(runner) = &running.soloist {
                runner.want(None);
                runner.send(Command::Pause);
            }
            running.files_play = true;
        }
        let at = at.unwrap_or(0.0);
        return sound.file_order(&app, &mut running, &Order::Play { track, at }).await;
    }
    if running.files_play {
        running.files_play = false;
        sound.file_order(&app, &mut running, &Order::Stop).await?;
    }
    let runner = running.soloist.as_ref().ok_or(Problem::NotInstalled)?;
    match (how, song) {
        ("play", Some(song)) => runner.play(song),
        ("skip", Some(song)) => runner.skip_to(song),
        _ => return Err(Problem::System("no song".into())),
    }
    Ok(())
}

#[tauri::command]
pub async fn sound_yield(app: AppHandle, sound: Shared<'_, Sound>) -> Answer {
    let mut running = sound.running.lock().await;
    if running.files_play {
        running.files_play = false;
        sound.file_order(&app, &mut running, &Order::Stop).await?;
    }
    Ok(())
}

#[tauri::command]
pub async fn sound_files(sound: Shared<'_, Sound>, manner: Manner) -> Answer {
    let mut running = sound.running.lock().await;
    running.manner = manner;
    if let Some(files) = &mut running.files {
        for order in manner.orders() {
            files.send(&order).await;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn sound_hush(app: AppHandle, sound: Shared<'_, Sound>) -> Answer {
    let mut running = sound.running.lock().await;
    if running.files_play {
        running.files_play = false;
        sound.file_order(&app, &mut running, &Order::Stop).await?;
    } else if let Some(runner) = &running.soloist {
        runner.want(None);
        runner.send(Command::Pause);
    }
    Ok(())
}

#[tauri::command]
pub async fn sound_web(sound: Shared<'_, Sound>) -> Answer<bool> {
    if !cfg!(target_os = "linux") {
        return Ok(false);
    }
    let sink = {
        let mut running = sound.running.lock().await;
        sound.equalize(&mut running).await;
        running.equalizer.as_ref().map(|e| e.name().to_owned())
    };
    let Some(sink) = sink else { return Ok(false) };
    let mut any = false;
    for wait in [0, 350, 900] {
        tokio::time::sleep(std::time::Duration::from_millis(wait)).await;
        any |= zt_soloist::reroute::through(&sink).await > 0;
    }
    Ok(any)
}

#[tauri::command]
pub async fn equalizer_get(sound: Shared<'_, Sound>) -> Answer<EqualizerState> {
    let running = sound.running.lock().await;
    let reach = match running.equalizer {
        Some(_) => Reach::All,
        None if cfg!(target_os = "linux") => Reach::Later,
        None => Reach::Files,
    };
    Ok(EqualizerState { reach, settings: running.settings })
}

#[tauri::command]
pub async fn equalizer_set(sound: Shared<'_, Sound>, settings: Settings) -> Answer {
    let mut running = sound.running.lock().await;
    running.settings = settings;
    if let Some(equalizer) = &running.equalizer {
        equalizer.set(&settings).await;
    } else if let Some(files) = &mut running.files {
        files.send(&Order::Tone(Some(settings))).await;
    }
    if let Some(folder) = sound.settings_file.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let text = serde_json::to_vec(&settings).map_err(|e| Problem::System(e.to_string()))?;
    std::fs::write(&sound.settings_file, text)?;
    Ok(())
}

#[tauri::command]
pub async fn spectrum_start(sound: Shared<'_, Sound>, pictures: Channel<Vec<u8>>) -> Answer<bool> {
    let mut running = sound.running.lock().await;
    running.spectrum = None;
    let Some(name) = running.equalizer.as_ref().map(|e| e.name().to_owned()) else {
        *running.looking.lock().expect("never poisoned") = Some(pictures);
        if let Some(files) = &mut running.files {
            files.send(&Order::Look(true)).await;
        }
        return Ok(running.files_play);
    };
    running.spectrum = Spectrum::start(&name, move |bars| {
        let _ = pictures.send(bars.to_vec());
    });
    Ok(running.spectrum.is_some())
}

#[tauri::command]
pub async fn spectrum_stop(sound: Shared<'_, Sound>) -> Answer {
    let mut running = sound.running.lock().await;
    running.spectrum = None;
    *running.looking.lock().expect("never poisoned") = None;
    if let Some(files) = &mut running.files {
        files.send(&Order::Look(false)).await;
    }
    Ok(())
}

#[tauri::command]
pub fn firewall_opening() -> Option<Opening> {
    firewall::opening()
}

#[tauri::command]
pub fn open_page(app: AppHandle, page: &str) -> Answer {
    let address = match page {
        "key" => key::PAGE,
        "download" => install::PAGE,
        "terms" => "https://www.spotify.com/legal/end-user-agreement/",
        "extensions" => "https://zsync.eu/zoundtrack/guides/extensions.html",
        "themes" => "https://zsync.eu/zoundtrack/guides/themes.html",
        "home" => "https://zsync.eu/zoundtrack/",
        "code" => "https://github.com/TheHolyOneZ/Zoundtrack",
        "tools" => "https://zsync.eu/",
        "mods" => "https://zlogic.eu/",
        _ => return Err(Problem::System("unknown page".into())),
    };
    app.opener().open_url(address, None::<&str>).map_err(|e| Problem::System(e.to_string()))
}
