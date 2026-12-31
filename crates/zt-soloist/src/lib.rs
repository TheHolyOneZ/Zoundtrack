pub mod equalizer;
pub mod firewall;
pub mod follow;
pub mod install;
pub mod key;
pub mod protocol;
pub mod reroute;
pub mod run;
pub mod spectrum;
pub mod state;

use std::path::{Path, PathBuf};

#[derive(Clone, Debug)]
pub struct Paths {
    pub root: PathBuf,
}

impl Paths {
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }
    pub fn program(&self) -> PathBuf {
        let name = if cfg!(windows) { "soloist.exe" } else { "soloist" };
        self.root.join("bin").join(name)
    }
    pub fn data(&self) -> PathBuf {
        self.root.join("data")
    }
    pub fn cache(&self) -> PathBuf {
        self.root.join("cache")
    }
    pub fn installed(&self) -> bool {
        self.program().is_file()
    }
}

pub(crate) fn private_dir(path: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Problem {
    Offline,
    WrongFile,
    NoVersion,
    KeyFormat,
    NotInstalled,
    System(String),
}

impl From<std::io::Error> for Problem {
    fn from(e: std::io::Error) -> Self {
        Problem::System(e.to_string())
    }
}
