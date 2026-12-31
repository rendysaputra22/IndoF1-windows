import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";

export interface AppBootstrapConfig {
  proxy_base_url: string;
  proxy_token?: string;
  base_url: string;
  viewer_id: string;
  cached_user_json: string;
  last_identifier: string;
  version_code?: number;
  version_name?: string;
}

export interface WindowsUpdateInfo {
  ok: boolean;
  available: boolean;
  has_update: boolean;
  platform: string;
  current_version_code: number;
  current_version_name: string;
  latest_version: string;
  latest_version_code: number;
  min_supported_version_code: number;
  force_update: boolean;
  mandatory: boolean;
  title: string;
  release_notes: string;
  pub_date: string;
  download_url: string;
  file_name: string;
  file_size_bytes: number;
  sha256: string;
}

export interface UpdateProgressEvent {
  stage: "downloading" | "verifying" | "ready" | "error" | "cancelled";
  downloaded_bytes: number;
  total_bytes: number;
  progress: number;
  file_path: string;
  message: string;
}

export interface OAuthDeepLinkPayload {
  raw_url: string;
  code: string;
  error: string;
}

let cachedConfig: AppBootstrapConfig = {
  proxy_base_url: "",
  proxy_token: "",
  base_url: "https://app.nontonf1.my.id",
  viewer_id: "win_default",
  cached_user_json: "",
  last_identifier: "",
  version_code: 3,
  version_name: "1.1.1",
};

export async function loadAppConfig(): Promise<AppBootstrapConfig> {
  try {
    const cfg = await invoke<AppBootstrapConfig>("get_app_config");
    cachedConfig = cfg;
    return cfg;
  } catch {
    return cachedConfig;
  }
}

export function getCachedConfig(): AppBootstrapConfig {
  return cachedConfig;
}

export function resolveUrl(path?: string | null): string {
  const p = (path || "").trim();
  if (!p) return "";
  if (p.startsWith("http://") || p.startsWith("https://")) return p;
  if (p.startsWith("/")) return `${cachedConfig.base_url}${p}`;
  return `${cachedConfig.base_url}/${p}`;
}

export function proxyMediaUrl(rawUrl?: string | null): string {
  const full = resolveUrl(rawUrl);
  if (!full) return "";
  if (!cachedConfig.proxy_base_url) return full;
  const tok = cachedConfig.proxy_token
    ? `&token=${encodeURIComponent(cachedConfig.proxy_token)}`
    : "";
  return `${cachedConfig.proxy_base_url}/media?url=${encodeURIComponent(full)}${tok}`;
}

export async function apiCall<T = any>(
  action: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  return await invoke<T>("api_call", { action, params });
}

export async function openExternalUrl(url: string): Promise<void> {
  await invoke("open_external_url", { url });
}

export async function setFullscreenMode(fullscreen: boolean): Promise<void> {
  await invoke("set_fullscreen_mode", { fullscreen });
}

export async function setMiniOverlayMode(enabled: boolean, width?: number): Promise<void> {
  await invoke("set_mini_overlay_mode", { enabled, width: width ?? null });
}

export async function resizeMiniOverlay(width: number): Promise<void> {
  await invoke("resize_mini_overlay", { width });
}

export async function startWindowDrag(): Promise<void> {
  await invoke("start_window_drag");
}

export async function minimizeWindow(): Promise<void> {
  await invoke("window_minimize");
}

export async function toggleMaximizeWindow(): Promise<void> {
  await invoke("window_toggle_maximize");
}

export async function closeAppWindow(): Promise<void> {
  await invoke("window_close_app");
}

export async function checkWindowsUpdate(): Promise<WindowsUpdateInfo> {
  return await invoke<WindowsUpdateInfo>("check_windows_update");
}

export async function downloadWindowsUpdate(info: WindowsUpdateInfo): Promise<string> {
  return await invoke<string>("download_windows_update", { info });
}

export async function cancelWindowsUpdate(): Promise<void> {
  await invoke("cancel_windows_update");
}

export async function applyWindowsUpdate(filePath: string): Promise<void> {
  await invoke("apply_windows_update", { filePath });
}

export async function listenUpdateProgress(
  handler: (ev: UpdateProgressEvent) => void
): Promise<UnlistenFn> {
  return await listen<UpdateProgressEvent>("update-progress", (e) => handler(e.payload));
}

export async function consumePendingDeepLink(): Promise<OAuthDeepLinkPayload | null> {
  try {
    return await invoke<OAuthDeepLinkPayload | null>("consume_pending_deep_link");
  } catch {
    return null;
  }
}

export async function listenOAuthDeepLink(
  handler: (ev: OAuthDeepLinkPayload) => void
): Promise<UnlistenFn> {
  return await listen<OAuthDeepLinkPayload>("oauth-deep-link", (e) => handler(e.payload));
}

export async function listenAdminAnnouncement(
  handler: (ann: Record<string, unknown>) => void
): Promise<UnlistenFn> {
  return await listen<Record<string, unknown>>("admin-announcement", (e) => handler(e.payload));
}
