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
