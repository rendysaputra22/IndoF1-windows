use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::extract::{Query, State};
use axum::http::{HeaderMap, HeaderName, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use reqwest::Url;

use crate::core::{url_encode, IndoF1Core};
use crate::deep_link::DeepLinkForwardRequest;

pub type DeepLinkCallback = Arc<dyn Fn(String) + Send + Sync>;

#[derive(Clone)]
struct ProxyState {
    core: Arc<IndoF1Core>,
    http: reqwest::Client,
    port: u16,
    ipc_token: String,
    on_deep_link: DeepLinkCallback,
}

pub async fn start_media_proxy(
    core: Arc<IndoF1Core>,
    ipc_token: String,
    on_deep_link: DeepLinkCallback,
) -> Result<u16, String> {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();

    let http = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(45))
        .redirect(reqwest::redirect::Policy::limited(10))
        .build()
        .map_err(|e| e.to_string())?;

    let state = ProxyState {
        core,
        http,
        port,
        ipc_token,
        on_deep_link,
    };
    let app = Router::new()
        .route("/media", get(handle_media).options(handle_options))
        .route("/ipc/deep-link", post(handle_ipc_deep_link))
        .with_state(state);

    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });

    Ok(port)
}

async fn handle_ipc_deep_link(
    State(state): State<ProxyState>,
    Json(payload): Json<DeepLinkForwardRequest>,
) -> Response {
    if state.ipc_token.is_empty() || payload.token != state.ipc_token {
        return StatusCode::FORBIDDEN.into_response();
    }
    let trimmed = payload.url.trim();
    if trimmed.is_empty() {
        return StatusCode::BAD_REQUEST.into_response();
    }
    (state.on_deep_link)(trimmed.to_string());
    StatusCode::OK.into_response()
}

async fn handle_options() -> Response {
    let mut resp = StatusCode::NO_CONTENT.into_response();
    add_cors_headers(resp.headers_mut());
    resp
}

