use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use reqwest::Url;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

use crate::core::{IndoF1Core, APP_CLIENT_HEADER};

pub const CURRENT_VERSION_CODE: i32 = 3;
pub const CURRENT_VERSION_NAME: &str = env!("CARGO_PKG_VERSION");
const MAX_INSTALLER_BYTES: u64 = 150 * 1024 * 1024; // 150 MB safety cap

pub fn current_platform() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "windows"
    }
    #[cfg(target_os = "macos")]
    {
        "macos"
    }
    #[cfg(target_os = "linux")]
    {
        "linux"
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        "windows"
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowsUpdateInfo {
    pub ok: bool,
    pub available: bool,
    pub has_update: bool,
    pub platform: String,
    pub current_version_code: i32,
    pub current_version_name: String,
    pub latest_version: String,
    pub latest_version_code: i32,
    pub min_supported_version_code: i32,
    pub force_update: bool,
    pub mandatory: bool,
    pub title: String,
    pub release_notes: String,
    pub pub_date: String,
    pub download_url: String,
    pub file_name: String,
    pub file_size_bytes: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateProgressEvent {
    pub stage: String, // "downloading" | "verifying" | "ready" | "error" | "cancelled"
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub progress: f32,
    pub file_path: String,
    pub message: String,
}

pub struct UpdaterState {
    pub cancel_flag: Arc<AtomicBool>,
}

impl UpdaterState {
    pub fn new() -> Self {
        cleanup_old_updates();
        Self {
            cancel_flag: Arc::new(AtomicBool::new(false)),
        }
    }
}

fn updates_dir() -> PathBuf {
    let base = dirs::data_local_dir()
        .or_else(dirs::data_dir)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("IndoF1")
        .join("updates");
    let _ = fs::create_dir_all(&base);
    base
}

pub fn cleanup_old_updates() {
    let dir = updates_dir();
    let Ok(entries) = fs::read_dir(&dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = path.file_name().and_then(|s| s.to_str()).unwrap_or("");
        if name.ends_with(".part") || name.ends_with(".cmd") {
            let _ = fs::remove_file(&path);
        }
    }
}

fn str_field(v: &Value, keys: &[&str]) -> String {
    for k in keys {
        if let Some(s) = v.get(*k).and_then(|x| x.as_str()) {
            let t = s.trim();
            if !t.is_empty() {
                return t.to_string();
            }
        }
    }
    String::new()
}

fn i32_field(v: &Value, keys: &[&str], default: i32) -> i32 {
    for k in keys {
        if let Some(val) = v.get(*k) {
            if let Some(n) = val.as_i64() {
                return n as i32;
            }
            if let Some(s) = val.as_str() {
                if let Ok(n) = s.trim().parse::<i32>() {
                    return n;
                }
            }
        }
    }
    default
}

fn u64_field(v: &Value, keys: &[&str], default: u64) -> u64 {
    for k in keys {
        if let Some(val) = v.get(*k) {
            if let Some(n) = val.as_u64() {
                return n;
            }
            if let Some(s) = val.as_str() {
                if let Ok(n) = s.trim().parse::<u64>() {
                    return n;
                }
            }
        }
    }
    default
}

fn bool_field(v: &Value, keys: &[&str], default: bool) -> bool {
    for k in keys {
        if let Some(b) = v.get(*k).and_then(|x| x.as_bool()) {
            return b;
        }
    }
    default
}

/// Compare two semver strings like "1.0.1" > "1.0.0".
fn is_semver_newer(latest: &str, current: &str) -> bool {
    let parse = |s: &str| -> Vec<u32> {
        s.trim()
            .trim_start_matches('v')
            .split('.')
            .map(|p| p.chars().take_while(|c| c.is_ascii_digit()).collect::<String>().parse::<u32>().unwrap_or(0))
            .collect()
    };
    let a = parse(latest);
    let b = parse(current);
    let len = a.len().max(b.len());
    for i in 0..len {
        let va = *a.get(i).unwrap_or(&0);
        let vb = *b.get(i).unwrap_or(&0);
        if va != vb {
            return va > vb;
        }
    }
    false
}

fn sanitize_file_name(raw: &str, version_code: i32) -> String {
    let base = Path::new(raw)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .trim();
    let cleaned: String = base
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    let lower = cleaned.to_ascii_lowercase();
    let ok_ext = lower.ends_with(".exe")
        || lower.ends_with(".msi")
        || lower.ends_with(".dmg")
        || lower.ends_with(".pkg");
    if cleaned.is_empty() || !ok_ext {
        #[cfg(target_os = "macos")]
        {
            format!("INDOF1-Setup-v{version_code}.dmg")
        }
        #[cfg(not(target_os = "macos"))]
        {
            format!("INDOF1-Setup-v{version_code}.exe")
        }
    } else {
        cleaned
    }
}

fn resolve_relative_url(base_url: &str, raw: &str) -> String {
    let p = raw.trim();
    if p.is_empty() {
        return String::new();
    }
    if p.starts_with("http://") || p.starts_with("https://") {
        return p.to_string();
    }
    let base = base_url.trim_end_matches('/');
    if p.starts_with('/') {
        format!("{base}{p}")
    } else {
        format!("{base}/{p}")
    }
}

fn str_with_fallback(root: &Value, plat_obj: Option<&Value>, keys: &[&str]) -> String {
    let top = str_field(root, keys);
    if !top.is_empty() {
        return top;
    }
    plat_obj.map(|p| str_field(p, keys)).unwrap_or_default()
}

fn i32_with_fallback(root: &Value, plat_obj: Option<&Value>, keys: &[&str], default: i32) -> i32 {
    for k in keys {
        if let Some(v) = root.get(*k) {
            if !v.is_null() {
                return i32_field(root, &[*k], default);
            }
        }
    }
    if let Some(p) = plat_obj {
        return i32_field(p, keys, default);
    }
    default
}

fn u64_with_fallback(root: &Value, plat_obj: Option<&Value>, keys: &[&str], default: u64) -> u64 {
    for k in keys {
        if let Some(v) = root.get(*k) {
            if !v.is_null() {
                return u64_field(root, &[*k], default);
            }
        }
    }
    if let Some(p) = plat_obj {
        return u64_field(p, keys, default);
    }
    default
}

fn bool_with_fallback(root: &Value, plat_obj: Option<&Value>, keys: &[&str], default: bool) -> bool {
    for k in keys {
        if let Some(b) = root.get(*k).and_then(|x| x.as_bool()) {
            return b;
        }
    }
    if let Some(p) = plat_obj {
        return bool_field(p, keys, default);
    }
    default
}

pub fn parse_update_info_json(
    base_url: &str,
    requested_platform: &str,
    body_json: &str,
) -> Result<WindowsUpdateInfo, String> {
    let root: Value = serde_json::from_str(body_json)
        .map_err(|e| format!("Format metadata update desktop tidak valid: {e}"))?;

    let ok = bool_field(&root, &["ok"], false);
    let platform = {
        let p = str_field(&root, &["platform"]);
        if p.is_empty() {
            requested_platform.to_string()
        } else {
            p
        }
    };
    let plat_obj = root
        .get("platforms")
        .and_then(|m| m.get(&platform).or_else(|| m.get(requested_platform)));

    let available = bool_with_fallback(&root, plat_obj, &["available"], false);
    let latest_version = str_with_fallback(&root, plat_obj, &["latest_version", "latest_version_name"]);
    let latest_version_code = i32_with_fallback(&root, plat_obj, &["latest_version_code"], 0);
    let min_supported_version_code = i32_with_fallback(&root, plat_obj, &["min_supported_version_code"], 1);
    let force_update = bool_with_fallback(&root, plat_obj, &["force_update"], false);
    let title = str_with_fallback(&root, plat_obj, &["title"]);
    let release_notes = str_with_fallback(&root, plat_obj, &["release_notes"]);
    let pub_date = str_with_fallback(&root, plat_obj, &["pub_date"]);
    let raw_download_url = str_with_fallback(&root, plat_obj, &["download_url", "exe_url"]);
    let download_url = resolve_relative_url(base_url, &raw_download_url);
    let file_name = sanitize_file_name(
        &str_with_fallback(&root, plat_obj, &["file_name"]),
        latest_version_code,
    );
    let file_size_bytes = u64_with_fallback(&root, plat_obj, &["file_size_bytes", "exe_size_bytes"], 0);
    let sha256 = str_with_fallback(&root, plat_obj, &["sha256"]).to_ascii_lowercase();

    let safe_url = is_allowed_indof1_https(&download_url);
    let newer = latest_version_code > CURRENT_VERSION_CODE
        || ((latest_version_code == 0 || latest_version_code == CURRENT_VERSION_CODE)
            && !latest_version.is_empty()
            && is_semver_newer(&latest_version, CURRENT_VERSION_NAME));

    let has_update = ok && available && safe_url && newer;
    let mandatory = has_update && (force_update || CURRENT_VERSION_CODE < min_supported_version_code);

    Ok(WindowsUpdateInfo {
        ok,
        available,
        has_update,
        platform,
        current_version_code: CURRENT_VERSION_CODE,
        current_version_name: CURRENT_VERSION_NAME.to_string(),
        latest_version,
        latest_version_code,
        min_supported_version_code,
        force_update,
        mandatory,
        title,
        release_notes,
        pub_date,
        download_url: if safe_url { download_url } else { String::new() },
        file_name,
        file_size_bytes,
        sha256,
    })
}

pub fn check_windows_update(core: &IndoF1Core) -> Result<WindowsUpdateInfo, String> {
    let platform = current_platform();
    let raw = core
        .get_desktop_version(platform)
        .map_err(|e| e.to_string())?;
    parse_update_info_json(core.base_url(), platform, &raw.body_json)
}

fn is_allowed_indof1_https(url_str: &str) -> bool {
    let lower_raw = url_str.to_ascii_lowercase();
    if lower_raw.contains("..") || lower_raw.contains("%2e%2e") || lower_raw.contains('\\') {
        return false;
    }
    let Ok(parsed) = Url::parse(url_str) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    if !parsed.username().is_empty() || parsed.password().is_some() || parsed.port().is_some() {
        return false;
    }
    if !parsed.path().starts_with("/api/desktop/") {
        return false;
    }
    let host = parsed.host_str().unwrap_or("").to_ascii_lowercase();
    host == "app.nontonf1.my.id"
}

fn sha256_file(path: &PathBuf) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    std::io::copy(&mut file, &mut hasher).map_err(|e| e.to_string())?;
    let digest = hasher.finalize();
    Ok(digest.iter().map(|b| format!("{b:02x}")).collect())
}

fn has_valid_installer_header(path: &Path) -> bool {
    let Ok(meta) = fs::metadata(path) else {
        return false;
    };
    if meta.len() < 100_000 {
        return false;
    }
    let Ok(mut file) = File::open(path) else {
        return false;
    };
    let mut header = [0u8; 4];
    if file.read_exact(&mut header).is_err() {
        return false;
    }
    #[cfg(target_os = "windows")]
    {
        let is_pe_exe = header[0] == b'M' && header[1] == b'Z';
        let is_msi = header[0] == 0xD0 && header[1] == 0xCF && header[2] == 0x11 && header[3] == 0xE0;
        is_pe_exe || is_msi
    }
    #[cfg(not(target_os = "windows"))]
    {
        // Reject HTML/JSON error pages disguised as DMG/PKG packages
        !matches!(header[0], b'<' | b'{')
    }
}

pub async fn download_and_verify_update(
    app: AppHandle,
    core: Arc<IndoF1Core>,
    info: WindowsUpdateInfo,
    cancel_flag: Arc<AtomicBool>,
) -> Result<String, String> {
    cancel_flag.store(false, Ordering::SeqCst);

    if !is_allowed_indof1_https(&info.download_url) {
        return Err("Sumber unduhan update tidak diizinkan (bukan domain resmi app.nontonf1.my.id).".to_string());
    }

    let expected_sha = info.sha256.trim().to_ascii_lowercase();
    let valid_sha_hex = expected_sha.len() == 64 && expected_sha.chars().all(|c| c.is_ascii_hexdigit());
    if !valid_sha_hex {
        return Err("Metadata verifikasi SHA-256 tidak valid dari server.".to_string());
    }

    let safe_name = sanitize_file_name(&info.file_name, info.latest_version_code);
    let dir = updates_dir();
    let target_file = dir.join(&safe_name);
    let part_file = dir.join(format!("{safe_name}.part"));

    // Fast path: reuse already downloaded & SHA-256 verified file
    if target_file.is_file() && has_valid_installer_header(&target_file) {
        let _ = app.emit(
            "update-progress",
            UpdateProgressEvent {
                stage: "verifying".to_string(),
                downloaded_bytes: info.file_size_bytes,
                total_bytes: info.file_size_bytes,
                progress: 1.0,
                file_path: String::new(),
                message: "Memverifikasi keaslian paket (SHA-256)...".to_string(),
            },
        );
        let matches = sha256_file(&target_file)
            .map(|h| h.eq_ignore_ascii_case(&expected_sha))
            .unwrap_or(false);
        if matches {
            let fp = target_file.to_string_lossy().to_string();
            let _ = app.emit(
                "update-progress",
                UpdateProgressEvent {
                    stage: "ready".to_string(),
                    downloaded_bytes: info.file_size_bytes,
                    total_bytes: info.file_size_bytes,
                    progress: 1.0,
                    file_path: fp.clone(),
                    message: "Paket update siap dipasang.".to_string(),
                },
            );
            return Ok(fp);
        } else {
            let _ = fs::remove_file(&target_file);
        }
    }

    let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
            stage: "downloading".to_string(),
            downloaded_bytes: 0,
            total_bytes: info.file_size_bytes,
            progress: 0.0,
            file_path: String::new(),
            message: "Mengunduh pembaruan...".to_string(),
        },
    );

    let hdrs = core.media_headers();
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(20))
        .timeout(Duration::from_secs(300))
        // Strict no-redirect policy per official IndoF1 security spec
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())?;

    let mut req = client
        .get(&info.download_url)
        .header("User-Agent", &hdrs.user_agent)
        .header("X-IndoF1-App", APP_CLIENT_HEADER)
        .header("Cache-Control", "no-store")
        .header("Origin", &hdrs.origin)
        .header("Referer", &hdrs.referer);
    if !hdrs.cookie.is_empty() {
        req = req.header("Cookie", &hdrs.cookie);
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("Gagal mengunduh update: {e}"))?;

    if resp.status().is_redirection() {
        return Err(
            "Unduhan ditolak: server mencoba mengalihkan (redirect tidak diizinkan demi keamanan)."
                .to_string(),
        );
    }

    if resp.status() == reqwest::StatusCode::TOO_MANY_REQUESTS {
        return Err(
            "Terlalu banyak permintaan unduhan (rate limit server). Coba lagi beberapa menit lagi."
                .to_string(),
        );
    }

    if !resp.status().is_success() {
        return Err(format!("Gagal mengunduh update (HTTP {}).", resp.status().as_u16()));
    }

    if let Some(ct) = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
    {
        if ct.to_ascii_lowercase().starts_with("text/html") {
            return Err("Respon server bukan file installer yang valid (HTML diterima).".to_string());
        }
    }

    let total = resp.content_length().unwrap_or(info.file_size_bytes);
    if total > MAX_INSTALLER_BYTES {
        return Err("Ukuran paket update melebihi batas aman (150 MB).".to_string());
    }

    if part_file.exists() {
        let _ = fs::remove_file(&part_file);
    }

    let mut out_file = File::create(&part_file).map_err(|e| format!("Gagal membuat file update: {e}"))?;
    let mut hasher = Sha256::new();
    let mut downloaded: u64 = 0;
    let mut last_emit = Instant::now();
    let mut stream = resp.bytes_stream();

    while let Some(chunk_res) = stream.next().await {
        if cancel_flag.load(Ordering::SeqCst) {
            drop(out_file);
            let _ = fs::remove_file(&part_file);
            let _ = app.emit(
                "update-progress",
                UpdateProgressEvent {
                    stage: "cancelled".to_string(),
                    downloaded_bytes: downloaded,
                    total_bytes: total,
                    progress: 0.0,
                    file_path: String::new(),
                    message: "Unduhan dibatalkan.".to_string(),
                },
            );
            return Err("Unduhan dibatalkan.".to_string());
        }

        let chunk = chunk_res.map_err(|e| {
            let _ = fs::remove_file(&part_file);
            format!("Koneksi terputus saat mengunduh: {e}")
        })?;

        downloaded += chunk.len() as u64;
        if downloaded > MAX_INSTALLER_BYTES {
            drop(out_file);
            let _ = fs::remove_file(&part_file);
            return Err("Ukuran unduhan melebihi batas aman (150 MB).".to_string());
        }

        out_file.write_all(&chunk).map_err(|e| {
            let _ = fs::remove_file(&part_file);
            format!("Gagal menulis file update: {e}")
        })?;
        hasher.update(&chunk);

        if last_emit.elapsed() >= Duration::from_millis(75) || (total > 0 && downloaded >= total) {
            last_emit = Instant::now();
            let progress = if total > 0 {
                (downloaded as f32 / total as f32).clamp(0.0, 1.0)
            } else {
                0.0
            };
            let _ = app.emit(
                "update-progress",
                UpdateProgressEvent {
                    stage: "downloading".to_string(),
                    downloaded_bytes: downloaded,
                    total_bytes: total,
                    progress,
                    file_path: String::new(),
                    message: "Mengunduh pembaruan...".to_string(),
                },
            );
        }
    }

    out_file.flush().map_err(|e| e.to_string())?;
    drop(out_file);

    if downloaded < 100_000 {
        let _ = fs::remove_file(&part_file);
        return Err("File update terlalu kecil atau rusak.".to_string());
    }

    let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
            stage: "verifying".to_string(),
            downloaded_bytes: downloaded,
            total_bytes: total.max(downloaded),
            progress: 1.0,
            file_path: String::new(),
            message: "Memverifikasi keaslian paket (SHA-256)...".to_string(),
        },
    );

    if !has_valid_installer_header(&part_file) {
        let _ = fs::remove_file(&part_file);
        return Err("File yang diunduh bukan paket installer yang valid.".to_string());
    }

    let computed_sha: String = hasher.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if !computed_sha.eq_ignore_ascii_case(&expected_sha) {
        let _ = fs::remove_file(&part_file);
        return Err("Verifikasi integritas SHA-256 gagal. Coba unduh ulang.".to_string());
    }

    if target_file.exists() {
        let _ = fs::remove_file(&target_file);
    }
    if fs::rename(&part_file, &target_file).is_err() {
        fs::copy(&part_file, &target_file).map_err(|e| e.to_string())?;
        let _ = fs::remove_file(&part_file);
    }

    let fp = target_file.to_string_lossy().to_string();
    let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
            stage: "ready".to_string(),
            downloaded_bytes: downloaded,
            total_bytes: total.max(downloaded),
            progress: 1.0,
            file_path: fp.clone(),
            message: "Paket update siap dipasang.".to_string(),
        },
    );
    Ok(fp)
}

