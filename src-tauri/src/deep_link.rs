use std::fs;
use std::path::PathBuf;
use std::time::Duration;

use reqwest::Url;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OAuthDeepLinkPayload {
    pub raw_url: String,
    pub code: String,
    pub error: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IpcEndpointInfo {
    pub port: u16,
    pub token: String,
    pub pid: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeepLinkForwardRequest {
    pub token: String,
    pub url: String,
}

fn ipc_file_path() -> PathBuf {
    let base = dirs::data_local_dir()
        .or_else(dirs::data_dir)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("IndoF1");
    let _ = fs::create_dir_all(&base);
    base.join("ipc.json")
}

pub fn generate_ipc_token() -> String {
    format!(
        "{}{}",
        Uuid::new_v4().simple(),
        Uuid::new_v4().simple()
    )
}

/// Constant-time string equality check to prevent timing attacks on local IPC/proxy tokens.
pub fn ct_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (&x, &y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn save_ipc_endpoint(port: u16, token: &str) {
    let info = IpcEndpointInfo {
        port,
        token: token.to_string(),
        pid: std::process::id(),
    };
    if let Ok(json) = serde_json::to_string(&info) {
        let _ = fs::write(ipc_file_path(), json);
    }
}

pub fn clear_ipc_endpoint_if_self() {
    let path = ipc_file_path();
    let Ok(raw) = fs::read_to_string(&path) else {
        return;
    };
    let Ok(info) = serde_json::from_str::<IpcEndpointInfo>(&raw) else {
        return;
    };
    if info.pid == std::process::id() {
        let _ = fs::remove_file(&path);
    }
}

pub fn find_deep_link_arg<I, S>(args: I) -> Option<String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    for arg in args {
        let trimmed = arg.as_ref().trim().trim_matches('"');
        if trimmed.len() >= 9 && trimmed[..9].eq_ignore_ascii_case("indof1://") {
            return Some(trimmed.to_string());
        }
    }
    None
}

pub fn parse_indof1_oauth_url(raw_url: &str) -> Option<OAuthDeepLinkPayload> {
    let trimmed = raw_url.trim().trim_matches('"');
    let parsed = Url::parse(trimmed).ok()?;
    if !parsed.scheme().eq_ignore_ascii_case("indof1") {
        return None;
    }

    let mut code = String::new();
    let mut error = String::new();
    let mut error_desc = String::new();

    for (k, v) in parsed.query_pairs() {
        let key = k.trim().to_ascii_lowercase();
        let val = v.trim();
        if key == "code" && !val.is_empty() {
            code = val.to_string();
        } else if key == "error" && !val.is_empty() {
            error = val.to_string();
        } else if (key == "error_description" || key == "message") && !val.is_empty() {
            error_desc = val.to_string();
        }
    }

    let combined_error = if !error_desc.is_empty() {
        error_desc
    } else {
        error
    };

    if code.is_empty() && combined_error.is_empty() {
        return None;
    }

    Some(OAuthDeepLinkPayload {
        raw_url: trimmed.to_string(),
        code,
        error: combined_error,
    })
}

/// If another IndoF1 instance is already running, forward the `indof1://` callback URL
/// to its local IPC server so the existing window handles login automatically without
/// spawning a duplicate window. Returns `true` if forwarded successfully.
pub fn try_forward_deep_link_to_running_instance(deep_link_url: &str) -> bool {
    let Ok(raw) = fs::read_to_string(ipc_file_path()) else {
        return false;
    };
    let Ok(info) = serde_json::from_str::<IpcEndpointInfo>(&raw) else {
        return false;
    };
    if info.port == 0 || info.token.is_empty() {
        return false;
    }

    let Ok(client) = reqwest::blocking::Client::builder()
        .connect_timeout(Duration::from_millis(800))
        .timeout(Duration::from_secs(2))
        .no_proxy()
        .build()
    else {
        return false;
    };

    let endpoint = format!("http://127.0.0.1:{}/ipc/deep-link", info.port);
    let req = DeepLinkForwardRequest {
        token: info.token,
        url: deep_link_url.to_string(),
    };

    match client.post(&endpoint).json(&req).send() {
        Ok(resp) => resp.status().is_success(),
        Err(_) => false,
    }
}

/// Register (or refresh) the `indof1://` custom URL protocol handler in Windows
/// `HKEY_CURRENT_USER\Software\Classes\indof1` (requires no admin privileges).
#[cfg(target_os = "windows")]
pub fn register_indof1_protocol() {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let Ok(exe_path) = std::env::current_exe() else {
        return;
    };
    let exe_str = exe_path.to_string_lossy().to_string();
    if exe_str.is_empty() || exe_str.contains('"') || exe_str.chars().any(|c| c.is_control()) {
        return;
    }

    let command_val = format!("\"{exe_str}\" \"%1\"");
    let icon_val = format!("\"{exe_str}\",0");

    let run_reg = |args: &[&str]| {
        let _ = std::process::Command::new("reg.exe")
            .args(args)
            .creation_flags(CREATE_NO_WINDOW)
            .status();
    };

    run_reg(&[
        "add",
        r"HKCU\Software\Classes\indof1",
        "/ve",
        "/t",
        "REG_SZ",
        "/d",
        "URL:IndoF1 Protocol",
        "/f",
    ]);
    run_reg(&[
        "add",
        r"HKCU\Software\Classes\indof1",
        "/v",
        "URL Protocol",
        "/t",
        "REG_SZ",
        "/d",
        "",
        "/f",
    ]);
    run_reg(&[
        "add",
        r"HKCU\Software\Classes\indof1\DefaultIcon",
        "/ve",
        "/t",
        "REG_SZ",
        "/d",
        &icon_val,
        "/f",
    ]);
    run_reg(&[
        "add",
        r"HKCU\Software\Classes\indof1\shell\open\command",
        "/ve",
        "/t",
        "REG_SZ",
        "/d",
        &command_val,
        "/f",
    ]);
}

#[cfg(not(target_os = "windows"))]
pub fn register_indof1_protocol() {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_google_oauth_code_from_indof1_deep_link() {
        let parsed = parse_indof1_oauth_url(
            "indof1://auth/complete?code=abc123_XYZ-9.token&state=ok",
        )
        .expect("should parse valid indof1 deep link");
        assert_eq!(parsed.code, "abc123_XYZ-9.token");
        assert!(parsed.error.is_empty());
    }

    #[test]
    fn extracts_oauth_error_from_indof1_deep_link() {
        let parsed = parse_indof1_oauth_url(
            "indof1://auth/complete?error=access_denied&error_description=Login%20dibatalkan",
        )
        .expect("should parse error deep link");
        assert!(parsed.code.is_empty());
        assert_eq!(parsed.error, "Login dibatalkan");
    }

    #[test]
    fn finds_deep_link_case_insensitively_in_args() {
        let args = vec![
            "IndoF1.exe",
            "\"INDOF1://auth/complete?code=TESTCODE\"",
        ];
        let found = find_deep_link_arg(args);
        assert_eq!(
            found.as_deref(),
            Some("INDOF1://auth/complete?code=TESTCODE")
        );
    }

    #[test]
    fn ignores_non_indof1_urls() {
        assert!(parse_indof1_oauth_url("https://app.nontonf1.my.id/auth?code=123").is_none());
        assert!(parse_indof1_oauth_url("indof1://auth/complete").is_none());
    }
}
