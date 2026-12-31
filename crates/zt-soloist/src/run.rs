use std::{
    process::Stdio,
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use futures_util::{SinkExt, StreamExt};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, Signal, System, UpdateKind};
use tokio::{
    io::{AsyncBufReadExt, BufReader},
    process::{Child, Command as Program},
    sync::mpsc,
    time::sleep,
};
use tokio_tungstenite::tungstenite::Message;

use crate::{
    Paths,
    follow::Follow,
    key::quiet,
    protocol::{Command, Event},
    state::{Phase, State},
};

pub struct Options {
    pub device: String,
    pub output: Option<String>,
    pub volume: f64,
}

enum Order {
    Send(Command),
    Play(String),
    SkipTo(String),
    Want(Option<String>),
    Stop,
}

pub struct Runner {
    orders: mpsc::UnboundedSender<Order>,
    state: Arc<Mutex<State>>,
    done: Option<tokio::task::JoinHandle<()>>,
}

impl Runner {
    pub fn send(&self, command: Command) {
        let _ = self.orders.send(Order::Send(command));
    }

    pub fn play(&self, song: String) {
        let _ = self.orders.send(Order::Play(song));
    }

    pub fn skip_to(&self, song: String) {
        let _ = self.orders.send(Order::SkipTo(song));
    }

    pub fn want(&self, song: Option<String>) {
        let _ = self.orders.send(Order::Want(song));
    }

    pub fn state(&self) -> State {
        self.state.lock().expect("never poisoned").clone()
    }

    pub async fn stop(mut self) {
        let _ = self.orders.send(Order::Stop);
        if let Some(done) = self.done.take() {
            let _ = tokio::time::timeout(Duration::from_secs(4), done).await;
        }
    }
}

type Tell = Box<dyn Fn(&State) + Send>;

pub fn start(paths: Paths, options: Options, tell: impl Fn(&State) + Send + 'static) -> Runner {
    let (orders, inbox) = mpsc::unbounded_channel();
    let state = Arc::new(Mutex::new(State {
        phase: Phase::Starting,
        device: options.device.clone(),
        volume: options.volume,
        ..Default::default()
    }));
    let keeper = Keeper { paths, options, state: state.clone(), tell: Box::new(tell), inbox };
    let done = Some(tokio::spawn(keeper.run()));
    Runner { orders, state, done }
}

struct Keeper {
    paths: Paths,
    options: Options,
    state: Arc<Mutex<State>>,
    tell: Tell,
    inbox: mpsc::UnboundedReceiver<Order>,
}

enum End {
    Stopped,
    Exit(Option<i32>),
}

impl Keeper {
    fn change(&self, change: impl FnOnce(&mut State) -> bool) {
        let now = {
            let mut state = self.state.lock().expect("never poisoned");
            if !change(&mut state) {
                return;
            }
            state.clone()
        };
        (self.tell)(&now);
    }

    fn phase(&self, phase: Phase) {
        self.change(|s| {
            let new = s.phase != phase;
            s.phase = phase;
            new
        });
    }

    async fn run(mut self) {
        let mut tries = 0;
        loop {
            self.phase(Phase::Starting);
            let began = Instant::now();
            let said = Arc::new(Mutex::new(String::new()));
            let end = self.once(said.clone()).await;
            let code = match end {
                Ok(End::Stopped) => return,
                Ok(End::Exit(code)) => code,
                Err(e) => {
                    *said.lock().expect("never poisoned") = e.to_string();
                    None
                }
            };
            if code == Some(10) {
                return self.phase(Phase::Expired);
            }
            if began.elapsed() > Duration::from_secs(60) {
                tries = 0;
            }
            tries += 1;
            if tries > 3 {
                let why = said.lock().expect("never poisoned").clone();
                return self.phase(Phase::Failed(why));
            }
            sleep(Duration::from_secs(tries)).await;
        }
    }

