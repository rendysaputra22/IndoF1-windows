use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand::RngCore;
use reqwest::blocking::{multipart, Client};
use reqwest::cookie::CookieStore;
use reqwest::header::{HeaderMap, HeaderValue, ACCEPT, ORIGIN, REFERER, USER_AGENT};
use reqwest::Url;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use thiserror::Error;

pub const DEFAULT_BASE_URL: &str = "https://app.nontonf1.my.id";
pub const APP_CLIENT_HEADER: &str = "android-native/1.0";
pub const APP_USER_AGENT: &str = "INDOF1-Android/1.0 (RustCore; Mobile)";

#[derive(Debug, Error)]
pub enum CoreError {
    #[error("Gagal terhubung ke server INDOF1. Periksa koneksi internet. ({msg})")]
    Network { msg: String },
    #[error("{msg}")]
    Api { status: u16, msg: String },
    #[error("{msg}")]
    InvalidInput { msg: String },
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SessionSnapshot {
    pub session_cookie: String,
    pub csrf_token: String,
    pub app_reg_token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaRequestHeaders {
    pub cookie: String,
    pub origin: String,
    pub referer: String,
    pub user_agent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoogleAuthStart {
    pub auth_url: String,
    pub code_verifier: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RawApiResponse {
    pub status: u16,
    pub body_json: String,
    pub from_cache: bool,
}

struct CacheItem {
    body: String,
    expires_at: Instant,
}

struct SessionState {
    session_cookie: String,
    csrf_token: String,
    app_reg_token: String,
    pending_pkce_verifier: String,
}

struct SharedCookieJar {
    cookies: RwLock<HashMap<String, String>>,
}

impl SharedCookieJar {
    fn new() -> Self {
        Self {
            cookies: RwLock::new(HashMap::new()),
        }
    }

    fn set_cookie_kv(&self, key: &str, value: &str) {
        if let Ok(mut map) = self.cookies.write() {
            if value.is_empty() {
                map.remove(key);
            } else {
                map.insert(key.to_string(), value.to_string());
            }
        }
    }

    fn clear(&self) {
        if let Ok(mut map) = self.cookies.write() {
            map.clear();
        }
    }

    fn get(&self, key: &str) -> String {
        self.cookies
            .read()
            .ok()
            .and_then(|m| m.get(key).cloned())
            .unwrap_or_default()
    }

    fn header_string(&self) -> String {
        let Ok(map) = self.cookies.read() else {
            return String::new();
        };
        map.iter()
            .filter(|(_, v)| !v.is_empty())
            .map(|(k, v)| format!("{k}={v}"))
            .collect::<Vec<_>>()
            .join("; ")
    }
}

pub fn is_official_indof1_url(url: &Url) -> bool {
    if url.scheme() != "https" {
        return false;
    }
    let host = url.host_str().unwrap_or("").to_ascii_lowercase();
    host == "app.nontonf1.my.id"
}

impl CookieStore for SharedCookieJar {
    fn set_cookies(&self, cookie_headers: &mut dyn Iterator<Item = &HeaderValue>, url: &Url) {
        // Security: only accept session/CSRF cookies from official HTTPS app.nontonf1.my.id
        if !is_official_indof1_url(url) {
            return;
        }
        let Ok(mut map) = self.cookies.write() else {
            return;
        };
        for hdr in cookie_headers {
            let Ok(raw) = hdr.to_str() else { continue };
            let Some(first_pair) = raw.split(';').next() else { continue };
            let Some((name, val)) = first_pair.split_once('=') else { continue };
            let k = name.trim();
            let v = val.trim();
            if k.is_empty() {
                continue;
            }
            let lower = raw.to_ascii_lowercase();
            if v.is_empty() || lower.contains("max-age=0") {
                map.remove(k);
            } else {
                map.insert(k.to_string(), v.to_string());
            }
        }
    }

    fn cookies(&self, url: &Url) -> Option<HeaderValue> {
        // Security: never leak session/CSRF cookies to third-party hosts or plaintext HTTP
        if !is_official_indof1_url(url) {
            return None;
        }
        let s = self.header_string();
        if s.is_empty() {
            None
        } else {
            HeaderValue::from_str(&s).ok()
        }
    }
}

pub struct IndoF1Core {
    base_url: String,
    client: Client,
    jar: Arc<SharedCookieJar>,
    state: RwLock<SessionState>,
    cache: RwLock<HashMap<String, CacheItem>>,
}

impl IndoF1Core {
    pub fn new(base_url: String) -> Result<Arc<Self>, CoreError> {
        let trimmed = base_url.trim().trim_end_matches('/');
        let resolved = if trimmed.is_empty() {
            DEFAULT_BASE_URL.to_string()
        } else {
            trimmed.to_string()
        };

        let jar = Arc::new(SharedCookieJar::new());
        let mut default_headers = HeaderMap::new();
        default_headers.insert(USER_AGENT, HeaderValue::from_static(APP_USER_AGENT));
        default_headers.insert(ACCEPT, HeaderValue::from_static("application/json"));
        default_headers.insert("X-IndoF1-App", HeaderValue::from_static(APP_CLIENT_HEADER));

        let client = Client::builder()
            .cookie_provider(jar.clone())
            .default_headers(default_headers)
            .redirect(reqwest::redirect::Policy::custom(|attempt| {
                if attempt.previous().len() >= 5 {
                    attempt.error("Terlalu banyak pengalihan (redirect).")
                } else if is_official_indof1_url(attempt.url()) {
                    attempt.follow()
                } else {
                    attempt.stop()
                }
            }))
            .connect_timeout(Duration::from_secs(12))
            .timeout(Duration::from_secs(28))
            .pool_max_idle_per_host(8)
            .build()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;

        Ok(Arc::new(Self {
            base_url: resolved,
            client,
            jar,
            state: RwLock::new(SessionState {
                session_cookie: String::new(),
                csrf_token: String::new(),
                app_reg_token: String::new(),
                pending_pkce_verifier: String::new(),
            }),
            cache: RwLock::new(HashMap::new()),
        }))
    }

    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    pub fn restore_session(&self, snapshot: SessionSnapshot) {
        if !snapshot.session_cookie.is_empty() {
            self.jar
                .set_cookie_kv("indof1_session", &snapshot.session_cookie);
        }
        if !snapshot.csrf_token.is_empty() {
            self.jar
                .set_cookie_kv("indof1_csrf", &snapshot.csrf_token);
        }
        if let Ok(mut st) = self.state.write() {
            st.session_cookie = snapshot.session_cookie;
            st.csrf_token = snapshot.csrf_token;
            st.app_reg_token = snapshot.app_reg_token;
        }
    }

    pub fn export_session(&self) -> SessionSnapshot {
        let cookie_sess = self.jar.get("indof1_session");
        let cookie_csrf = self.jar.get("indof1_csrf");
        let (st_csrf, st_reg) = self
            .state
            .read()
            .map(|s| (s.csrf_token.clone(), s.app_reg_token.clone()))
            .unwrap_or_default();
        SessionSnapshot {
            session_cookie: cookie_sess,
            csrf_token: if !st_csrf.is_empty() {
                st_csrf
            } else {
                cookie_csrf
            },
            app_reg_token: st_reg,
        }
    }

    pub fn clear_cache(&self) {
        if let Ok(mut c) = self.cache.write() {
            c.clear();
        }
    }

    pub fn media_headers(&self) -> MediaRequestHeaders {
        MediaRequestHeaders {
            cookie: self.jar.header_string(),
            origin: self.base_url.clone(),
            referer: format!("{}/", self.base_url),
            user_agent: APP_USER_AGENT.to_string(),
        }
    }

    pub fn resolve_url(&self, path: &str) -> String {
        let p = path.trim();
        if p.is_empty() {
            return String::new();
        }
        if p.starts_with("http://") || p.starts_with("https://") {
            return p.to_string();
        }
        if p.starts_with('/') {
            format!("{}{}", self.base_url, p)
        } else {
            format!("{}/{}", self.base_url, p)
        }
    }

    // ---- Auth & Session ----

    pub fn bootstrap_me(&self) -> Result<RawApiResponse, CoreError> {
        let res = self.get_json("/api/auth/me", 0)?;
        self.sync_tokens_from_json(&res.body_json);
        Ok(res)
    }

    pub fn get_auth_providers(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/auth/providers", 300)
    }

    pub fn get_motogp_path(&self, path: &str, ttl_secs: u64) -> Result<RawApiResponse, CoreError> {
        if !path.starts_with("/api/motogp/") {
            return Err(CoreError::InvalidInput {
                msg: "Endpoint MotoGP tidak valid.".to_string(),
            });
        }
        self.get_json(path, ttl_secs)
    }

    pub fn get_f1_timing_path(&self, path: &str, ttl_secs: u64) -> Result<RawApiResponse, CoreError> {
        if !path.starts_with("/api/f1/timing/") {
            return Err(CoreError::InvalidInput {
                msg: "Endpoint F1 Live Timing tidak valid.".to_string(),
            });
        }
        self.get_json(path, ttl_secs)
    }

    pub fn get_nobar_path(&self, path: &str) -> Result<RawApiResponse, CoreError> {
        if !path.starts_with("/api/nobar/") {
            return Err(CoreError::InvalidInput {
                msg: "Endpoint Nobar tidak valid.".to_string(),
            });
        }
        self.get_json(path, 0)
    }

    pub fn post_nobar_path(&self, path: &str, body: &Value) -> Result<RawApiResponse, CoreError> {
        if !path.starts_with("/api/nobar/") {
            return Err(CoreError::InvalidInput {
                msg: "Endpoint Nobar tidak valid.".to_string(),
            });
        }
        self.ensure_csrf()?;
        self.post_json(path, body)
    }

    pub fn login(&self, identifier: &str, password: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let res = self.post_json(
            "/api/auth/login",
            &json!({ "identifier": identifier, "password": password }),
        )?;
        self.sync_tokens_from_json(&res.body_json);
        Ok(res)
    }

    pub fn register(
        &self,
        username: &str,
        email: &str,
        password: &str,
        favorite_team: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let app_reg_token = self
            .state
            .read()
            .map(|s| s.app_reg_token.clone())
            .unwrap_or_default();
        let res = self.post_json(
            "/api/auth/register",
            &json!({
                "username": username,
                "email": email,
                "password": password,
                "favorite_team": favorite_team,
                "app_reg_token": app_reg_token,
            }),
        )?;
        self.sync_tokens_from_json(&res.body_json);
        Ok(res)
    }

    pub fn logout(&self) -> Result<RawApiResponse, CoreError> {
        let _ = self.ensure_csrf();
        let res = self.post_json("/api/auth/logout", &json!({}));
        self.jar.clear();
        if let Ok(mut st) = self.state.write() {
            st.session_cookie.clear();
            st.csrf_token.clear();
            st.app_reg_token.clear();
        }
        self.clear_cache();
        res
    }

    pub fn build_google_oauth_start(&self) -> Result<GoogleAuthStart, CoreError> {
        let mut raw = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut raw);
        let verifier = URL_SAFE_NO_PAD.encode(raw);
        let digest = Sha256::digest(verifier.as_bytes());
        let challenge = URL_SAFE_NO_PAD.encode(digest);

        if let Ok(mut st) = self.state.write() {
            st.pending_pkce_verifier = verifier.clone();
        }

        let auth_url = format!(
            "{}/api/auth/google/start?app=1&code_challenge={}",
            self.base_url, challenge
        );
        Ok(GoogleAuthStart {
            auth_url,
            code_verifier: verifier,
        })
    }

    pub fn complete_google_oauth(
        &self,
        code: &str,
        code_verifier_override: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let verifier = if !code_verifier_override.trim().is_empty() {
            code_verifier_override.to_string()
        } else {
            self.state
                .read()
                .map(|s| s.pending_pkce_verifier.clone())
                .unwrap_or_default()
        };
        let res = self.post_json(
            "/api/auth/app-exchange",
            &json!({
                "code": code,
                "code_verifier": verifier,
            }),
        )?;
        self.sync_tokens_from_json(&res.body_json);
        Ok(res)
    }

    pub fn request_email_otp(&self, email: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json("/api/auth/otp/request", &json!({ "email": email }))
    }

    pub fn verify_email_otp(&self, email: &str, code: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let res = self.post_json(
            "/api/auth/otp/verify",
            &json!({ "email": email, "code": code }),
        )?;
        self.sync_tokens_from_json(&res.body_json);
        Ok(res)
    }

    pub fn forgot_password(&self, email: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json("/api/auth/password/forgot", &json!({ "email": email }))
    }

    pub fn reset_password(
        &self,
        email: &str,
        code: &str,
        new_password: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let res = self.post_json(
            "/api/auth/password/reset",
            &json!({ "email": email, "code": code, "new_password": new_password }),
        )?;
        self.sync_tokens_from_json(&res.body_json);
        Ok(res)
    }

    pub fn update_team(&self, favorite_team: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json("/api/auth/team", &json!({ "favorite_team": favorite_team }))
    }

    pub fn update_profile(&self, username: &str, bio: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json(
            "/api/auth/profile",
            &json!({ "username": username, "bio": bio }),
        )
    }

    pub fn upload_avatar(
        &self,
        bytes: Vec<u8>,
        filename: &str,
        mime_type: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let url = format!("{}/api/auth/avatar", self.base_url);
        let safe_name = if filename.trim().is_empty() {
            "avatar.jpg".to_string()
        } else {
            filename.to_string()
        };
        let safe_mime = if mime_type.trim().is_empty() {
            "image/jpeg".to_string()
        } else {
            mime_type.to_string()
        };
        let part = multipart::Part::bytes(bytes)
            .file_name(safe_name)
            .mime_str(&safe_mime)
            .map_err(|e| CoreError::InvalidInput { msg: e.to_string() })?;
        let form = multipart::Form::new().part("avatar", part);

        let csrf = self.current_csrf();
        let resp = self
            .client
            .post(&url)
            .header(ORIGIN, &self.base_url)
            .header(REFERER, format!("{}/", self.base_url))
            .header("X-CSRF-Token", csrf)
            .multipart(form)
            .send()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;

        self.handle_response(resp)
    }

    pub fn delete_avatar(&self) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json("/api/auth/avatar/delete", &json!({}))
    }

    // ---- Broadcast, Live, Replays & Leaderboard ----

    pub fn get_announcement(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/announcement", 60)
    }

    pub fn get_auto(&self, force_refresh: bool) -> Result<RawApiResponse, CoreError> {
        let path = if force_refresh {
            "/api/auto?refresh=1"
        } else {
            "/api/auto"
        };
        self.get_json(path, if force_refresh { 0 } else { 12 })
    }

    pub fn get_driver_cams(&self, force_refresh: bool) -> Result<RawApiResponse, CoreError> {
        let path = if force_refresh {
            "/api/drivercam?refresh=1"
        } else {
            "/api/drivercam"
        };
        self.get_json(path, if force_refresh { 0 } else { 30 })
    }

    pub fn viewer_heartbeat(
        &self,
        mode: &str,
        vid: &str,
        stream_key: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let mut body = json!({ "mode": mode, "vid": vid });
        if !stream_key.is_empty() {
            body["stream_key"] = json!(stream_key);
        }
        self.post_json("/api/viewers/heartbeat", &body)
    }

    pub fn viewer_leave(&self, vid: &str, stream_key: &str) -> Result<RawApiResponse, CoreError> {
        let _ = self.ensure_csrf();
        let mut body = json!({ "vid": vid });
        if !stream_key.is_empty() {
            body["stream_key"] = json!(stream_key);
        }
        self.post_json("/api/viewers/leave", &body)
    }

    pub fn get_years(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/years", 600)
    }

    pub fn get_replays(&self, year: i32) -> Result<RawApiResponse, CoreError> {
        self.get_json(&format!("/api/replays?year={year}"), 180)
    }

    pub fn get_replay(
        &self,
        year: i32,
        round: i32,
        session: &str,
        player: i32,
        auto_fast: bool,
        source: &str,
    ) -> Result<RawApiResponse, CoreError> {
        let mut qs = format!(
            "/api/replay?year={}&round={}&session={}&player={}",
            year,
            round,
            url_encode(session),
            player
        );
        if auto_fast {
            qs.push_str("&auto=1");
        }
        if !source.trim().is_empty() {
            qs.push_str(&format!("&source={}", url_encode(source)));
        }
        self.get_json(&qs, 60)
    }

    pub fn get_leaderboard(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/leaderboard", 0)
    }

    pub fn submit_team_prediction(
        &self,
        team_key: &str,
        race_key: &str,
        race_name: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json(
            "/api/leaderboard/predict",
            &json!({
                "team_key": team_key,
                "race_key": race_key,
                "race_name": race_name,
            }),
        )
    }

    pub fn get_app_version(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/app/version", 0)
    }

    pub fn get_desktop_version(&self, platform: &str) -> Result<RawApiResponse, CoreError> {
        let p = if platform.trim().is_empty() {
            "windows"
        } else {
            platform.trim()
        };
        self.get_json(&format!("/api/desktop/version?platform={}", url_encode(p)), 0)
    }

    // ---- Telemetry Tracking & Radio AI ----

    pub fn get_tracking_session(
        &self,
        year: i32,
        name: &str,
        location: &str,
        session: &str,
        mode: &str,
        replay_key: &str,
        video_duration: f64,
    ) -> Result<RawApiResponse, CoreError> {
        let mut qs = format!(
            "/api/tracking/session?session={}&mode={}",
            url_encode(session),
            url_encode(mode)
        );
        if year > 0 {
            qs.push_str(&format!("&year={year}"));
        }
        if !name.trim().is_empty() {
            qs.push_str(&format!("&name={}", url_encode(name)));
        }
        if !location.trim().is_empty() {
            qs.push_str(&format!("&location={}", url_encode(location)));
        }
        if !replay_key.trim().is_empty() {
            qs.push_str(&format!("&replay_key={}", url_encode(replay_key)));
        }
        if video_duration > 0.0 {
            qs.push_str(&format!("&video_duration={:.1}", video_duration));
        }
        self.get_json(&qs, 30)
    }

    pub fn get_tracking_window(
        &self,
        source: &str,
        session_key: &str,
        offset: f64,
        mode: &str,
    ) -> Result<RawApiResponse, CoreError> {
        let qs = format!(
            "/api/tracking/window?source={}&session_key={}&offset={:.2}&mode={}",
            url_encode(source),
            url_encode(session_key),
            offset,
            url_encode(mode)
        );
        self.get_json(&qs, 0)
    }

    pub fn transcribe_radio(
        &self,
        key: &str,
        url: &str,
        existing_text: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json(
            "/api/tracking/radio/transcribe",
            &json!({ "key": key, "url": url, "text": existing_text }),
        )
    }

    // ---- Schedule, Stats, News ----

    pub fn get_schedule(&self, force_refresh: bool) -> Result<RawApiResponse, CoreError> {
        let path = if force_refresh {
            "/api/schedule?refresh=1"
        } else {
            "/api/schedule"
        };
        self.get_json(path, if force_refresh { 0 } else { 300 })
    }

    pub fn get_stats(&self, year: i32, force_refresh: bool) -> Result<RawApiResponse, CoreError> {
        let path = if force_refresh {
            format!("/api/stats?year={year}&refresh=1")
        } else {
            format!("/api/stats?year={year}")
        };
        self.get_json(&path, if force_refresh { 0 } else { 300 })
    }

    pub fn get_news(&self, limit: i32, force_refresh: bool) -> Result<RawApiResponse, CoreError> {
        let path = if force_refresh {
            format!("/api/news?limit={limit}&refresh=1")
        } else {
            format!("/api/news?limit={limit}")
        };
        self.get_json(&path, if force_refresh { 0 } else { 180 })
    }

    pub fn get_news_article(
        &self,
        url: &str,
        translate: bool,
    ) -> Result<RawApiResponse, CoreError> {
        let tr = if translate { "1" } else { "0" };
        let path = format!("/api/news/article?url={}&translate={tr}", url_encode(url));
        self.get_json(&path, 600)
    }

    // ---- Live Chat & Social (Friends + DM) ----

    pub fn get_chat(&self, channel: &str, after_id: i64) -> Result<RawApiResponse, CoreError> {
        let path = format!("/api/chat?channel={}&after={after_id}", url_encode(channel));
        self.get_json(&path, 0)
    }

    pub fn get_chat_stickers(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/chat/stickers", 120)
    }

    pub fn send_chat(
        &self,
        channel: &str,
        message: &str,
        mode: &str,
        reply_to_id: i64,
        sticker_id: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let mut body = json!({ "channel": channel, "message": message, "mode": mode });
        if reply_to_id > 0 {
            body["reply_to_id"] = json!(reply_to_id);
        }
        if !sticker_id.is_empty() {
            body["sticker_id"] = json!(sticker_id);
        }
        self.post_json("/api/chat", &body)
    }

    pub fn admin_mute_user(
        &self,
        user_id: i64,
        duration_minutes: i64,
        reason: &str,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let path = format!("/api/admin/users/{user_id}/mute");
        self.post_json(
            &path,
            &json!({ "duration_minutes": duration_minutes, "reason": reason }),
        )
    }

    pub fn get_imsa_status(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/imsa/status", 0)
    }

    pub fn admin_set_imsa_source(&self, youtube_url: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let url = format!("{}/api/admin/imsa/source", self.base_url);
        let csrf = self.current_csrf();
        let resp = self
            .client
            .post(&url)
            .timeout(Duration::from_secs(45))
            .header(ORIGIN, &self.base_url)
            .header(REFERER, format!("{}/", self.base_url))
            .header("X-CSRF-Token", csrf)
            .json(&json!({ "youtubeUrl": youtube_url }))
            .send()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;
        let status = resp.status().as_u16();
        let body = resp
            .text()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;
        if (200..300).contains(&status) {
            return Ok(RawApiResponse { status, body_json: body, from_cache: false });
        }
        Err(CoreError::Api {
            status,
            msg: extract_error_message(&body, status),
        })
    }

    pub fn admin_stop_imsa_source(&self) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let url = format!("{}/api/admin/imsa/source", self.base_url);
        let csrf = self.current_csrf();
        let resp = self
            .client
            .delete(&url)
            .timeout(Duration::from_secs(20))
            .header(ORIGIN, &self.base_url)
            .header(REFERER, format!("{}/", self.base_url))
            .header("X-CSRF-Token", csrf)
            .send()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;
        let status = resp.status().as_u16();
        let body = resp
            .text()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;
        if (200..300).contains(&status) {
            return Ok(RawApiResponse { status, body_json: body, from_cache: false });
        }
        Err(CoreError::Api {
            status,
            msg: extract_error_message(&body, status),
        })
    }

    pub fn search_users(&self, query: &str) -> Result<RawApiResponse, CoreError> {
        let path = format!("/api/users/search?q={}", url_encode(query));
        self.get_json(&path, 0)
    }

    pub fn get_friends(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/friends", 0)
    }

    pub fn request_friend(&self, user_id: i64) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json("/api/friends/request", &json!({ "user_id": user_id }))
    }

