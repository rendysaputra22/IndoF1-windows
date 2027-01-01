#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod core;
mod deep_link;
mod media_proxy;
mod notifications;
mod session;
mod updater;

use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

use base64::Engine;
use serde::Serialize;
use serde_json::Value;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Position, Size, State, WebviewWindow};

use crate::core::{IndoF1Core, DEFAULT_BASE_URL};
use crate::deep_link::OAuthDeepLinkPayload;
use crate::session::SessionStore;
use crate::updater::{UpdaterState, WindowsUpdateInfo};

struct AppState {
    core: Arc<IndoF1Core>,
    session: Arc<SessionStore>,
    updater: Arc<UpdaterState>,
    pending_deep_link: Arc<Mutex<Option<OAuthDeepLinkPayload>>>,
    proxy_port: u16,
    proxy_token: String,
}

#[derive(Serialize)]
struct AppBootstrapConfig {
    proxy_base_url: String,
    proxy_token: String,
    base_url: String,
    viewer_id: String,
    cached_user_json: String,
    last_identifier: String,
    version_code: i32,
    version_name: String,
}

#[tauri::command]
fn get_app_config(state: State<'_, AppState>) -> AppBootstrapConfig {
    AppBootstrapConfig {
        proxy_base_url: format!("http://127.0.0.1:{}", state.proxy_port),
        proxy_token: state.proxy_token.clone(),
        base_url: state.core.base_url().to_string(),
        viewer_id: state.session.viewer_id(),
        cached_user_json: state.session.load_cached_user_json(),
        last_identifier: state.session.load_last_identifier(),
        version_code: updater::CURRENT_VERSION_CODE,
        version_name: updater::CURRENT_VERSION_NAME.to_string(),
    }
}

#[tauri::command]
async fn check_windows_update(state: State<'_, AppState>) -> Result<WindowsUpdateInfo, String> {
    let core = state.core.clone();
    tokio::task::spawn_blocking(move || updater::check_windows_update(&core))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn download_windows_update(
    app: AppHandle,
    state: State<'_, AppState>,
    info: WindowsUpdateInfo,
) -> Result<String, String> {
    let core = state.core.clone();
    let cancel = state.updater.cancel_flag.clone();
    updater::download_and_verify_update(app, core, info, cancel).await
}

#[tauri::command]
fn cancel_windows_update(state: State<'_, AppState>) {
    state.updater.cancel_flag.store(true, Ordering::SeqCst);
}

#[tauri::command]
fn apply_windows_update(app: AppHandle, file_path: String) -> Result<(), String> {
    updater::apply_update_and_restart(app, file_path)
}

#[tauri::command]
async fn api_call(
    state: State<'_, AppState>,
    action: String,
    params: Value,
) -> Result<Value, String> {
    let core = state.core.clone();
    let session = state.session.clone();

    tokio::task::spawn_blocking(move || dispatch_api(&core, &session, &action, &params))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

fn str_p<'a>(params: &'a Value, key: &str) -> &'a str {
    params.get(key).and_then(|v| v.as_str()).unwrap_or("")
}

fn i64_p(params: &Value, key: &str, default: i64) -> i64 {
    params.get(key).and_then(|v| v.as_i64()).unwrap_or(default)
}

fn f64_p(params: &Value, key: &str, default: f64) -> f64 {
    params.get(key).and_then(|v| v.as_f64()).unwrap_or(default)
}

fn bool_p(params: &Value, key: &str, default: bool) -> bool {
    params.get(key).and_then(|v| v.as_bool()).unwrap_or(default)
}

fn parse_raw(raw: crate::core::RawApiResponse) -> Result<Value, String> {
    serde_json::from_str(&raw.body_json).map_err(|e| format!("Format data server tidak valid: {e}"))
}

fn save_user_from_response(session: &SessionStore, val: &Value) {
    if let Some(user) = val.get("user") {
        if user.is_object() {
            if let Ok(text) = serde_json::to_string(user) {
                session.save_cached_user_json(text);
            }
            let email = user.get("email").and_then(|v| v.as_str()).unwrap_or("");
            let uname = user.get("username").and_then(|v| v.as_str()).unwrap_or("");
            if !email.is_empty() {
                session.save_last_identifier(email);
            } else if !uname.is_empty() {
                session.save_last_identifier(uname);
            }
        }
    }
}