#[cfg(target_os = "windows")]
pub fn apply_update_and_restart(app: AppHandle, downloaded_path: String) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let new_file = PathBuf::from(&downloaded_path);
    if !new_file.is_file() || !has_valid_installer_header(&new_file) {
        return Err("File update tidak ditemukan atau rusak.".to_string());
    }

    // Security guard: only execute installers stored inside the official updates directory
    let allowed_dir = fs::canonicalize(updates_dir())
        .map_err(|e| format!("Gagal memverifikasi direktori update: {e}"))?;
    let canonical_new = fs::canonicalize(&new_file)
        .map_err(|e| format!("Gagal memverifikasi jalur file update: {e}"))?;
    if !canonical_new.starts_with(&allowed_dir) {
        return Err("Lokasi file installer tidak valid.".to_string());
    }

    let name_lower = new_file
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    // Case 1: MSI installer (.msi)
    if name_lower.ends_with(".msi") {
        std::process::Command::new("msiexec")
            .args(["/i", &new_file.to_string_lossy()])
            .spawn()
            .map_err(|e| format!("Gagal membuka MSI installer: {e}"))?;
        app.exit(0);
        return Ok(());
    }

    // Case 2: NSIS / Setup EXE installer (e.g. INDOF1-Setup-1.0.1.exe)
    if name_lower.contains("setup") || name_lower.contains("installer") {
        match std::process::Command::new(&canonical_new).spawn() {
            Ok(_) => {}
            Err(e) if e.raw_os_error() == Some(740) => {
                // ERROR_ELEVATION_REQUIRED: trigger UAC via PowerShell Start-Process using an env var
                // so special path characters (&, |, ^, spaces) can never cause shell injection.
                std::process::Command::new("powershell.exe")
                    .args([
                        "-NoProfile",
                        "-NonInteractive",
                        "-WindowStyle",
                        "Hidden",
                        "-Command",
                        "Start-Process -FilePath $env:INDOF1_INSTALLER",
                    ])
                    .env("INDOF1_INSTALLER", &canonical_new)
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e2| format!("Gagal menjalankan installer (UAC): {e2}"))?;
            }
            Err(e) => return Err(format!("Gagal menjalankan installer: {e}")),
        }
        app.exit(0);
        return Ok(());
    }

    // Case 3: Portable standalone EXE self-swap & automatic relaunch via PowerShell + env vars
    // (immune to cmd.exe metacharacter injection in paths containing &, |, ^, %, parentheses, etc.)
    let current_exe = std::env::current_exe().map_err(|e| format!("Gagal membaca lokasi EXE: {e}"))?;
    let pid = std::process::id();

    let ps_script = "\
        $pidToWait = [int]$env:INDOF1_PID; \
        for ($i = 0; $i -lt 30; $i++) { \
            if (-not (Get-Process -Id $pidToWait -ErrorAction SilentlyContinue)) { break } \
            Start-Sleep -Seconds 1; \
        }; \
        for ($j = 0; $j -lt 12; $j++) { \
            try { \
                Copy-Item -LiteralPath $env:INDOF1_NEWEXE -Destination $env:INDOF1_TARGET -Force -ErrorAction Stop; \
                Remove-Item -LiteralPath $env:INDOF1_NEWEXE -Force -ErrorAction SilentlyContinue; \
                break; \
            } catch { Start-Sleep -Seconds 1 } \
        }; \
        Start-Process -FilePath $env:INDOF1_TARGET";

    std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            ps_script,
        ])
        .env("INDOF1_PID", pid.to_string())
        .env("INDOF1_TARGET", &current_exe)
        .env("INDOF1_NEWEXE", &canonical_new)
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Gagal menjalankan proses updater: {e}"))?;

    app.exit(0);
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn apply_update_and_restart(app: AppHandle, downloaded_path: String) -> Result<(), String> {
    let new_file = PathBuf::from(&downloaded_path);
    if !new_file.is_file() || !has_valid_installer_header(&new_file) {
        return Err("File update macOS tidak ditemukan atau rusak.".to_string());
    }

    let allowed_dir = fs::canonicalize(updates_dir())
        .map_err(|e| format!("Gagal memverifikasi direktori update: {e}"))?;
    let canonical_new = fs::canonicalize(&new_file)
        .map_err(|e| format!("Gagal memverifikasi jalur file update: {e}"))?;
    if !canonical_new.starts_with(&allowed_dir) {
        return Err("Lokasi file installer tidak valid.".to_string());
    }

    std::process::Command::new("open")
        .arg(&canonical_new)
        .spawn()
        .map_err(|e| format!("Gagal membuka paket DMG: {e}"))?;

    app.exit(0);
    Ok(())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn apply_update_and_restart(_app: AppHandle, _downloaded_path: String) -> Result<(), String> {
    Err("Auto-update didukung di Windows dan macOS.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_official_spec_json_response() {
        let sample = r#"{
          "ok": true,
          "available": true,
          "platform": "windows",
          "latest_version": "9.9.0",
          "latest_version_code": 99,
          "min_supported_version_code": 1,
          "force_update": false,
          "title": "Pembaruan INDOF1 Desktop v9.9.0",
          "release_notes": "Perbaikan performa & player.",
          "pub_date": "2026-12-27T08:00:00Z",
          "download_url": "/api/desktop/download?platform=windows&v=99",
          "file_name": "INDOF1-Setup-9.9.0.exe",
          "file_size_bytes": 15482910,
          "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
          "signature": "",
          "platforms": {
            "windows": { "file_name": "INDOF1-Setup-9.9.0.exe" }
          }
        }"#;

        let info = parse_update_info_json("https://app.nontonf1.my.id", "windows", sample).unwrap();
        assert!(info.ok);
        assert!(info.available);
        assert!(info.has_update);
        assert!(!info.mandatory);
        assert_eq!(info.platform, "windows");
        assert_eq!(info.latest_version, "9.9.0");
        assert_eq!(info.latest_version_code, 99);
        assert_eq!(info.file_name, "INDOF1-Setup-9.9.0.exe");
        assert_eq!(info.file_size_bytes, 15482910);
        assert_eq!(
            info.download_url,
            "https://app.nontonf1.my.id/api/desktop/download?platform=windows&v=99"
        );
    }

    #[test]
    fn rejects_non_indof1_or_unsafe_download_urls() {
        assert!(is_allowed_indof1_https(
            "https://app.nontonf1.my.id/api/desktop/download?platform=windows&v=2"
        ));
        assert!(!is_allowed_indof1_https(
            "http://app.nontonf1.my.id/api/desktop/download?platform=windows&v=2"
        ));
        assert!(!is_allowed_indof1_https(
            "https://evil.com/INDOF1-Setup-1.0.1.exe"
        ));
        assert!(!is_allowed_indof1_https(
            "https://app.nontonf1.my.id.evil.com/api/desktop/download"
        ));
        assert!(!is_allowed_indof1_https(
            "https://user@app.nontonf1.my.id/api/desktop/download"
        ));
        assert!(!is_allowed_indof1_https(
            "https://app.nontonf1.my.id:8443/api/desktop/download"
        ));
        assert!(!is_allowed_indof1_https(
            "https://app.nontonf1.my.id/api/desktop/../../etc/passwd"
        ));
    }

    #[test]
    fn enforces_mandatory_update_when_force_or_below_min_supported() {
        let forced = r#"{
          "ok": true,
          "available": true,
          "platform": "windows",
          "latest_version": "9.9.0",
          "latest_version_code": 99,
          "min_supported_version_code": 1,
          "force_update": true,
          "download_url": "/api/desktop/download?platform=windows&v=99",
          "file_name": "INDOF1-Setup-9.9.0.exe",
          "file_size_bytes": 15482910,
          "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
        }"#;
        let info = parse_update_info_json("https://app.nontonf1.my.id", "windows", forced).unwrap();
        assert!(info.has_update);
        assert!(info.mandatory);

        let min_supported = r#"{
          "ok": true,
          "available": true,
          "platform": "windows",
          "latest_version": "9.9.1",
          "latest_version_code": 100,
          "min_supported_version_code": 99,
          "force_update": false,
          "download_url": "/api/desktop/download?platform=windows&v=100",
          "file_name": "INDOF1-Setup-9.9.1.exe",
          "file_size_bytes": 15482910,
          "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
        }"#;
        let info2 = parse_update_info_json("https://app.nontonf1.my.id", "windows", min_supported).unwrap();
        assert!(info2.has_update);
        assert!(info2.mandatory);
    }

    #[test]
    fn sanitizes_traversal_filenames() {
        assert_eq!(
            sanitize_file_name("../../evil/INDOF1-Setup-1.0.1.exe", 2),
            "INDOF1-Setup-1.0.1.exe"
        );
        assert_eq!(
            sanitize_file_name("../../evil/IndoF1_1.1.0_universal.dmg", 2),
            "IndoF1_1.1.0_universal.dmg"
        );
        #[cfg(target_os = "macos")]
        {
            assert_eq!(sanitize_file_name("bad.bat", 2), "INDOF1-Setup-v2.dmg");
            assert_eq!(sanitize_file_name("", 5), "INDOF1-Setup-v5.dmg");
        }
        #[cfg(not(target_os = "macos"))]
        {
            assert_eq!(sanitize_file_name("bad.bat", 2), "INDOF1-Setup-v2.exe");
            assert_eq!(sanitize_file_name("", 5), "INDOF1-Setup-v5.exe");
        }
    }

    #[test]
    fn semver_comparison_works() {
        assert!(is_semver_newer("1.0.1", "1.0.0"));
        assert!(is_semver_newer("v1.1.0", "1.0.9"));
        assert!(is_semver_newer("2.0.0", "1.9.9"));
        assert!(!is_semver_newer("1.0.0", "1.0.0"));
        assert!(!is_semver_newer("0.9.9", "1.0.0"));
    }
}