    pub fn respond_friend(&self, user_id: i64, action: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json(
            "/api/friends/respond",
            &json!({ "user_id": user_id, "action": action }),
        )
    }

    pub fn remove_friend(&self, user_id: i64) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json("/api/friends/remove", &json!({ "user_id": user_id }))
    }

    pub fn get_dm(&self, peer_id: i64, after_id: i64) -> Result<RawApiResponse, CoreError> {
        self.get_json(&format!("/api/dm/{peer_id}?after={after_id}"), 0)
    }

    pub fn send_dm(&self, peer_id: i64, message: &str) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json(&format!("/api/dm/{peer_id}"), &json!({ "message": message }))
    }

    // ---- Admin ----

    pub fn get_admin_stats(&self) -> Result<RawApiResponse, CoreError> {
        self.get_json("/api/admin/stats", 0)
    }

    pub fn get_admin_users(
        &self,
        page: i32,
        per_page: i32,
        sort: &str,
        query: &str,
    ) -> Result<RawApiResponse, CoreError> {
        let path = format!(
            "/api/admin/users?page={page}&per_page={per_page}&sort={}&q={}",
            url_encode(sort),
            url_encode(query)
        );
        self.get_json(&path, 0)
    }

    pub fn set_user_banned(&self, user_id: i64, banned: bool) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        self.post_json(
            &format!("/api/admin/users/{user_id}/ban"),
            &json!({ "banned": banned }),
        )
    }

    pub fn get_admin_activity(
        &self,
        page: i32,
        per_page: i32,
        event: &str,
        query: &str,
    ) -> Result<RawApiResponse, CoreError> {
        let path = format!(
            "/api/admin/activity?page={page}&per_page={per_page}&event={}&q={}",
            url_encode(event),
            url_encode(query)
        );
        self.get_json(&path, 0)
    }

    pub fn save_admin_announcement(
        &self,
        enabled: bool,
        tone: &str,
        badge: &str,
        title: &str,
        message: &str,
        link_label: &str,
        link_url: &str,
        dismissible: bool,
    ) -> Result<RawApiResponse, CoreError> {
        self.ensure_csrf()?;
        let res = self.post_json(
            "/api/admin/announcement",
            &json!({
                "enabled": enabled,
                "tone": tone,
                "badge": badge,
                "title": title,
                "message": message,
                "link_label": link_label,
                "link_url": link_url,
                "dismissible": dismissible,
            }),
        )?;
        if let Ok(mut c) = self.cache.write() {
            c.remove("/api/announcement");
        }
        Ok(res)
    }
}

