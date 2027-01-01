use std::{fs, io, path::PathBuf};

pub const APP: &str = "eu.zsync.zoundtrack";
const WINDOW: &str = "zoundtrack";
const ICON: &[u8] = include_bytes!("../icons/128x128@2x.png");

fn home(variable: &str, usual: &str) -> Option<PathBuf> {
    std::env::var_os(variable)
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(usual)))
}

fn program() -> Option<PathBuf> {
    std::env::var_os("APPIMAGE").map(PathBuf::from).or_else(|| std::env::current_exe().ok())
}

const DRAWING: &str = "WEBKIT_SKIA_ENABLE_CPU_RENDERING";
const OURS: &str = "ZOUNDTRACK_LIGHT";
const AFTER: &str = "ZOUNDTRACK_AFTER";

fn light_file() -> Option<PathBuf> {
    Some(home("XDG_DATA_HOME", ".local/share")?.join(APP).join("less-video-memory"))
}

fn turn(wanted: bool, set: bool, ours: bool) -> Option<bool> {
    match (wanted, set, ours) {
        (true, false, _) => Some(true),
        (false, true, true) => Some(false),
        _ => None,
    }
}

pub fn prepare() {
    use std::{os::unix::process::CommandExt, time::Duration};
    let before = std::env::var(AFTER).ok().and_then(|p| p.parse::<u32>().ok());
    if let Some(before) = before {
        let before = PathBuf::from(format!("/proc/{before}"));
        for _ in 0..200 {
            if !before.exists() {
                break;
            }
            std::thread::sleep(Duration::from_millis(25));
        }
    }
    let wanted = light_file().is_some_and(|f| f.exists());
    let set = std::env::var_os(DRAWING).is_some();
    let turn = turn(wanted, set, std::env::var_os(OURS).is_some());
    if turn.is_none() && before.is_none() {
        return;
    }
    let Ok(program) = std::env::current_exe() else { return };
    let mut all = std::env::args_os();
    let name = all.next().unwrap_or_else(|| program.clone().into());
    let mut next = std::process::Command::new(program);
    next.arg0(name).args(all).env_remove(AFTER);
    match turn {
        Some(true) => next.env(DRAWING, "1").env(OURS, "1"),
        Some(false) => next.env_remove(DRAWING).env_remove(OURS),
        None => &mut next,
    };
    let failed = next.exec();
    log::warn!("Zoundtrack goes on as it was started: {failed}");
}

pub fn light(on: Option<bool>) -> io::Result<(bool, bool)> {
    let file = light_file().ok_or(io::ErrorKind::NotFound)?;
    match on {
        Some(true) => {
            fs::create_dir_all(file.parent().ok_or(io::ErrorKind::NotFound)?)?;
            fs::write(&file, "")?;
        }
        Some(false) if file.exists() => fs::remove_file(&file)?,
        _ => {}
    }
    Ok((file.exists(), std::env::var(DRAWING).is_ok_and(|v| v != "0")))
}

pub fn start_again() {
    let Some(program) = program() else { return };
    let _ = std::process::Command::new(program).env(AFTER, std::process::id().to_string()).spawn();
}

fn quoted(path: &str) -> String {
    let mut out = String::from("\"");
    for c in path.chars() {
        match c {
            '\\' => out.push_str("\\\\\\\\"),
            '"' | '`' | '$' => {
                out.push_str("\\\\");
                out.push(c);
            }
            '%' => out.push_str("%%"),
            _ => out.push(c),
        }
    }
    out.push('"');
    out
}

fn entry(more: &str, arguments: &str) -> Option<String> {
    let program = quoted(program()?.to_str()?);
    Some(format!(
        "[Desktop Entry]\nType=Application\nName=Zoundtrack\nExec={program}{arguments}\nIcon={APP}\n{more}"
    ))
}

fn keep(file: PathBuf, content: &[u8]) -> io::Result<()> {
    if fs::read(&file).is_ok_and(|old| old == content) {
        return Ok(());
    }
    if let Some(folder) = file.parent() {
        fs::create_dir_all(folder)?;
    }
    fs::write(file, content)
}

pub fn introduce() -> Option<()> {
    let data = home("XDG_DATA_HOME", ".local/share")?;
    let icon = data.join(format!("icons/hicolor/256x256/apps/{APP}.png"));
    keep(icon, ICON).ok()?;
    let text = entry("NoDisplay=true\nStartupWMClass=zoundtrack\n", "")?;
    keep(data.join(format!("applications/{APP}.desktop")), text.as_bytes()).ok()?;
    if !std::env::current_exe().is_ok_and(|p| p.starts_with("/usr")) {
        keep(data.join(format!("applications/{WINDOW}.desktop")), text.as_bytes()).ok()?;
    }
    Some(())
}

fn start_file() -> Option<PathBuf> {
    Some(home("XDG_CONFIG_HOME", ".config")?.join("autostart/Zoundtrack.desktop"))
}

pub fn starts() -> bool {
    start_file()
        .and_then(|f| fs::read_to_string(f).ok())
        .is_some_and(|text| !text.lines().any(|l| l.trim() == "Hidden=true"))
}

pub fn start_with_computer(on: bool) -> io::Result<()> {
    let nowhere = || io::Error::from(io::ErrorKind::NotFound);
    let file = start_file().ok_or_else(nowhere)?;
    if on {
        let arguments = format!(" {}", crate::system::HIDDEN);
        let text = entry("X-GNOME-Autostart-enabled=true\n", &arguments).ok_or_else(nowhere)?;
        return keep(file, text.as_bytes());
    }
    match fs::remove_file(file) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

pub async fn shows_tray() -> bool {
    async fn ask() -> ashpd::zbus::Result<bool> {
        let bus = ashpd::zbus::Connection::session().await?;
        let watcher = ashpd::zbus::Proxy::new(
            &bus,
            "org.kde.StatusNotifierWatcher",
            "/StatusNotifierWatcher",
            "org.kde.StatusNotifierWatcher",
        )
        .await?;
        watcher.get_property("IsStatusNotifierHostRegistered").await
    }
    ask().await.unwrap_or(false)
}
