use std::process::Stdio;

use tokio::{io::AsyncWriteExt, process::Command};

use crate::{Paths, Problem};

pub const PAGE: &str = "https://developer.spotify.com/dashboard/soloist";

pub fn saved(paths: &Paths) -> bool {
    paths.data().join("credentials").join("api_key").is_file()
}

fn clean(key: &str) -> Result<&str, Problem> {
    let key = key.trim().trim_matches(['"', '\'']).trim();
    let fine = (1..=4096).contains(&key.len()) && key.bytes().all(|b| b.is_ascii_graphic());
    if fine { Ok(key) } else { Err(Problem::KeyFormat) }
}

pub async fn save(paths: &Paths, key: &str) -> Result<(), Problem> {
    let key = clean(key)?;
    if !paths.installed() {
        return Err(Problem::NotInstalled);
    }
    crate::private_dir(&paths.root)?;
    crate::private_dir(&paths.data())?;
    let mut child = quiet(Command::new(paths.program()))
        .arg("setup-api-key")
        .arg("--data-dir")
        .arg(paths.data())
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()?;
    let mut input = child.stdin.take().expect("the input is a pipe");
    input.write_all(key.as_bytes()).await?;
    input.write_all(b"\n").await?;
    drop(input);
    let done = tokio::time::timeout(std::time::Duration::from_secs(20), child.wait()).await;
    match done {
        Ok(Ok(status)) if status.success() && saved(paths) => Ok(()),
        _ => Err(Problem::System("Soloist did not accept the key".into())),
    }
}

pub fn forget(paths: &Paths) -> std::io::Result<()> {
    match std::fs::remove_dir_all(paths.data()) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

#[cfg_attr(not(windows), allow(unused_mut))]
pub(crate) fn quiet(mut command: Command) -> Command {
    #[cfg(windows)]
    command.creation_flags(0x0800_0000);
    command
}
