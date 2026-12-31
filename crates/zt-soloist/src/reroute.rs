use std::{collections::HashSet, process::Stdio};

use serde_json::Value;
use tokio::process::Command;

async fn output(program: &str, args: &[&str]) -> Option<Vec<u8>> {
    let run = Command::new(program).args(args).stdin(Stdio::null()).kill_on_drop(true).output();
    run.await.ok().filter(|o| o.status.success()).map(|o| o.stdout)
}

fn belongs(mut process: u64, parent: u64) -> bool {
    for _ in 0..8 {
        if process == parent {
            return true;
        }
        let Ok(stat) = std::fs::read_to_string(format!("/proc/{process}/stat")) else { break };
        let Some((_, rest)) = stat.rsplit_once(')') else { break };
        match rest.split_whitespace().nth(1).and_then(|p| p.parse().ok()) {
            Some(next) if next > 1 => process = next,
            _ => break,
        }
    }
    false
}

fn streams(all: &[Value], ours: impl Fn(u64) -> bool) -> Vec<u64> {
    let props = |o: &Value| o["info"]["props"].clone();
    let number = |v: &Value| v.as_u64().or_else(|| v.as_str()?.parse().ok());
    let clients: HashSet<u64> = all
        .iter()
        .filter(|o| o["type"].as_str().is_some_and(|t| t.ends_with(":Client")))
        .filter(|o| {
            let p = props(o);
            ["application.process.id", "pipewire.sec.pid"].iter().any(|k| number(&p[*k]).is_some_and(&ours))
        })
        .filter_map(|o| o["id"].as_u64())
        .collect();
    all.iter()
        .filter(|o| {
            let p = props(o);
            p["media.class"] == "Stream/Output/Audio"
                && (number(&p["application.process.id"]).is_some_and(&ours)
                    || number(&p["client.id"]).is_some_and(|c| clients.contains(&c)))
        })
        .filter_map(|o| o["id"].as_u64())
        .collect()
}

pub async fn through(sink: &str) -> usize {
    let Some(all) = output("pw-dump", &[]).await else { return 0 };
    let Ok(all) = serde_json::from_slice::<Vec<Value>>(&all) else { return 0 };
    let me = u64::from(std::process::id());
    let web = |p: u64| {
        let name = std::fs::read_to_string(format!("/proc/{p}/comm")).unwrap_or_default();
        p != me && name.starts_with("WebKit") && belongs(p, me)
    };
    let found = streams(&all, web);
    let mut moved = 0;
    for id in found {
        let id = id.to_string();
        let ask = ["-n", "default", id.as_str(), "target.object", sink, "Spa:String"];
        moved += usize::from(output("pw-metadata", &ask).await.is_some());
    }
    moved
}