impl IndoF1Core {
    fn current_csrf(&self) -> String {
        let from_state = self
            .state
            .read()
            .map(|s| s.csrf_token.clone())
            .unwrap_or_default();
        if !from_state.is_empty() {
            return from_state;
        }
        self.jar.get("indof1_csrf")
    }

    fn ensure_csrf(&self) -> Result<(), CoreError> {
        if !self.current_csrf().is_empty() {
            return Ok(());
        }
        let res = self.get_json("/api/auth/csrf", 0)?;
        self.sync_tokens_from_json(&res.body_json);
        Ok(())
    }

    fn sync_tokens_from_json(&self, body: &str) {
        let Ok(val) = serde_json::from_str::<Value>(body) else {
            return;
        };
        if let Ok(mut st) = self.state.write() {
            if let Some(tok) = val.get("csrf_token").and_then(|v| v.as_str()) {
                if !tok.is_empty() {
                    st.csrf_token = tok.to_string();
                    self.jar.set_cookie_kv("indof1_csrf", tok);
                }
            }
            if let Some(reg) = val.get("app_reg_token").and_then(|v| v.as_str()) {
                if !reg.is_empty() {
                    st.app_reg_token = reg.to_string();
                }
            }
            st.session_cookie = self.jar.get("indof1_session");
        }
    }

