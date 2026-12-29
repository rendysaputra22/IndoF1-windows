use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

use crate::core::IndoF1Core;
use crate::updater;

#[derive(Debug, Default, Serialize, Deserialize)]
struct NotifState {
    last_announcement_hash: String,
    last_notified_version_code: i32,
}

fn notif_state_path() -> PathBuf {
    let base = dirs::data_local_dir()
        .or_else(dirs::data_dir)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("IndoF1");
    let _ = fs::create_dir_all(&base);
    base.join("notif_state.json")
}

fn load_state() -> NotifState {
    let path = notif_state_path();
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_state(state: &NotifState) {
    let path = notif_state_path();
    if let Ok(json) = serde_json::to_string_pretty(state) {
        let _ = fs::write(path, json);
    }
}

fn xml_escape(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn hash_text(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    format!("{:x}", hasher.finalize())
}

/// Show a native Windows 10/11 Toast Notification without requiring extra native C++ deps.
pub fn show_windows_toast(title: &str, body: &str) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;

        let safe_title = xml_escape(title.trim());
        let safe_body = xml_escape(body.trim());
        let ps_script = format!(
            "$ErrorActionPreference='SilentlyContinue';\
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null;\
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null;\
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument;\
$xml.LoadXml('<toast><visual><binding template=\"ToastGeneric\"><text>{safe_title}</text><text>{safe_body}</text></binding></visual></toast>');\
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml);\
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('IndoF1').Show($toast);"
        );

        let utf16: Vec<u8> = ps_script
            .encode_utf16()
            .flat_map(|u| u.to_le_bytes())
            .collect();
        let encoded = base64::engine::general_purpose::STANDARD.encode(utf16);

        let _ = std::process::Command::new("powershell.exe")
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-WindowStyle",
                "Hidden",
                "-EncodedCommand",
                &encoded,
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("osascript")
            .args([
                "-e",
                "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run",
                "--",
                title.trim(),
                body.trim(),
            ])
            .spawn();
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = (title, body);
    }
}

/// Starts a lightweight background watcher that polls admin announcements every 60s
/// and desktop updates every 30m, delivering native Windows Toast Notifications even
/// while the main window is hidden in the System Tray.
pub fn start_background_watcher(core: Arc<IndoF1Core>, app: AppHandle) {
    std::thread::Builder::new()
        .name("indof1-notif-watcher".to_string())
        .spawn(move || {
            let mut state = load_state();
            let mut tick: u64 = 0;

            // Brief delay so initial startup stays snappy
            std::thread::sleep(Duration::from_secs(6));

            loop {
                // 1. Poll Admin Announcement every 60 seconds
                if let Ok(raw) = core.get_announcement() {
                    if let Ok(val) = serde_json::from_str::<Value>(&raw.body_json) {
                        if let Some(ann) = val.get("announcement").filter(|v| v.is_object()) {
                            let enabled = ann.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false);
                            let title = ann
                                .get("title")
                                .and_then(|v| v.as_str())
                                .unwrap_or("Pengumuman INDOF1")
                                .trim();
                            let message = ann
                                .get("message")
                                .and_then(|v| v.as_str())
                                .unwrap_or("")
                                .trim();
                            let badge = ann
                                .get("badge")
                                .and_then(|v| v.as_str())
                                .unwrap_or("")
                                .trim();

                            if enabled && (!title.is_empty() || !message.is_empty()) {
                                let sig = hash_text(&format!("{badge}|{title}|{message}"));
                                if sig != state.last_announcement_hash {
                                    let first_run = state.last_announcement_hash.is_empty();
                                    state.last_announcement_hash = sig;
                                    save_state(&state);
                                    if !first_run {
                                        let toast_title = if title.is_empty() {
                                            "Pengumuman INDOF1".to_string()
                                        } else {
                                            format!("INDOF1: {title}")
                                        };
                                        show_windows_toast(&toast_title, message);
                                        let _ = app.emit("admin-announcement", ann.clone());
                                    }
                                }
                            }
                        }
                    }
                }

                // 2. Poll Desktop Update every 30 ticks (~30 minutes)
                if tick % 30 == 0 {
                    if let Ok(info) = updater::check_windows_update(&core) {
                        if info.has_update && info.latest_version_code > state.last_notified_version_code {
                            state.last_notified_version_code = info.latest_version_code;
                            save_state(&state);
                            let ver_label = if info.latest_version.is_empty() {
                                format!("v{}", info.latest_version_code)
                            } else {
                                format!("v{}", info.latest_version.trim_start_matches('v'))
                            };
                            show_windows_toast(
                                &format!("Update INDOF1 Desktop {ver_label} Tersedia"),
                                "Buka INDOF1 dari System Tray untuk mengunduh pembaruan terbaru.",
                            );
                        }
                    }
                }

                tick = tick.wrapping_add(1);
                std::thread::sleep(Duration::from_secs(60));
            }
        })
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn xml_escape_sanitizes_special_chars() {
        assert_eq!(xml_escape("F1 <Live> & \"GP\""), "F1 &lt;Live&gt; &amp; &quot;GP&quot;");
    }
}