async fn handle_media(
    State(state): State<ProxyState>,
    Query(params): Query<HashMap<String, String>>,
    req_headers: HeaderMap,
) -> Response {
    let raw_target = params.get("url").map(|s| s.trim()).unwrap_or("");
    if raw_target.is_empty() {
        return error_response(StatusCode::BAD_REQUEST, "Missing url parameter");
    }

    let resolved_target = state.core.resolve_url(raw_target);
    let Ok(parsed_url) = Url::parse(&resolved_target) else {
        return error_response(StatusCode::BAD_REQUEST, "Invalid target url");
    };
    if parsed_url.scheme() != "http" && parsed_url.scheme() != "https" {
        return error_response(StatusCode::BAD_REQUEST, "Unsupported scheme");
    }

    let hdrs = state.core.media_headers();
    let host_lower = parsed_url
        .host_str()
        .unwrap_or("")
        .to_ascii_lowercase();
    let is_official_indof1 = parsed_url.scheme() == "https"
        && (host_lower == "indof1.my.id" || host_lower == "www.indof1.my.id");

    let mut req = state
        .http
        .get(parsed_url.as_str())
        .header("User-Agent", &hdrs.user_agent);

    if is_official_indof1 {
        req = req
            .header("Origin", &hdrs.origin)
            .header("Referer", &hdrs.referer)
            .header("Sec-Fetch-Site", "same-origin");
        if !hdrs.cookie.is_empty() {
            req = req.header("Cookie", &hdrs.cookie);
        }
    }

    if let Some(range) = req_headers.get("range").and_then(|v| v.to_str().ok()) {
        req = req.header("Range", range);
    }

    let resp = match req.send().await {
        Ok(r) => r,
        Err(e) => return error_response(StatusCode::BAD_GATEWAY, &format!("Upstream error: {e}")),
    };

    let status = StatusCode::from_u16(resp.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let final_url = resp.url().clone();
    let content_type = resp
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    let ct_lower = content_type.to_ascii_lowercase();
    let path_lower = final_url.path().to_ascii_lowercase();

    let likely_m3u8 = ct_lower.contains("mpegurl")
        || ct_lower.contains("m3u")
        || path_lower.ends_with(".m3u8")
        || path_lower.contains("/api/f1tv/live.m3u8");

    if status.is_success() && likely_m3u8 {
        match resp.text().await {
            Ok(text) => {
                let rewritten = if text.trim_start().starts_with("#EXTM3U") {
                    rewrite_m3u8(&text, &final_url, state.port)
                } else {
                    text
                };
                let mut out = Response::builder()
                    .status(status)
                    .header("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8")
                    .header("Cache-Control", "no-store")
                    .body(Body::from(rewritten))
                    .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
                add_cors_headers(out.headers_mut());
                return out;
            }
            Err(e) => {
                return error_response(StatusCode::BAD_GATEWAY, &format!("Playlist read error: {e}"));
            }
        }
    }

    let mut builder = Response::builder().status(status);
    for header_name in [
        "content-type",
        "content-length",
        "content-range",
        "accept-ranges",
        "cache-control",
        "etag",
    ] {
        if let Some(val) = resp.headers().get(header_name) {
            if let (Ok(hn), Ok(hv)) = (
                HeaderName::from_bytes(header_name.as_bytes()),
                HeaderValue::from_bytes(val.as_bytes()),
            ) {
                builder = builder.header(hn, hv);
            }
        }
    }

    let stream = resp.bytes_stream();
    let mut out = builder
        .body(Body::from_stream(stream))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
    add_cors_headers(out.headers_mut());
    out
}

fn rewrite_m3u8(playlist: &str, base_url: &Url, port: u16) -> String {
    let wrap = |raw_uri: &str| -> String {
        let trimmed = raw_uri.trim();
        if trimmed.is_empty() {
            return String::new();
        }
        let abs = base_url
            .join(trimmed)
            .map(|u| u.to_string())
            .unwrap_or_else(|_| trimmed.to_string());
        format!("http://127.0.0.1:{port}/media?url={}", url_encode(&abs))
    };

    let mut out = String::with_capacity(playlist.len() + 256);
    for line in playlist.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            out.push('\n');
            continue;
        }
        if trimmed.starts_with('#') {
            if let Some(rewritten) = rewrite_uri_attribute(line, &wrap) {
                out.push_str(&rewritten);
            } else {
                out.push_str(line);
            }
            out.push('\n');
        } else {
            out.push_str(&wrap(trimmed));
            out.push('\n');
        }
    }
    out
}

fn rewrite_uri_attribute<F: Fn(&str) -> String>(line: &str, wrap: &F) -> Option<String> {
    let marker = "URI=\"";
    let start = line.find(marker)?;
    let val_start = start + marker.len();
    let rest = &line[val_start..];
    let val_end = rest.find('"')?;
    let uri_val = &rest[..val_end];
    let wrapped = wrap(uri_val);
    let mut rebuilt = String::with_capacity(line.len() + wrapped.len());
    rebuilt.push_str(&line[..val_start]);
    rebuilt.push_str(&wrapped);
    rebuilt.push_str(&rest[val_end..]);
    Some(rebuilt)
}

fn add_cors_headers(headers: &mut HeaderMap) {
    headers.insert(
        HeaderName::from_static("access-control-allow-origin"),
        HeaderValue::from_static("*"),
    );
    headers.insert(
        HeaderName::from_static("access-control-allow-methods"),
        HeaderValue::from_static("GET, OPTIONS"),
    );
    headers.insert(
        HeaderName::from_static("access-control-allow-headers"),
        HeaderValue::from_static("Range, Content-Type"),
    );
    headers.insert(
        HeaderName::from_static("access-control-expose-headers"),
        HeaderValue::from_static("Content-Length, Content-Range, Accept-Ranges, Content-Type"),
    );
}

fn error_response(status: StatusCode, msg: &str) -> Response {
    let mut resp = (status, msg.to_string()).into_response();
    add_cors_headers(resp.headers_mut());
    resp
}
