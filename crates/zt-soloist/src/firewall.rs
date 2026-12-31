#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Opening {
    pub open: String,
    pub close: String,
}

pub fn opening() -> Option<Opening> {
    if !cfg!(target_os = "linux") {
        return None;
    }
    let settings = std::fs::read_to_string("/etc/ufw/ufw.conf").ok()?;
    if !settings.lines().any(|l| l.trim().eq_ignore_ascii_case("ENABLED=yes")) {
        return None;
    }
    let network = if_addrs::get_if_addrs().ok()?.into_iter().find_map(|i| match i.addr {
        if_addrs::IfAddr::V4(a) if a.ip.is_private() && i.name.starts_with(['e', 'w']) => {
            Some(network(a.ip, a.netmask))
        }
        _ => None,
    })?;
    let ports = std::fs::read_to_string("/proc/sys/net/ipv4/ip_local_port_range").ok()?;
    Some(commands(&network, &ports.split_whitespace().collect::<Vec<_>>().join(":")))
}

fn network(ip: std::net::Ipv4Addr, mask: std::net::Ipv4Addr) -> String {
    let base = std::net::Ipv4Addr::from(u32::from(ip) & u32::from(mask));
    format!("{base}/{}", u32::from(mask).count_ones())
}

fn commands(network: &str, ports: &str) -> Opening {
    let rule = format!("allow from {network} to any port {ports} proto tcp");
    Opening {
        open: format!("sudo ufw {rule} comment 'Zoundtrack pairing'"),
        close: format!("sudo ufw delete {rule}"),
    }
}
