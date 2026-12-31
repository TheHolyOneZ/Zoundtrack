use std::{
    io::Read,
    path::Path,
    time::Duration,
};

use futures_util::StreamExt;

use crate::{Paths, Problem};

pub const PAGE: &str =
    "https://developer.spotify.com/personal/documentation/soloist/reference/downloads-and-updates";
const SERVER: &str = "https://soloist-builds.spotifycdn.com";
const MOST: u64 = 200 * 1024 * 1024;

fn archive() -> Option<&'static str> {
    Some(match (std::env::consts::OS, std::env::consts::ARCH) {
        ("linux", "x86_64") => "soloist_release_x86_64.tar.gz",
        ("linux", "aarch64") => "soloist_release_arm64.tar.gz",
        ("linux", "arm") => "soloist_release_arm32.tar.gz",
        ("macos", "aarch64") => "soloist_release_osx_arm64.tar.gz",
        ("windows", "x86_64") => "soloist_release_windows_x86_64.zip",
        _ => return None,
    })
}

pub fn available() -> bool {
    archive().is_some()
}

pub async fn download(paths: &Paths, tell: impl Fn(u64, Option<u64>)) -> Result<(), Problem> {
    let name = archive().ok_or(Problem::NoVersion)?;
    let client = reqwest::Client::builder()
        .https_only(true)
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| Problem::System(e.to_string()))?;
    let answer = client
        .get(format!("{SERVER}/{name}"))
        .send()
        .await
        .and_then(|a| a.error_for_status())
        .map_err(|_| Problem::Offline)?;
    let total = answer.content_length();
    let mut bytes = Vec::with_capacity(total.unwrap_or(0).min(MOST) as usize);
    let mut stream = answer.bytes_stream();
    while let Some(part) = stream.next().await {
        bytes.extend_from_slice(&part.map_err(|_| Problem::Offline)?);
        if bytes.len() as u64 > MOST {
            return Err(Problem::WrongFile);
        }
        tell(bytes.len() as u64, total);
    }
    unpack(paths, bytes).await
}

pub async fn from_file(paths: &Paths, file: &Path) -> Result<(), Problem> {
    if tokio::fs::metadata(file).await?.len() > MOST {
        return Err(Problem::WrongFile);
    }
    unpack(paths, tokio::fs::read(file).await?).await
}

fn program_in(bytes: &[u8]) -> Result<Vec<u8>, Problem> {
    let is_program = |path: &Path| {
        matches!(path.file_name().and_then(|n| n.to_str()), Some("soloist" | "soloist.exe"))
    };
    let mut out = Vec::new();
    if bytes.starts_with(b"PK") {
        let mut zip =
            zip::ZipArchive::new(std::io::Cursor::new(bytes)).map_err(|_| Problem::WrongFile)?;
        for i in 0..zip.len() {
            let file = zip.by_index(i).map_err(|_| Problem::WrongFile)?;
            if file.is_file() && is_program(Path::new(file.name())) {
                file.take(MOST).read_to_end(&mut out).map_err(|_| Problem::WrongFile)?;
                return Ok(out);
            }
        }
    } else if bytes.starts_with(&[0x1f, 0x8b]) {
        let mut tar = tar::Archive::new(flate2::read::GzDecoder::new(bytes));
        for file in tar.entries().map_err(|_| Problem::WrongFile)? {
            let file = file.map_err(|_| Problem::WrongFile)?;
            let ours = file.path().is_ok_and(|p| is_program(&p));
            if ours && file.header().entry_type().is_file() {
                file.take(MOST).read_to_end(&mut out).map_err(|_| Problem::WrongFile)?;
                return Ok(out);
            }
        }
    }
    Err(Problem::WrongFile)
}

async fn unpack(paths: &Paths, bytes: Vec<u8>) -> Result<(), Problem> {
    let paths = paths.clone();
    tokio::task::spawn_blocking(move || {
        let program = program_in(&bytes)?;
        crate::private_dir(&paths.root)?;
        let target = paths.program();
        let folder = target.parent().expect("the program lies in a folder");
        std::fs::create_dir_all(folder)?;
        let fresh = folder.join(format!("new-{}", target.file_name().unwrap().to_string_lossy()));
        std::fs::write(&fresh, program)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&fresh, std::fs::Permissions::from_mode(0o755))?;
        }
        let mut test = std::process::Command::new(&fresh);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            test.creation_flags(0x0800_0000);
        }
        let works = test
            .arg("--version")
            .output()
            .is_ok_and(|o| o.status.success() && o.stdout.starts_with(b"soloist "));
        if !works {
            let _ = std::fs::remove_file(&fresh);
            return Err(Problem::WrongFile);
        }
        std::fs::rename(fresh, target)?;
        Ok(())
    })
    .await
    .map_err(|e| Problem::System(e.to_string()))?
}
