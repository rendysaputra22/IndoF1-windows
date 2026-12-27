use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::extract::{Query, State};
use axum::http::{HeaderMap, HeaderName, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use reqwest::Url;

use crate::core::{is_official_indof1_url, url_encode, IndoF1Core};
use crate::deep_link::{ct_eq, DeepLinkForwardRequest};

pub type DeepLinkCallback = Arc<dyn Fn(String) + Send + Sync>;

#[derive(Clone)]
struct ProxyState {
    core: Arc<IndoF1Core>,
    http: reqwest::Client,
    port: u16,
    proxy_token: String,
    ipc_token: String,
    on_deep_link: DeepLinkCallback,
}

pub async fn start_media_proxy(
    core: Arc<IndoF1Core>,
    proxy_token: String,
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
        // Re-validate every redirect target to prevent SSRF via open redirect to private/loopback IPs
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 8 {
                attempt.error("Too many redirects")
            } else if !is_safe_public_proxy_url(attempt.url()) {
                attempt.error("Blocked redirect to restricted address")
            } else {
                attempt.follow()
            }
        }))
        .build()
        .map_err(|e| e.to_string())?;

    let state = ProxyState {
        core,
        http,
        port,
        proxy_token,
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
    if state.ipc_token.is_empty() || !ct_eq(&payload.token, &state.ipc_token) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let trimmed = payload.url.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 {
        return StatusCode::BAD_REQUEST.into_response();
    }
    (state.on_deep_link)(trimmed.to_string());
    StatusCode::OK.into_response()
}

async fn handle_options(req_headers: HeaderMap) -> Response {
    let mut resp = StatusCode::NO_CONTENT.into_response();
    add_cors_headers(&req_headers, resp.headers_mut());
    resp
}

async fn handle_media(
    State(state): State<ProxyState>,
    Query(params): Query<HashMap<String, String>>,
    req_headers: HeaderMap,
) -> Response {
    // Require per-session random token so external websites/local processes cannot abuse proxy
    let token = params.get("token").map(|s| s.as_str()).unwrap_or("");
    if state.proxy_token.is_empty() || !ct_eq(token, &state.proxy_token) {
        return error_response(&req_headers, StatusCode::FORBIDDEN, "Forbidden");
    }

    let raw_target = params.get("url").map(|s| s.trim()).unwrap_or("");
    if raw_target.is_empty() || raw_target.len() > 4096 {
        return error_response(&req_headers, StatusCode::BAD_REQUEST, "Invalid url parameter");
    }

    let resolved_target = state.core.resolve_url(raw_target);
    let Ok(parsed_url) = Url::parse(&resolved_target) else {
        return error_response(&req_headers, StatusCode::BAD_REQUEST, "Invalid target url");
    };

    if !is_safe_public_proxy_url(&parsed_url) {
        return error_response(&req_headers, StatusCode::FORBIDDEN, "Restricted target");
    }

    // Prevent using media proxy to read sensitive authenticated API endpoints on app.nontonf1.my.id
    let is_official_indof1 = is_official_indof1_url(&parsed_url);
    if is_official_indof1 && is_restricted_indof1_api_path(parsed_url.path()) {
        return error_response(&req_headers, StatusCode::FORBIDDEN, "Restricted endpoint");
    }

    // Resolve DNS and block any hostname resolving to loopback/private/link-local IPs (SSRF defense)
    if !resolves_only_to_public_ips(&parsed_url).await {
        return error_response(&req_headers, StatusCode::FORBIDDEN, "Restricted host");
    }

    let hdrs = state.core.media_headers();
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
        Err(_) => return error_response(&req_headers, StatusCode::BAD_GATEWAY, "Upstream error"),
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
                    rewrite_m3u8(&text, &final_url, state.port, &state.proxy_token)
                } else {
                    text
                };
                let mut out = Response::builder()
                    .status(status)
                    .header("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8")
                    .header("Cache-Control", "no-store")
                    .header("X-Content-Type-Options", "nosniff")
                    .body(Body::from(rewritten))
                    .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
                add_cors_headers(&req_headers, out.headers_mut());
                return out;
            }
            Err(_) => {
                return error_response(
                    &req_headers,
                    StatusCode::BAD_GATEWAY,
                    "Playlist read error",
                );
            }
        }
    }

    let mut builder = Response::builder()
        .status(status)
        .header("X-Content-Type-Options", "nosniff");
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
    add_cors_headers(&req_headers, out.headers_mut());
    out
}

pub fn is_restricted_indof1_api_path(path: &str) -> bool {
    let lower = path.to_ascii_lowercase();
    lower.starts_with("/api/auth")
        || lower.starts_with("/api/admin")
        || lower.starts_with("/api/dm")
        || lower.starts_with("/api/friends")
        || lower.starts_with("/api/users")
        || lower.starts_with("/api/chat")
}

pub fn is_safe_public_proxy_url(url: &Url) -> bool {
    if url.scheme() != "http" && url.scheme() != "https" {
        return false;
    }
    if !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    let Some(host_str) = url.host_str() else {
        return false;
    };
    let host_lower = host_str.trim_end_matches('.').to_ascii_lowercase();
    if host_lower.is_empty()
        || host_lower == "localhost"
        || host_lower.ends_with(".localhost")
        || host_lower.ends_with(".local")
        || host_lower.ends_with(".internal")
        || host_lower.ends_with(".home.arpa")
    {
        return false;
    }
    if let Ok(ip) = host_str.trim_matches(&['[', ']'][..]).parse::<IpAddr>() {
        return is_public_ip(ip);
    }
    true
}

