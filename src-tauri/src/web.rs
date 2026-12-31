use std::sync::Mutex;

use tauri::State as Shared;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
};

const PAGE: &str = include_str!("../web/player.html");

#[derive(Default)]
pub struct Web(Mutex<Option<String>>);

fn page() -> String {
    #[cfg(debug_assertions)]
    if let Some(text) = std::env::var_os("ZT_WEB_FAKE").and_then(|f| std::fs::read_to_string(f).ok()) {
        return text;
    }
    PAGE.into()
}

#[tauri::command]
pub async fn web_player(web: Shared<'_, Web>) -> Result<String, String> {
    if let Some(known) = web.0.lock().expect("never poisoned").clone() {
        return Ok(known);
    }
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let word = uuid::Uuid::new_v4().simple().to_string();
    let address = format!("http://localhost:{port}/{word}");
    if let Ok(newer) = TcpListener::bind(("::1", port)).await {
        tauri::async_runtime::spawn(serve(newer, word.clone(), port));
    }
    tauri::async_runtime::spawn(serve(listener, word, port));
    *web.0.lock().expect("never poisoned") = Some(address.clone());
    Ok(address)
}

async fn serve(listener: TcpListener, word: String, port: u16) {
    while let Ok((stream, _)) = listener.accept().await {
        let word = word.clone();
        tauri::async_runtime::spawn(async move {
            let _ = tokio::time::timeout(
                std::time::Duration::from_secs(5),
                answer(stream, &word, port),
            )
            .await;
        });
    }
}

fn is_ours(request: &str, word: &str, port: u16) -> bool {
    let mut lines = request.split("\r\n");
    let first = lines.next().unwrap_or_default();
    let host = lines.find_map(|l| {
        let (name, value) = l.split_once(':')?;
        name.eq_ignore_ascii_case("host").then(|| value.trim())
    });
    first == format!("GET /{word} HTTP/1.1") && host == Some(&format!("localhost:{port}"))
}

async fn answer(mut stream: TcpStream, word: &str, port: u16) -> std::io::Result<()> {
    let mut request = Vec::new();
    let mut part = [0; 2048];
    while !request.windows(4).any(|w| w == b"\r\n\r\n") {
        let read = stream.read(&mut part).await?;
        if read == 0 || request.len() > 16_000 {
            return Ok(());
        }
        request.extend_from_slice(&part[..read]);
    }
    let (status, body) = if is_ours(&String::from_utf8_lossy(&request), word, port) {
        ("200 OK", page())
    } else {
        ("404 Not Found", String::new())
    };
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\
         Cache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n\
         Referrer-Policy: strict-origin-when-cross-origin\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(head.as_bytes()).await?;
    stream.write_all(body.as_bytes()).await?;
    stream.shutdown().await
}