    fn get_json(&self, path: &str, ttl_secs: u64) -> Result<RawApiResponse, CoreError> {
        if ttl_secs > 0 {
            if let Ok(cache) = self.cache.read() {
                if let Some(hit) = cache.get(path) {
                    if hit.expires_at > Instant::now() {
                        return Ok(RawApiResponse {
                            status: 200,
                            body_json: hit.body.clone(),
                            from_cache: true,
                        });
                    }
                }
            }
        }

        let url = format!("{}{}", self.base_url, path);
        let resp = self
            .client
            .get(&url)
            .header(ORIGIN, &self.base_url)
            .header(REFERER, format!("{}/", self.base_url))
            .send()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;

        let out = self.handle_response(resp)?;
        if ttl_secs > 0 && out.status == 200 {
            if let Ok(mut cache) = self.cache.write() {
                if cache.len() > 96 {
                    cache.clear();
                }
                cache.insert(
                    path.to_string(),
                    CacheItem {
                        body: out.body_json.clone(),
                        expires_at: Instant::now() + Duration::from_secs(ttl_secs),
                    },
                );
            }
        }
        Ok(out)
    }

    fn post_json(&self, path: &str, payload: &Value) -> Result<RawApiResponse, CoreError> {
        let url = format!("{}{}", self.base_url, path);
        let csrf = self.current_csrf();
        let resp = self
            .client
            .post(&url)
            .header(ORIGIN, &self.base_url)
            .header(REFERER, format!("{}/", self.base_url))
            .header("X-CSRF-Token", csrf)
            .json(payload)
            .send()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;

        let status = resp.status().as_u16();
        let body = resp
            .text()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;

        if status == 403 && body.contains("CSRF") {
            let fresh = self.get_json("/api/auth/csrf", 0)?;
            self.sync_tokens_from_json(&fresh.body_json);
            let retry_resp = self
                .client
                .post(&url)
                .header(ORIGIN, &self.base_url)
                .header(REFERER, format!("{}/", self.base_url))
                .header("X-CSRF-Token", self.current_csrf())
                .json(payload)
                .send()
                .map_err(|e| CoreError::Network { msg: e.to_string() })?;
            return self.handle_response(retry_resp);
        }

        if status >= 400 {
            let msg = extract_error_message(&body, status);
            return Err(CoreError::Api { status, msg });
        }
        Ok(RawApiResponse {
            status,
            body_json: body,
            from_cache: false,
        })
    }

    fn handle_response(
        &self,
        resp: reqwest::blocking::Response,
    ) -> Result<RawApiResponse, CoreError> {
        let status = resp.status().as_u16();
        let body = resp
            .text()
            .map_err(|e| CoreError::Network { msg: e.to_string() })?;
        if status >= 400 {
            let msg = extract_error_message(&body, status);
            return Err(CoreError::Api { status, msg });
        }
        Ok(RawApiResponse {
            status,
            body_json: body,
            from_cache: false,
        })
    }
}

fn extract_error_message(body: &str, status: u16) -> String {
    if let Ok(val) = serde_json::from_str::<Value>(body) {
        if let Some(err) = val.get("error").and_then(|v| v.as_str()) {
            if !err.is_empty() {
                return err.to_string();
            }
        }
        if let Some(msg) = val.get("message").and_then(|v| v.as_str()) {
            if !msg.is_empty() {
                return msg.to_string();
            }
        }
    }
    format!("HTTP {status}")
}

pub fn url_encode(input: &str) -> String {
    url::form_urlencoded::byte_serialize(input.as_bytes()).collect()
}
