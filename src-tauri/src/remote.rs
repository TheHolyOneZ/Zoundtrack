use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
};

use tauri::{AppHandle, LogicalSize, Manager};

pub fn listen(app: &AppHandle, variable: &str, window: &'static str) {
    let Some(port) = std::env::var(variable).ok().and_then(|p| p.parse::<u16>().ok()) else {
        return;
    };
    let app = app.clone();
    std::thread::spawn(move || {
        let listener = TcpListener::bind(("127.0.0.1", port)).expect("the port is free");
        for stream in listener.incoming().flatten() {
            let _ = answer(&app, window, stream);
        }
    });
}

fn answer(app: &AppHandle, window: &str, mut stream: TcpStream) -> std::io::Result<()> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut first = String::new();
    reader.read_line(&mut first)?;
    let (mut length, mut ours) = (0, false);
    loop {
        let mut line = String::new();
        reader.read_line(&mut line)?;
        let line = line.trim().to_ascii_lowercase();
        if line.is_empty() {
            break;
        }
        if let Some(n) = line.strip_prefix("content-length:") {
            length = n.trim().parse().unwrap_or(0);
        }
        ours |= line == "x-zoundtrack: test";
    }
    let mut body = vec![0; length];
    reader.read_exact(&mut body)?;
    let body = String::from_utf8_lossy(&body).into_owned();
    let window = app.get_webview_window(window);
    if let (true, Some(window), Some("/ask")) = (ours, &window, first.split(' ').nth(1)) {
        let (tell, told) = std::sync::mpsc::channel();
        let _ = window.eval_with_callback(body, move |value| drop(tell.send(value)));
        let value = told.recv_timeout(std::time::Duration::from_secs(4)).unwrap_or_default();
        return write!(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{value}",
            value.len()
        );
    }
    let done = match (ours, window, first.split(' ').nth(1)) {
        (true, Some(window), Some("/eval")) => window.eval(body).is_ok(),
        (true, Some(window), Some("/size")) => {
            let mut parts = body.split(' ').filter_map(|n| n.parse::<f64>().ok());
            match (parts.next(), parts.next()) {
                (Some(w), Some(h)) => window.set_size(LogicalSize::new(w, h)).is_ok(),
                _ => false,
            }
        }
        _ => false,
    };
    let status = if done { "200 OK" } else { "400 Bad Request" };
    write!(stream, "HTTP/1.1 {status}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
}