fn is_public_ipv4(ip: Ipv4Addr) -> bool {
    let [a, b, _, _] = ip.octets();
    !(ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_multicast()
        || ip.is_documentation()
        || a == 0
        || (a == 100 && (64..=127).contains(&b))) // CGNAT 100.64.0.0/10
}

fn is_public_ipv6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return is_public_ipv4(v4);
    }
    let seg0 = ip.segments()[0];
    let is_ula = (seg0 & 0xfe00) == 0xfc00; // fc00::/7
    let is_link_local = (seg0 & 0xffc0) == 0xfe80; // fe80::/10
    !(ip.is_loopback() || ip.is_unspecified() || ip.is_multicast() || is_ula || is_link_local)
}

pub fn is_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_public_ipv4(v4),
        IpAddr::V6(v6) => is_public_ipv6(v6),
    }
}

async fn resolves_only_to_public_ips(url: &Url) -> bool {
    let Some(host) = url.host_str() else {
        return false;
    };
    let port = url.port_or_known_default().unwrap_or(443);
    let Ok(addrs) = tokio::net::lookup_host((host, port)).await else {
        return false;
    };
    let mut saw_any = false;
    for addr in addrs {
        saw_any = true;
        if !is_public_ip(addr.ip()) {
            return false;
        }
    }
    saw_any
}

fn rewrite_m3u8(playlist: &str, base_url: &Url, port: u16, proxy_token: &str) -> String {
    let encoded_tok = url_encode(proxy_token);
    let wrap = |raw_uri: &str| -> String {
        let trimmed = raw_uri.trim();
        if trimmed.is_empty() {
            return String::new();
        }
        let abs = base_url
            .join(trimmed)
            .map(|u| u.to_string())
            .unwrap_or_else(|_| trimmed.to_string());
        format!(
            "http://127.0.0.1:{port}/media?url={}&token={encoded_tok}",
            url_encode(&abs)
        )
    };

    let mut out = String::with_capacity(playlist.len() + 512);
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

fn is_allowed_webview_origin(origin: &str) -> bool {
    matches!(
        origin.trim().to_ascii_lowercase().as_str(),
        "http://tauri.localhost"
            | "https://tauri.localhost"
            | "tauri://localhost"
            | "http://localhost:1420"
            | "http://127.0.0.1:1420"
    )
}

fn add_cors_headers(req_headers: &HeaderMap, headers: &mut HeaderMap) {
    if let Some(origin) = req_headers.get("origin").and_then(|v| v.to_str().ok()) {
        if is_allowed_webview_origin(origin) {
            if let Ok(val) = HeaderValue::from_str(origin) {
                headers.insert(HeaderName::from_static("access-control-allow-origin"), val);
                headers.insert(
                    HeaderName::from_static("vary"),
                    HeaderValue::from_static("Origin"),
                );
            }
        }
    }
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

fn error_response(req_headers: &HeaderMap, status: StatusCode, msg: &str) -> Response {
    let mut resp = (status, msg.to_string()).into_response();
    add_cors_headers(req_headers, resp.headers_mut());
    resp
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_ssrf_private_and_loopback_urls() {
        assert!(!is_safe_public_proxy_url(&Url::parse("http://127.0.0.1:8080/secret").unwrap()));
        assert!(!is_safe_public_proxy_url(&Url::parse("http://localhost/admin").unwrap()));
        assert!(!is_safe_public_proxy_url(&Url::parse("http://169.254.169.254/latest/meta-data").unwrap()));
        assert!(!is_safe_public_proxy_url(&Url::parse("http://192.168.1.1/").unwrap()));
        assert!(!is_safe_public_proxy_url(&Url::parse("http://10.0.0.1/").unwrap()));
        assert!(!is_safe_public_proxy_url(&Url::parse("http://[::1]:3000/").unwrap()));
        assert!(!is_safe_public_proxy_url(&Url::parse("http://[::ffff:127.0.0.1]/").unwrap()));
        assert!(!is_safe_public_proxy_url(&Url::parse("file:///C:/Windows/win.ini").unwrap()));
        assert!(is_safe_public_proxy_url(&Url::parse("https://app.nontonf1.my.id/api/f1tv/live.m3u8").unwrap()));
        assert!(is_safe_public_proxy_url(&Url::parse("https://media.formula1.com/image.png").unwrap()));
    }

    #[test]
    fn blocks_sensitive_indof1_api_paths_in_media_proxy() {
        assert!(is_restricted_indof1_api_path("/api/auth/me"));
        assert!(is_restricted_indof1_api_path("/api/admin/users"));
        assert!(is_restricted_indof1_api_path("/api/dm/42"));
        assert!(is_restricted_indof1_api_path("/api/friends"));
        assert!(!is_restricted_indof1_api_path("/api/f1tv/live.m3u8"));
        assert!(!is_restricted_indof1_api_path("/proxy"));
        assert!(!is_restricted_indof1_api_path("/uploads/avatar.jpg"));
    }

    #[test]
    fn allows_only_tauri_webview_origins_in_cors() {
        assert!(is_allowed_webview_origin("http://tauri.localhost"));
        assert!(is_allowed_webview_origin("https://tauri.localhost"));
        assert!(is_allowed_webview_origin("tauri://localhost"));
        assert!(!is_allowed_webview_origin("https://evil.example"));
        assert!(!is_allowed_webview_origin("null"));
    }
}
