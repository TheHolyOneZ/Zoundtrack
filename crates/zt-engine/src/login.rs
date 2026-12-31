use std::time::Duration;

use anyhow::{Context, Result};
use librespot_core::{Session, SessionConfig, authentication::Credentials};
use librespot_oauth::OAuthClientBuilder;
use librespot_protocol::authentication::AuthenticationType;

const SCOPES: &[&str] = &[
    "streaming",
    "user-read-private",
    "user-library-read",
    "user-library-modify",
    "user-follow-read",
    "user-follow-modify",
    "user-read-recently-played",
    "user-top-read",
    "playlist-read",
    "playlist-read-private",
    "playlist-read-collaborative",
    "playlist-modify",
    "playlist-modify-public",
    "playlist-modify-private",
];

const PATIENCE: Duration = Duration::from_secs(20);

const DONE_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Zoundtrack</title>\
<body style=\"margin:0;height:100vh;display:grid;place-content:center;background:#0e0d0f;\
color:#ededf0;font:16px/1.5 sans-serif\"><p>Connected. You can close this tab.</p>";

pub async fn in_browser() -> Result<Credentials> {
    let config = SessionConfig::default();
    let client = OAuthClientBuilder::new(
        &config.client_id,
        "http://127.0.0.1:5588/login",
        SCOPES.to_vec(),
    )
    .open_in_browser()
    .with_custom_message(DONE_PAGE)
    .build()?;
    let token = client
        .get_access_token_async()
        .await
        .context("the login in the browser was not finished")?;
    Ok(Credentials::with_access_token(token.access_token))
}

pub async fn connect(credentials: Credentials, device: &str) -> Result<(Session, Credentials)> {
    let config = SessionConfig { device_id: device.into(), ..Default::default() };
    let session = Session::new(config, None);
    tokio::time::timeout(PATIENCE, session.connect(credentials, false))
        .await
        .context("no answer from Spotify")??;
    let again = Credentials {
        username: Some(session.username()),
        auth_type: AuthenticationType::AUTHENTICATION_STORED_SPOTIFY_CREDENTIALS,
        auth_data: session.auth_data(),
    };
    Ok((session, again))
}
