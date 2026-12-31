use std::{
    io::{BufRead, BufReader, Write},
    process::{Child, ChildStdin, Command, Stdio},
    sync::Mutex,
};

use serde_json::Value;

struct Running {
    child: Child,
    input: ChildStdin,
}

impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[derive(Default)]
pub struct Helper(Mutex<Option<Running>>);

fn has_x11() -> bool {
    !cfg!(target_os = "linux") || std::env::var_os("DISPLAY").is_some()
}

impl Helper {
    pub fn runs(&self) -> bool {
        self.0.lock().expect("never poisoned").is_some()
    }

    pub fn start(
        &self,
        argument: &str,
        more: &[String],
        hear: impl Fn(Option<Value>) + Send + 'static,
    ) -> Result<(), String> {
        if !has_x11() {
            return Err("no X11".into());
        }
        let program = std::env::current_exe().map_err(|e| e.to_string())?;
        let mut command = Command::new(program);
        #[cfg(debug_assertions)]
        command.env_remove("ZT_REMOTE");
        let mut child = command
            .arg(argument)
            .args(more)
            .env("GDK_BACKEND", "x11")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| e.to_string())?;
        let input = child.stdin.take().ok_or("no input")?;
        let output = child.stdout.take().ok_or("no output")?;
        *self.0.lock().expect("never poisoned") = Some(Running { child, input });
        std::thread::spawn(move || {
            for line in BufReader::new(output).lines().map_while(Result::ok) {
                if let Ok(message) = serde_json::from_str(&line) {
                    hear(Some(message));
                }
            }
            hear(None);
        });
        Ok(())
    }

    pub fn tell(&self, message: &Value) -> bool {
        let mut kept = self.0.lock().expect("never poisoned");
        let Some(running) = kept.as_mut() else { return false };
        writeln!(running.input, "{message}").and_then(|()| running.input.flush()).is_ok()
    }

    pub fn sweep(&self) -> bool {
        let mut kept = self.0.lock().expect("never poisoned");
        let ended = kept.as_mut().is_some_and(|r| !matches!(r.child.try_wait(), Ok(None)));
        if ended {
            *kept = None;
        }
        ended
    }

    pub fn stop(&self) {
        let running = self.0.lock().expect("never poisoned").take();
        drop(running);
    }
}

pub fn say(message: &Value) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{message}").and_then(|()| out.flush());
}

pub fn listen(mut take: impl FnMut(Value)) {
    for line in std::io::stdin().lines().map_while(Result::ok) {
        if let Ok(message) = serde_json::from_str(&line) {
            take(message);
        }
    }
}