fn dispatch_api(
    core: &IndoF1Core,
    session: &SessionStore,
    action: &str,
    params: &Value,
) -> Result<Value, String> {
    match action {
        "bootstrap_me" => {
            let raw = core.bootstrap_me().map_err(|e| e.to_string())?;
            session.save_session(core.export_session());
            let val = parse_raw(raw)?;
            if val.get("authenticated").and_then(|v| v.as_bool()) == Some(true) {
                save_user_from_response(session, &val);
            } else {
                session.save_cached_user_json(String::new());
            }
            Ok(val)
        }
        "get_auth_providers" => parse_raw(core.get_auth_providers().map_err(|e| e.to_string())?),
        "login" => {
            let id = str_p(params, "identifier");
            let pw = str_p(params, "password");
            session.save_last_identifier(id);
            let raw = core.login(id, pw).map_err(|e| e.to_string())?;
            session.save_session(core.export_session());
            let val = parse_raw(raw)?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "register" => {
            let u = str_p(params, "username");
            let e = str_p(params, "email");
            let p = str_p(params, "password");
            let t = str_p(params, "favorite_team");
            session.save_last_identifier(e);
            let raw = core.register(u, e, p, t).map_err(|e| e.to_string())?;
            session.save_session(core.export_session());
            let val = parse_raw(raw)?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "logout" => {
            let _ = core.logout();
            session.clear_session();
            Ok(serde_json::json!({ "ok": true }))
        }
        "start_google_auth" => {
            let started = core.build_google_oauth_start().map_err(|e| e.to_string())?;
            session.save_pending_pkce_verifier(started.code_verifier.clone());
            serde_json::to_value(started).map_err(|e| e.to_string())
        }
        "complete_google_auth" => {
            let code = str_p(params, "code");
            let verifier = session.consume_pending_pkce_verifier();
            let raw = core
                .complete_google_oauth(code, &verifier)
                .map_err(|e| e.to_string())?;
            session.save_session(core.export_session());
            let val = parse_raw(raw)?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "request_otp" => parse_raw(
            core.request_email_otp(str_p(params, "email"))
                .map_err(|e| e.to_string())?,
        ),
        "verify_otp" => {
            let raw = core
                .verify_email_otp(str_p(params, "email"), str_p(params, "code"))
                .map_err(|e| e.to_string())?;
            session.save_session(core.export_session());
            let val = parse_raw(raw)?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "forgot_password" => parse_raw(
            core.forgot_password(str_p(params, "email"))
                .map_err(|e| e.to_string())?,
        ),
        "reset_password" => {
            let raw = core
                .reset_password(
                    str_p(params, "email"),
                    str_p(params, "code"),
                    str_p(params, "new_password"),
                )
                .map_err(|e| e.to_string())?;
            session.save_session(core.export_session());
            let val = parse_raw(raw)?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "update_team" => {
            let val = parse_raw(
                core.update_team(str_p(params, "favorite_team"))
                    .map_err(|e| e.to_string())?,
            )?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "update_profile" => {
            let val = parse_raw(
                core.update_profile(str_p(params, "username"), str_p(params, "bio"))
                    .map_err(|e| e.to_string())?,
            )?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "upload_avatar" => {
            let b64 = str_p(params, "base64");
            // Cap avatar upload size to ~8 MB decoded (~11 MB base64) to prevent memory exhaustion
            if b64.len() > 11 * 1024 * 1024 {
                return Err("Ukuran gambar avatar terlalu besar (maks. 8 MB).".to_string());
            }
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(b64)
                .map_err(|e| format!("Gagal membaca data gambar: {e}"))?;
            if bytes.len() > 8 * 1024 * 1024 {
                return Err("Ukuran gambar avatar terlalu besar (maks. 8 MB).".to_string());
            }
            let val = parse_raw(
                core.upload_avatar(
                    bytes,
                    str_p(params, "filename"),
                    str_p(params, "mime_type"),
                )
                .map_err(|e| e.to_string())?,
            )?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "delete_avatar" => {
            let val = parse_raw(core.delete_avatar().map_err(|e| e.to_string())?)?;
            save_user_from_response(session, &val);
            Ok(val)
        }
        "get_announcement" => parse_raw(core.get_announcement().map_err(|e| e.to_string())?),
        "get_auto" => parse_raw(
            core.get_auto(bool_p(params, "force", false))
                .map_err(|e| e.to_string())?,
        ),
        "get_driver_cams" => parse_raw(
            core.get_driver_cams(bool_p(params, "force", false))
                .map_err(|e| e.to_string())?,
        ),
        "viewer_heartbeat" => parse_raw(
            core.viewer_heartbeat(
                str_p(params, "mode"),
                &session.viewer_id(),
                str_p(params, "stream_key"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "viewer_leave" => {
            let _ = core.viewer_leave(&session.viewer_id(), str_p(params, "stream_key"));
            Ok(serde_json::json!({ "ok": true }))
        }
        "get_years" => parse_raw(core.get_years().map_err(|e| e.to_string())?),
        "get_replays" => parse_raw(
            core.get_replays(i64_p(params, "year", 2026) as i32)
                .map_err(|e| e.to_string())?,
        ),
        "get_replay" => parse_raw(
            core.get_replay(
                i64_p(params, "year", 2026) as i32,
                i64_p(params, "round", 1) as i32,
                str_p(params, "session"),
                i64_p(params, "player", 1) as i32,
                bool_p(params, "auto_fast", true),
                str_p(params, "source"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_leaderboard" => parse_raw(core.get_leaderboard().map_err(|e| e.to_string())?),
        "submit_team_prediction" => parse_raw(
            core.submit_team_prediction(
                str_p(params, "team_key"),
                str_p(params, "race_key"),
                str_p(params, "race_name"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_app_version" => parse_raw(core.get_app_version().map_err(|e| e.to_string())?),
        "get_tracking_session" => parse_raw(
            core.get_tracking_session(
                i64_p(params, "year", 2026) as i32,
                str_p(params, "name"),
                str_p(params, "location"),
                str_p(params, "session"),
                str_p(params, "mode"),
                str_p(params, "replay_key"),
                f64_p(params, "video_duration", 0.0),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_tracking_window" => parse_raw(
            core.get_tracking_window(
                str_p(params, "source"),
                str_p(params, "session_key"),
                f64_p(params, "offset", 0.0),
                str_p(params, "mode"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "transcribe_radio" => parse_raw(
            core.transcribe_radio(
                str_p(params, "key"),
                str_p(params, "url"),
                str_p(params, "existing_text"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_schedule" => parse_raw(
            core.get_schedule(bool_p(params, "force", false))
                .map_err(|e| e.to_string())?,
        ),
        "get_stats" => parse_raw(
            core.get_stats(
                i64_p(params, "year", 2026) as i32,
                bool_p(params, "force", false),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_news" => parse_raw(
            core.get_news(
                i64_p(params, "limit", 16) as i32,
                bool_p(params, "force", false),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_news_article" => parse_raw(
            core.get_news_article(str_p(params, "url"), bool_p(params, "translate", true))
                .map_err(|e| e.to_string())?,
        ),
        "get_chat" => parse_raw(
            core.get_chat(
                str_p(params, "channel"),
                i64_p(params, "after_id", 0),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_chat_stickers" => parse_raw(
            core.get_chat_stickers().map_err(|e| e.to_string())?,
        ),
        "send_chat" => parse_raw(
            core.send_chat(
                str_p(params, "channel"),
                str_p(params, "message"),
                str_p(params, "mode"),
                i64_p(params, "reply_to_id", 0),
                str_p(params, "sticker_id"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "admin_mute_user" => parse_raw(
            core.admin_mute_user(
                i64_p(params, "user_id", 0),
                i64_p(params, "duration_minutes", 30),
                str_p(params, "reason"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_imsa_status" => parse_raw(
            core.get_imsa_status().map_err(|e| e.to_string())?,
        ),
        "admin_set_imsa_source" => parse_raw(
            core.admin_set_imsa_source(str_p(params, "youtube_url"))
                .map_err(|e| e.to_string())?,
        ),
        "admin_stop_imsa_source" => parse_raw(
            core.admin_stop_imsa_source().map_err(|e| e.to_string())?,
        ),
        "search_users" => parse_raw(
            core.search_users(str_p(params, "query"))
                .map_err(|e| e.to_string())?,
        ),
        "get_friends" => parse_raw(core.get_friends().map_err(|e| e.to_string())?),
        "request_friend" => parse_raw(
            core.request_friend(i64_p(params, "user_id", 0))
                .map_err(|e| e.to_string())?,
        ),
        "respond_friend" => parse_raw(
            core.respond_friend(i64_p(params, "user_id", 0), str_p(params, "action"))
                .map_err(|e| e.to_string())?,
        ),
        "remove_friend" => parse_raw(
            core.remove_friend(i64_p(params, "user_id", 0))
                .map_err(|e| e.to_string())?,
        ),
        "get_dm" => parse_raw(
            core.get_dm(i64_p(params, "peer_id", 0), i64_p(params, "after_id", 0))
                .map_err(|e| e.to_string())?,
        ),
        "send_dm" => parse_raw(
            core.send_dm(i64_p(params, "peer_id", 0), str_p(params, "message"))
                .map_err(|e| e.to_string())?,
        ),
        "get_admin_stats" => parse_raw(core.get_admin_stats().map_err(|e| e.to_string())?),
        "get_admin_users" => parse_raw(
            core.get_admin_users(
                i64_p(params, "page", 1) as i32,
                i64_p(params, "per_page", 40) as i32,
                str_p(params, "sort"),
                str_p(params, "query"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "set_user_banned" => parse_raw(
            core.set_user_banned(i64_p(params, "user_id", 0), bool_p(params, "banned", false))
                .map_err(|e| e.to_string())?,
        ),
        "get_admin_activity" => parse_raw(
            core.get_admin_activity(
                i64_p(params, "page", 1) as i32,
                i64_p(params, "per_page", 40) as i32,
                str_p(params, "event"),
                str_p(params, "query"),
            )
            .map_err(|e| e.to_string())?,
        ),
        "save_admin_announcement" => parse_raw(
            core.save_admin_announcement(
                bool_p(params, "enabled", false),
                str_p(params, "tone"),
                str_p(params, "badge"),
                str_p(params, "title"),
                str_p(params, "message"),
                str_p(params, "link_label"),
                str_p(params, "link_url"),
                bool_p(params, "dismissible", true),
            )
            .map_err(|e| e.to_string())?,
        ),
        "get_motogp_auto" => {
            let force = bool_p(params, "force", false);
            let path = if force { "/api/motogp/auto?refresh=1" } else { "/api/motogp/auto" };
            parse_raw(core.get_motogp_path(path, if force { 0 } else { 5 }).map_err(|e| e.to_string())?)
        }
        "get_f1_sectors" => {
            let sk = str_p(params, "session_key");
            let lap = i64_p(params, "lap", 0);
            let mut path = format!("/api/f1/timing/sectors?session_key={}", url_encode_simple(sk));
            if lap > 0 {
                path.push_str(&format!("&lap={lap}"));
            }
            parse_raw(core.get_f1_timing_path(&path, 5).map_err(|e| e.to_string())?)
        }
        "get_f1_tyres" => {
            let sk = str_p(params, "session_key");
            let lap = i64_p(params, "lap", 0);
            let mut path = format!("/api/f1/timing/tyres?session_key={}", url_encode_simple(sk));
            if lap > 0 {
                path.push_str(&format!("&lap={lap}"));
            }
            parse_raw(core.get_f1_timing_path(&path, 5).map_err(|e| e.to_string())?)
        }
        "get_f1_telemetry" => {
            let sk = str_p(params, "session_key");
            let drv = str_p(params, "driver");
            let lap = i64_p(params, "lap", 0);
            let offset = f64_p(params, "offset", -1.0);
            let win = f64_p(params, "window", 35.0);
            let mode = str_p(params, "mode");
            let mode_clean = if mode == "live" { "live" } else { "replay" };
            let mut path = format!(
                "/api/f1/timing/telemetry?session_key={}&driver={}&mode={}&window={win:.0}",
                url_encode_simple(sk),
                url_encode_simple(drv),
                mode_clean,
            );
            if offset >= 0.0 {
                path.push_str(&format!("&offset={offset:.1}"));
            } else if lap > 0 {
                path.push_str(&format!("&lap={lap}"));
            }
            parse_raw(core.get_f1_timing_path(&path, if mode_clean == "live" { 2 } else { 15 }).map_err(|e| e.to_string())?)
        }
        "get_f1_live_standings" => {
            let sk = str_p(params, "session_key");
            let year = i64_p(params, "year", 2026);
            let lap = i64_p(params, "lap", 0);
            let mut path = format!(
                "/api/f1/timing/standings?session_key={}&year={year}",
                url_encode_simple(sk)
            );
            if lap > 0 {
                path.push_str(&format!("&lap={lap}"));
            }
            parse_raw(core.get_f1_timing_path(&path, 10).map_err(|e| e.to_string())?)
        }
        "get_f1_race_control" => {
            let sk = str_p(params, "session_key");
            let path = format!("/api/f1/timing/race-control?session_key={}", url_encode_simple(sk));
            parse_raw(core.get_f1_timing_path(&path, 5).map_err(|e| e.to_string())?)
        }
        "get_f1_qualifying" => {
            let sk = str_p(params, "session_key");
            let path = format!("/api/f1/timing/qualifying?session_key={}", url_encode_simple(sk));
            parse_raw(core.get_f1_timing_path(&path, 10).map_err(|e| e.to_string())?)
        }
        "get_f1_practice" => {
            let sk = str_p(params, "session_key");
            let path = format!("/api/f1/timing/practice?session_key={}", url_encode_simple(sk));
            parse_raw(core.get_f1_timing_path(&path, 10).map_err(|e| e.to_string())?)
        }
        "get_motogp_status" => {
            let force = bool_p(params, "force", false);
            let path = if force { "/api/motogp/status?refresh=1" } else { "/api/motogp/status" };
            parse_raw(core.get_motogp_path(path, if force { 0 } else { 5 }).map_err(|e| e.to_string())?)
        }
        "get_motogp_live_timing" => {
            let offset = f64_p(params, "offset", 0.0);
            let dur = f64_p(params, "duration", 0.0);
            let mode = str_p(params, "mode");
            let replay_name = str_p(params, "replay_name");
            let replay_year = i64_p(params, "replay_year", 0);
            let mut qs: Vec<String> = Vec::new();
            if offset > 0.0 {
                qs.push(format!("offset={offset:.1}"));
            }
            if dur > 0.0 {
                qs.push(format!("duration={dur:.1}"));
            }
            if !mode.is_empty() {
                qs.push(format!("mode={}", url_encode_simple(mode)));
            }
            if !replay_name.is_empty() {
                qs.push(format!("replay_name={}", url_encode_simple(replay_name)));
            }
            if replay_year > 2000 {
                qs.push(format!("replay_year={replay_year}"));
            }
            let path = if qs.is_empty() {
                "/api/motogp/live-timing".to_string()
            } else {
                format!("/api/motogp/live-timing?{}", qs.join("&"))
            };
            parse_raw(core.get_motogp_path(&path, 0).map_err(|e| e.to_string())?)
        }
        "get_motogp_next_race" => parse_raw(
            core.get_motogp_path("/api/motogp/next-race", 120)
                .map_err(|e| e.to_string())?,
        ),
        "get_motogp_predictions" => {
            let cat = str_p(params, "category");
            let cat_clean = if cat.is_empty() { "MotoGP" } else { cat };
            let path = format!("/api/motogp/predictions?category={}", url_encode_simple(cat_clean));
            parse_raw(core.get_motogp_path(&path, 120).map_err(|e| e.to_string())?)
        }
        "get_motogp_history" => {
            let cat = str_p(params, "category");
            let cat_clean = if cat.is_empty() { "MotoGP" } else { cat };
            let path = format!("/api/motogp/history?category={}", url_encode_simple(cat_clean));
            parse_raw(core.get_motogp_path(&path, 300).map_err(|e| e.to_string())?)
        }
        "nobar_create" => parse_raw(
            core.post_nobar_path("/api/nobar/create", params)
                .map_err(|e| e.to_string())?,
        ),
        "nobar_join" => parse_raw(
            core.post_nobar_path("/api/nobar/join", params)
                .map_err(|e| e.to_string())?,
        ),
        "nobar_state" => {
            let code = str_p(params, "code");
            let after_id = i64_p(params, "after_id", 0);
            let path = format!("/api/nobar/state?code={}&after_id={after_id}", url_encode_simple(code));
            parse_raw(core.get_nobar_path(&path).map_err(|e| e.to_string())?)
        }
        "nobar_sync" => parse_raw(
            core.post_nobar_path("/api/nobar/sync", params)
                .map_err(|e| e.to_string())?,
        ),
        "nobar_chat" => parse_raw(
            core.post_nobar_path("/api/nobar/chat", params)
                .map_err(|e| e.to_string())?,
        ),
        "nobar_leave" => parse_raw(
            core.post_nobar_path("/api/nobar/leave", params)
                .map_err(|e| e.to_string())?,
        ),
        "get_motogp_calendar" => {
            let season = i64_p(params, "season", 0);
            let path = if season > 0 {
                format!("/api/motogp/calendar?season={season}")
            } else {
                "/api/motogp/calendar".to_string()
            };
            parse_raw(core.get_motogp_path(&path, 120).map_err(|e| e.to_string())?)
        }
        "get_motogp_standings" => {
            let cat = str_p(params, "category");
            let season = i64_p(params, "season", 0);
            let cat_clean = if cat.is_empty() { "MotoGP" } else { cat };
            let mut path = format!("/api/motogp/standings?category={}", url_encode_simple(cat_clean));
            if season > 0 {
                path.push_str(&format!("&season={season}"));
            }
            parse_raw(core.get_motogp_path(&path, 120).map_err(|e| e.to_string())?)
        }
        "get_motogp_results" => {
            let season = i64_p(params, "season", 0);
            let ev = str_p(params, "event");
            let sess = str_p(params, "session");
            let mut qs: Vec<String> = Vec::new();
            if season > 0 {
                qs.push(format!("season={season}"));
            }
            if !ev.is_empty() {
                qs.push(format!("event={}", url_encode_simple(ev)));
            }
            if !sess.is_empty() {
                qs.push(format!("session={}", url_encode_simple(sess)));
            }
            let path = if qs.is_empty() {
                "/api/motogp/results".to_string()
            } else {
                format!("/api/motogp/results?{}", qs.join("&"))
            };
            parse_raw(core.get_motogp_path(&path, 120).map_err(|e| e.to_string())?)
        }
        "get_motogp_replays" => {
            let year = i64_p(params, "year", 2026);
            let force = bool_p(params, "force", false);
            let mut path = format!("/api/motogp/replays?year={year}");
            if force {
                path.push_str("&refresh=1");
            }
            parse_raw(core.get_motogp_path(&path, if force { 0 } else { 120 }).map_err(|e| e.to_string())?)
        }
        "get_motogp_replay" => {
            let year = i64_p(params, "year", 2026);
            let round = i64_p(params, "round", 22);
            let session_k = str_p(params, "session");
            let player = i64_p(params, "player", 1);
            let sess_clean = if session_k.is_empty() { "motogp_race" } else { session_k };
            let path = format!(
                "/api/motogp/replay?year={year}&round={round}&session={}&player={player}",
                url_encode_simple(sess_clean)
            );
            parse_raw(core.get_motogp_path(&path, 60).map_err(|e| e.to_string())?)
        }
        "clear_cache" => {
            core.clear_cache();
            Ok(serde_json::json!({ "ok": true }))
        }
        _ => Err(format!("Unknown API action: {action}")),
    }
}

fn url_encode_simple(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

#[tauri::command]
fn consume_pending_deep_link(state: State<'_, AppState>) -> Option<OAuthDeepLinkPayload> {
    state
        .pending_deep_link
        .lock()
        .ok()
        .and_then(|mut guard| guard.take())
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.is_empty()
        || trimmed.len() > 2048
        || trimmed.chars().any(|c| c.is_control() || c.is_whitespace() || c == '"')
    {
        return Err("Tautan tidak valid.".to_string());
    }
    let parsed = reqwest::Url::parse(trimmed).map_err(|_| "Format tautan tidak valid.".to_string())?;
    if !media_proxy::is_safe_public_proxy_url(&parsed) {
        return Err("Tautan tidak diizinkan.".to_string());
    }
    let safe_url = parsed.as_str();
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        // Use rundll32 FileProtocolHandler (ShellExecute) instead of `cmd /C start`
        // so query strings containing `&` (e.g. `?app=1&code_challenge=...`) are never split.
        let launched = std::process::Command::new("rundll32.exe")
            .args(["url.dll,FileProtocolHandler", safe_url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
        if launched.is_err() {
            std::process::Command::new("explorer.exe")
                .arg(safe_url)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn set_fullscreen_mode(window: WebviewWindow, fullscreen: bool) -> Result<(), String> {
    if fullscreen {
        let _ = window.set_always_on_top(false);
        let _ = window.set_decorations(true);
    }
    window
        .set_fullscreen(fullscreen)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_mini_overlay_mode(
    window: WebviewWindow,
    enabled: bool,
    width: Option<f64>,
) -> Result<(), String> {
    if enabled {
        let _ = window.set_fullscreen(false);
        let w = width.unwrap_or(420.0).clamp(280.0, 960.0);
        let h = (w * 9.0 / 16.0).round();
        let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(260.0, 146.0))));
        let _ = window.set_decorations(false);
        let _ = window.set_always_on_top(true);
        let _ = window.set_size(Size::Logical(LogicalSize::new(w, h)));
    } else {
        let _ = window.set_always_on_top(false);
        let _ = window.set_decorations(true);
        let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(820.0, 540.0))));
        let _ = window.set_size(Size::Logical(LogicalSize::new(1100.0, 660.0)));
        let _ = window.center();
    }
    Ok(())
}

#[tauri::command]
fn resize_mini_overlay(window: WebviewWindow, width: f64) -> Result<(), String> {
    let w = width.clamp(280.0, 960.0);
    let h = (w * 9.0 / 16.0).round();
    window
        .set_size(Size::Logical(LogicalSize::new(w, h)))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn start_window_drag(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())
}

#[tauri::command]
fn window_minimize(window: WebviewWindow) -> Result<(), String> {
    window.minimize().map_err(|e| e.to_string())
}

#[tauri::command]
fn window_toggle_maximize(window: WebviewWindow) -> Result<(), String> {
    if window.is_fullscreen().unwrap_or(false) {
        let _ = window.set_fullscreen(false);
    }
    if window.is_maximized().unwrap_or(false) {
        window.unmaximize().map_err(|e| e.to_string())
    } else {
        window.maximize().map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn window_close_app(app: AppHandle) {
    deep_link::clear_ipc_endpoint_if_self();
    app.exit(0);
}

fn main() {
    // 1. Check if launched via `indof1://...` deep link (e.g. Google OAuth redirect).
    //    If an existing IndoF1 window is running, forward the callback via local IPC and exit immediately.
    let startup_deep_link = deep_link::find_deep_link_arg(std::env::args().skip(1));
    if let Some(ref url) = startup_deep_link {
        if deep_link::try_forward_deep_link_to_running_instance(url) {
            return;
        }
    }

    // 2. Register/refresh `indof1://` Windows URL protocol in HKCU so browser OAuth redirects
    //    automatically return to this IndoF1 executable (no admin required).
    deep_link::register_indof1_protocol();

    let core = IndoF1Core::new(DEFAULT_BASE_URL.to_string()).expect("Failed to init IndoF1Core");
    let session = Arc::new(SessionStore::new());
    core.restore_session(session.load_session());

    let initial_payload = startup_deep_link
        .as_deref()
        .and_then(deep_link::parse_indof1_oauth_url);
    let pending_deep_link = Arc::new(Mutex::new(initial_payload));

    tauri::Builder::default()
        .setup(move |app| {
            let core_clone = core.clone();
            let app_handle = app.handle().clone();
            let pending_for_ipc = pending_deep_link.clone();
            let ipc_token = deep_link::generate_ipc_token();
            let proxy_token = deep_link::generate_ipc_token();
            let token_for_save = ipc_token.clone();
            let proxy_token_for_state = proxy_token.clone();

            let on_deep_link: media_proxy::DeepLinkCallback = Arc::new(move |raw_url: String| {
                // Bring the existing IndoF1 window to the foreground immediately
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.unminimize();
                    let _ = win.show();
                    let _ = win.set_focus();
                }

                if let Some(payload) = deep_link::parse_indof1_oauth_url(&raw_url) {
                    if let Ok(mut guard) = pending_for_ipc.lock() {
                        *guard = Some(payload.clone());
                    }
                    let _ = app_handle.emit("oauth-deep-link", payload);
                }
            });

            let port = tauri::async_runtime::block_on(async move {
                media_proxy::start_media_proxy(core_clone, proxy_token, ipc_token, on_deep_link)
                    .await
                    .unwrap_or(0)
            });

            if port > 0 {
                deep_link::save_ipc_endpoint(port, &token_for_save);
            }

            // Build Windows System Tray so INDOF1 keeps listening for admin announcements
            // and update alerts quietly in the background even when the window is closed.
            if let (Ok(open_item), Ok(quit_item)) = (
                MenuItem::with_id(app, "open", "Buka INDOF1", true, None::<&str>),
                MenuItem::with_id(app, "quit", "Keluar INDOF1", true, None::<&str>),
            ) {
                if let Ok(menu) = Menu::with_items(app, &[&open_item, &quit_item]) {
                    let mut tray_builder = TrayIconBuilder::with_id("indof1-tray")
                        .tooltip("INDOF1 Desktop")
                        .menu(&menu)
                        .show_menu_on_left_click(false)
                        .on_menu_event(|app, event| match event.id.as_ref() {
                            "open" => {
                                if let Some(win) = app.get_webview_window("main") {
                                    let _ = win.unminimize();
                                    let _ = win.show();
                                    let _ = win.set_focus();
                                }
                            }
                            "quit" => {
                                deep_link::clear_ipc_endpoint_if_self();
                                app.exit(0);
                            }
                            _ => {}
                        })
                        .on_tray_icon_event(|tray, event| {
                            if let TrayIconEvent::Click {
                                button: MouseButton::Left,
                                button_state: MouseButtonState::Up,
                                ..
                            } = event
                            {
                                let app = tray.app_handle();
                                if let Some(win) = app.get_webview_window("main") {
                                    let _ = win.unminimize();
                                    let _ = win.show();
                                    let _ = win.set_focus();
                                }
                            }
                        });
                    if let Some(icon) = app.default_window_icon() {
                        tray_builder = tray_builder.icon(icon.clone());
                    }
                    let _ = tray_builder.build(app);
                }
            }

            // Ensure main window ALWAYS starts windowed (never fullscreen) with visible native titlebar
            // and fits comfortably inside smaller laptop screens (e.g. 1366x768 or 150% DPI scaling).
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_fullscreen(false);
                let _ = win.unmaximize();
                let _ = win.set_always_on_top(false);
                let _ = win.set_decorations(true);
                let _ = win.set_resizable(true);
                if let Ok(Some(mon)) = win.current_monitor() {
                    let scale = mon.scale_factor().max(1.0);
                    let mon_w = (mon.size().width as f64) / scale;
                    let mon_h = (mon.size().height as f64) / scale;
                    let safe_w = (mon_w * 0.84).clamp(720.0, 1080.0);
                    let safe_h = (mon_h * 0.80).clamp(480.0, 640.0);
                    let pos_x = ((mon_w - safe_w) / 2.0).max(20.0);
                    let pos_y = ((mon_h - safe_h) / 2.0).max(28.0);
                    let _ = win.set_size(Size::Logical(LogicalSize::new(safe_w, safe_h)));
                    let _ = win.set_position(Position::Logical(LogicalPosition::new(pos_x, pos_y)));
                }
            }

            // Start background watcher for Admin Announcements & Update Windows Toast alerts
            notifications::start_background_watcher(core.clone(), app.handle().clone());

            let updater = Arc::new(UpdaterState::new());
            app.manage(AppState {
                core,
                session,
                updater,
                pending_deep_link,
                proxy_port: port,
                proxy_token: proxy_token_for_state,
            });
            Ok(())
        })
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { .. } => {
                if window.label() == "main" {
                    deep_link::clear_ipc_endpoint_if_self();
                    window.app_handle().exit(0);
                }
            }
            tauri::WindowEvent::Destroyed => {
                deep_link::clear_ipc_endpoint_if_self();
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            get_app_config,
            api_call,
            check_windows_update,
            download_windows_update,
            cancel_windows_update,
            apply_windows_update,
            consume_pending_deep_link,
            open_external_url,
            set_fullscreen_mode,
            set_mini_overlay_mode,
            resize_mini_overlay,
            start_window_drag,
            window_minimize,
            window_toggle_maximize,
            window_close_app,
        ])
        .run(tauri::generate_context!())
        .expect("Error while running IndoF1 Desktop");
}