    async fn once(&mut self, said: Arc<Mutex<String>>) -> std::io::Result<End> {
        end_leftover(&self.paths).await;
        crate::private_dir(&self.paths.data())?;
        let port_file = self.paths.data().join("ws.port");
        let _ = std::fs::remove_file(&port_file);

        let mut program = quiet(Program::new(self.paths.program()));
        program
            .args(["--device-name", &self.options.device])
            .arg("--data-dir")
            .arg(self.paths.data())
            .arg("--cache-dir")
            .arg(self.paths.cache())
            .args(["--cache-size", "1024", "--integrator-name", "zoundtrack"])
            .args(["--ws", "127.0.0.1:0"])
            .args(["--initial-volume", &format!("{:.0}", self.options.volume * 100.0)])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        if let Some(output) = &self.options.output {
            program.args(["--audio-device", output]);
        }
        let mut child = program.spawn()?;
        self.listen(&mut child, said);

        let port = loop {
            if let Some(port) = read_port(&port_file) {
                break port;
            }
            tokio::select! {
                status = child.wait() => return Ok(End::Exit(status?.code())),
                order = self.inbox.recv() => if matches!(order, None | Some(Order::Stop)) {
                    end(child).await;
                    return Ok(End::Stopped);
                },
                () = sleep(Duration::from_millis(40)) => {}
            }
        };
        let address = format!("ws://127.0.0.1:{port}");
        let (socket, _) =
            tokio_tungstenite::connect_async(address).await.map_err(std::io::Error::other)?;
        let (mut out, mut into) = socket.split();
        let mut follow = Follow::default();
        let mut playing: Option<String> = None;
        let mut second = tokio::time::interval(Duration::from_secs(1));
        second.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            tokio::select! {
                message = into.next() => match message {
                    Some(Ok(Message::Text(text))) => {
                        let Ok(event) = serde_json::from_str::<Event>(&text) else {
                            log::warn!("Soloist sent something unknown");
                            continue;
                        };
                        let login = matches!(event, Event::AuthState { logged_in: true });
                        self.change(|s| s.take(event));
                        let song = self.now().0;
                        if song != playing {
                            let unwanted = song.as_deref().and_then(|s| follow.started(s));
                            playing = song;
                            if let Some(command) = unwanted {
                                let _ = out.send(Message::text(command.text())).await;
                            }
                        }
                        if login {
                            for ask in [Command::GetState, Command::GetQueue] {
                                let _ = out.send(Message::text(ask.text())).await;
                            }
                        }
                    }
                    Some(Ok(_)) => {}
                    Some(Err(_)) | None => {
                        let status = tokio::time::timeout(Duration::from_secs(3), child.wait()).await;
                        return Ok(End::Exit(status.ok().and_then(|s| s.ok()).and_then(|s| s.code())));
                    }
                },
                order = self.inbox.recv() => match order {
                    Some(Order::Send(command)) => {
                        let _ = out.send(Message::text(command.text())).await;
                    }
                    Some(Order::Play(song)) => {
                        let command = follow.play(&song);
                        let _ = out.send(Message::text(command.text())).await;
                    }
                    Some(Order::SkipTo(song)) => {
                        let command = follow.skip_to(&song);
                        let _ = out.send(Message::text(command.text())).await;
                    }
                    Some(Order::Want(song)) => follow.want(song),
                    Some(Order::Stop) | None => {
                        end(child).await;
                        return Ok(End::Stopped);
                    }
                },
                _ = second.tick() => {
                    if let (_, Some(left)) = self.now()
                        && let Some(command) = follow.tick(left)
                    {
                        let _ = out.send(Message::text(command.text())).await;
                    }
                }
                status = child.wait() => return Ok(End::Exit(status?.code())),
            }
        }
    }

    fn now(&self) -> (Option<String>, Option<f64>) {
        let state = self.state.lock().expect("never poisoned");
        let song = state.song.as_ref();
        let clock = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0.0, |d| d.as_millis() as f64);
        let left = song.filter(|s| state.playing && !state.buffering && s.seconds > 0.0).map(|s| {
            s.seconds - state.position - ((clock - state.since) / 1000.0).max(0.0)
        });
        (song.map(|s| s.id.clone()), left)
    }

    fn listen(&self, child: &mut Child, said: Arc<Mutex<String>>) {
        let (Some(out), Some(err)) = (child.stdout.take(), child.stderr.take()) else {
            return;
        };
        let state = self.state.clone();
        tokio::spawn(async move {
            let mut out = BufReader::new(out).lines();
            let mut err = BufReader::new(err).lines();
            loop {
                let line = tokio::select! {
                    Ok(Some(line)) = out.next_line() => line,
                    Ok(Some(line)) = err.next_line() => line,
                    else => break,
                };
                if let Some(days) = days_left(&line) {
                    state.lock().expect("never poisoned").days_left = Some(days);
                }
                if let Some((_, text)) = line.split_once("Error: ") {
                    *said.lock().expect("never poisoned") = text.to_owned();
                }
            }
        });
    }
}

fn read_port(file: &std::path::Path) -> Option<u16> {
    std::fs::read_to_string(file).ok()?.trim().parse().ok()
}

fn days_left(line: &str) -> Option<u32> {
    line.split_once("expires in ")?.1.split(' ').next()?.parse().ok()
}

async fn end(mut child: Child) {
    let asked = child.id().is_some_and(ask_to_end);
    let patience = Duration::from_millis(if asked { 2500 } else { 0 });
    if tokio::time::timeout(patience, child.wait()).await.is_err() {
        let _ = child.kill().await;
    }
}

fn look_at(id: u32) -> (System, Pid) {
    let pid = Pid::from_u32(id);
    let mut system = System::new();
    let what = ProcessRefreshKind::nothing().with_exe(UpdateKind::Always);
    system.refresh_processes_specifics(ProcessesToUpdate::Some(&[pid]), true, what);
    (system, pid)
}

fn ask_to_end(id: u32) -> bool {
    let (system, pid) = look_at(id);
    system.process(pid).and_then(|p| p.kill_with(Signal::Term)).unwrap_or(false)
}

async fn end_leftover(paths: &Paths) {
    let Ok(text) = std::fs::read_to_string(paths.data().join("soloist.pid")) else {
        return;
    };
    let Ok(id) = text.trim().parse::<u32>() else {
        return;
    };
    for round in 0..30 {
        let (system, pid) = look_at(id);
        let ours = |p: &sysinfo::Process| {
            let program = std::fs::canonicalize(paths.program()).ok();
            p.exe().is_some_and(|exe| Some(exe) == program.as_deref())
        };
        let Some(process) = system.process(pid).filter(|p| ours(p)) else {
            return;
        };
        if round == 0 {
            process.kill_with(Signal::Term).unwrap_or_else(|| process.kill());
        } else if round == 25 {
            process.kill();
        }
        sleep(Duration::from_millis(100)).await;
    }
}
