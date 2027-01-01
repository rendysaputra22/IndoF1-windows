import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Code2,
  Crown,
  Download,
  Eye,
  EyeOff,
  Film,
  Flag,
  HeartHandshake,
  Home,
  LogIn,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Shield,
  ShieldCheck,
  Square,
  Tv,
  User,
  X,
} from "lucide-react";
import {
  apiCall,
  applyWindowsUpdate,
  cancelWindowsUpdate,
  checkWindowsUpdate,
  closeAppWindow,
  consumePendingDeepLink,
  downloadWindowsUpdate,
  listenAdminAnnouncement,
  listenOAuthDeepLink,
  listenUpdateProgress,
  loadAppConfig,
  minimizeWindow,
  openExternalUrl,
  proxyMediaUrl,
  resolveUrl,
  setFullscreenMode,
  setMiniOverlayMode,
  toggleMaximizeWindow,
} from "./lib/api";
import {
  APP_TABS,
  ActiveMotoGpReplayTarget,
  ActiveReplayTarget,
  AdminActivityItem,
  AdminStatsResponse,
  Announcement,
  AppTab,
  AuthProvidersResponse,
  AutoBroadcastResponse,
  ChatMessage,
  ChatStickerPack,
  ChatStickersResponse,
  DmMessage,
  FriendsSummaryResponse,
  ImsaStatusResponse,
  LeaderboardResponse,
  LiveStreamChoice,
  MotoGpAutoResponse,
  MotoGpCalendarResponse,
  MotoGpLiveTimingResponse,
  MotoGpReplayDetail,
  MotoGpReplayRoundItem,
  MotoGpReplaysResponse,
  MotoGpResultsResponse,
  MotoGpStandingsResponse,
  MotoGpStatusInfo,
  MotoGpStreamChoice,
  NewsArticleDetail,
  NewsItem,
  PublicUser,
  ReplayDetail,
  ReplayRoundItem,
  ResolvedLiveStream,
  ScheduleResponse,
  StatsResponse,
  TeamRadioItem,
  TrackingFrame,
  TrackingSessionResponse,
  TrackingWindowResponse,
  UserProfile,
  deriveBroadcastSignal,
} from "./lib/types";
import { LaunchSplashScreen } from "./components/LaunchSplashScreen";
import { LiquidGlassSurface, ModalSheet } from "./components/LiquidGlass";
import { AppUpdateUiState, UpdateOverlay } from "./components/UpdateOverlay";
import { HomeScreen } from "./screens/HomeScreen";
import { LiveScreen } from "./screens/LiveScreen";
import { ReplaysScreen } from "./screens/ReplaysScreen";
import { StatsScreen } from "./screens/StatsScreen";
import { ScheduleScreen } from "./screens/ScheduleScreen";
import { AuthSheetContent } from "./screens/AuthSheet";
import { ProfileSocialSheetContent } from "./screens/ProfileSocialScreen";
import { DonateScreen } from "./screens/DonateScreen";
import { DeveloperInfoScreen } from "./screens/DeveloperInfoScreen";
import { MotoGpScreen } from "./screens/MotoGpScreen";
import { ImsaScreen } from "./screens/ImsaScreen";
import { NobarScreen } from "./screens/NobarScreen";
import { AdminScreen } from "./screens/AdminScreen";
import { PremiumScreen } from "./screens/PremiumScreen";
import { OfflineScreen } from "./screens/OfflineScreen";

export const App: React.FC = () => {
  const [selectedTab, setSelectedTab] = useState<AppTab>("HOME");
  const [bootstrapReady, setBootstrapReady] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [savedLoginIdentifier, setSavedLoginIdentifier] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authProviders, setAuthProviders] = useState<AuthProvidersResponse>({
    google: true,
    email_otp: true,
    password_reset: true,
  });

  const [showAuthSheet, setShowAuthSheet] = useState(false);
  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showDonateScreen, setShowDonateScreen] = useState(false);
  const [showDeveloperScreen, setShowDeveloperScreen] = useState(false);
  const [showMotoGpScreen, setShowMotoGpScreen] = useState(false);
  const [showImsaScreen, setShowImsaScreen] = useState(false);
  const [showNobarScreen, setShowNobarScreen] = useState(false);
  const [showAdminScreen, setShowAdminScreen] = useState(false);
  const [showPremiumScreen, setShowPremiumScreen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [spoilerFree, setSpoilerFree] = useState<boolean>(() => {
    try {
      return localStorage.getItem("indof1_spoiler_free_v1") === "1";
    } catch {
      return false;
    }
  });
  const toggleSpoilerFree = useCallback(() => {
    setSpoilerFree((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("indof1_spoiler_free_v1", next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);
  const latestMotoGpPosRef = useRef(0);

  // Desktop Auto-Update state (/api/desktop/version?platform=windows)
  const [appVersionName, setAppVersionName] = useState("1.3.0");
  const [updateState, setUpdateState] = useState<AppUpdateUiState>({ kind: "idle" });
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const dismissedUpdateCodeRef = useRef<number>(0);
  const handledOAuthCodeRef = useRef<string>("");

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMiniOverlay, setIsMiniOverlay] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [retryingNetwork, setRetryingNetwork] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
  const [minSplashElapsed, setMinSplashElapsed] = useState(false);

  // Domain state
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);

  const [autoLoading, setAutoLoading] = useState(true);
  const [autoError, setAutoError] = useState<string | null>(null);
  const [autoData, setAutoData] = useState<AutoBroadcastResponse | null>(null);
  const serverClockOffsetRef = useRef(0);
  const [liveStreamChoice, setLiveStreamChoice] = useState<LiveStreamChoice>("NORMAL");
  const userPickedLiveModeRef = useRef(false);
  const [viewerCount, setViewerCount] = useState(0);

  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [openArticle, setOpenArticle] = useState<NewsArticleDetail | null>(null);
  const [articleLoading, setArticleLoading] = useState(false);
  const [articleTranslated, setArticleTranslated] = useState(true);

  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ScheduleResponse | null>(null);

  const [leaderboardSubmitting, setLeaderboardSubmitting] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);

  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [statsYear, setStatsYear] = useState(2026);
  const [stats, setStats] = useState<StatsResponse | null>(null);

  const [replayYears, setReplayYears] = useState<number[]>([2026, 2025, 2024]);
  const [selectedReplayYear, setSelectedReplayYear] = useState(2026);
  const [replaysLoading, setReplaysLoading] = useState(true);
  const [replaysError, setReplaysError] = useState<string | null>(null);
  const [replays, setReplays] = useState<ReplayRoundItem[]>([]);
  const [activeReplayTarget, setActiveReplayTarget] = useState<ActiveReplayTarget | null>(null);
  const [activeReplayDetail, setActiveReplayDetail] = useState<ReplayDetail | null>(null);
  const [activeReplayLoading, setActiveReplayLoading] = useState(false);
  const [activeReplayError, setActiveReplayError] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatSending, setChatSending] = useState(false);
  const [chatStickerPacks, setChatStickerPacks] = useState<ChatStickerPack[]>([]);
  const [chatCooldownUntilMs, setChatCooldownUntilMs] = useState(0);
  const [chatCooldownSec, setChatCooldownSec] = useState(0);
  const chatLastIdRef = useRef(0);

  const [motogpViewerCount, setMotogpViewerCount] = useState(0);
  const [imsaStatus, setImsaStatus] = useState<ImsaStatusResponse | null>(null);
  const [imsaAdminBusy, setImsaAdminBusy] = useState(false);
  const [imsaViewerCount, setImsaViewerCount] = useState(0);
  const [imsaChatMessages, setImsaChatMessages] = useState<ChatMessage[]>([]);
  const [imsaChatSending, setImsaChatSending] = useState(false);
  const imsaChatLastIdRef = useRef(0);

  const [trackingSession, setTrackingSession] = useState<TrackingSessionResponse | null>(null);
  const [trackingWindow, setTrackingWindow] = useState<TrackingWindowResponse | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [radioTranscripts, setRadioTranscripts] = useState<Record<string, [string, string]>>({});
  const latestPlaybackPosRef = useRef(0);

  const [friendsSummary, setFriendsSummary] = useState<FriendsSummaryResponse>({});
  const [userSearchResults, setUserSearchResults] = useState<PublicUser[]>([]);
  const [activeDmPeer, setActiveDmPeer] = useState<PublicUser | null>(null);
  const [dmMessages, setDmMessages] = useState<DmMessage[]>([]);
  const [dmLoading, setDmLoading] = useState(false);
  const dmLastIdRef = useRef(0);

  const [adminStats, setAdminStats] = useState<AdminStatsResponse | null>(null);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminActivity, setAdminActivity] = useState<AdminActivityItem[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);

  // MotoGP state (Auto-Replay Simulcast + Live TV + Replays + Chat + PulseLive Telemetry)
  const [motogpStatus, setMotogpStatus] = useState<MotoGpStatusInfo | null>(null);
  const [motogpAuto, setMotogpAuto] = useState<MotoGpAutoResponse | null>(null);
  const [motogpAutoLoading, setMotogpAutoLoading] = useState(false);
  const motogpClockOffsetRef = useRef(0);
  const [motogpStreamChoice, setMotogpStreamChoice] = useState<MotoGpStreamChoice>("REPLAY");
  const userPickedMotogpModeRef = useRef(false);
  const [motogpLiveTiming, setMotogpLiveTiming] = useState<MotoGpLiveTimingResponse | null>(null);
  const [motogpLiveTimingLoading, setMotogpLiveTimingLoading] = useState(false);
  const [motogpLiveTimingError, setMotogpLiveTimingError] = useState<string | null>(null);
  const [motogpCalendar, setMotogpCalendar] = useState<MotoGpCalendarResponse | null>(null);
  const [motogpCalendarLoading, setMotogpCalendarLoading] = useState(false);
  const [motogpCalendarError, setMotogpCalendarError] = useState<string | null>(null);
  const [motogpStandings, setMotogpStandings] = useState<MotoGpStandingsResponse | null>(null);
  const [motogpStandingsCategory, setMotogpStandingsCategory] = useState("MotoGP");
  const [motogpStandingsLoading, setMotogpStandingsLoading] = useState(false);
  const [motogpStandingsError, setMotogpStandingsError] = useState<string | null>(null);
  const [motogpResults, setMotogpResults] = useState<MotoGpResultsResponse | null>(null);
  const [motogpResultsLoading, setMotogpResultsLoading] = useState(false);
  const [motogpResultsError, setMotogpResultsError] = useState<string | null>(null);
  const [motogpChatMessages, setMotogpChatMessages] = useState<ChatMessage[]>([]);
  const [motogpChatSending, setMotogpChatSending] = useState(false);
  const motogpChatLastIdRef = useRef(0);
  const [motogpReplayYears, setMotogpReplayYears] = useState<number[]>([2026, 2025, 2024, 2023]);
  const [selectedMotogpReplayYear, setSelectedMotogpReplayYear] = useState(2026);
  const [motogpReplays, setMotogpReplays] = useState<MotoGpReplayRoundItem[]>([]);
  const [motogpReplaysLoading, setMotogpReplaysLoading] = useState(false);
  const [motogpReplaysError, setMotogpReplaysError] = useState<string | null>(null);
  const [activeMotogpReplayTarget, setActiveMotogpReplayTarget] = useState<ActiveMotoGpReplayTarget | null>(null);
  const [activeMotogpReplayDetail, setActiveMotogpReplayDetail] = useState<MotoGpReplayDetail | null>(null);
  const [activeMotogpReplayLoading, setActiveMotogpReplayLoading] = useState(false);
  const [activeMotogpReplayError, setActiveMotogpReplayError] = useState<string | null>(null);
  const motogpAutoRef = useRef(motogpAuto);
  motogpAutoRef.current = motogpAuto;

  // Refs for stable polling closures
  const autoDataRef = useRef(autoData);
  autoDataRef.current = autoData;
  const liveChoiceRef = useRef(liveStreamChoice);
  liveChoiceRef.current = liveStreamChoice;
  const trackingSessionRef = useRef(trackingSession);
  trackingSessionRef.current = trackingSession;
  const trackingWindowRef = useRef(trackingWindow);
  trackingWindowRef.current = trackingWindow;
  const trackingLoadingRef = useRef(trackingLoading);
  trackingLoadingRef.current = trackingLoading;
  const userRef = useRef(user);
  userRef.current = user;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const currentSimulcastPositionSec = useCallback((): number | null => {
    const sim = autoDataRef.current?.simulcast;
    if (!sim) return null;
    const dur = sim.duration_seconds && sim.duration_seconds > 0 ? sim.duration_seconds : null;
    if (sim.started_at && sim.started_at > 0) {
      const serverNowEst = Date.now() / 1000 + serverClockOffsetRef.current;
      const elapsed = Math.max(0, serverNowEst - sim.started_at);
      return dur != null ? elapsed % dur : elapsed;
    }
    return sim.position_seconds != null && sim.position_seconds >= 0 ? sim.position_seconds : null;
  }, []);

  const fetchTrackingWindowOnce = useCallback(
    async (ts: TrackingSessionResponse, mode: string, overrideOffset?: number) => {
      if (!ts.session_key) return;
      const intro = ts.saved_intro_seconds ?? ts.auto_intro_seconds ?? 0;
      const offset =
        overrideOffset ??
        (mode === "live"
          ? ts.live_delay_seconds ?? 25
          : Math.max(
              0,
              (latestPlaybackPosRef.current > 1
                ? latestPlaybackPosRef.current
                : currentSimulcastPositionSec() ?? 600) - intro
            ));
      try {
        const win = await apiCall<TrackingWindowResponse>("get_tracking_window", {
          source: ts.source || "openf1",
          session_key: ts.session_key,
          offset,
          mode,
        });
        setTrackingWindow((prev) => {
          const prevFrames = mode === "replay" ? prev?.frames || [] : [];
          const newFrames = win.frames || [];
          if (prevFrames.length > 0 && newFrames.length > 0) {
            const byOffset = new Map<number, TrackingFrame>();
            prevFrames.forEach((f) => byOffset.set(Math.trunc(f.offset), f));
            newFrames.forEach((f) => byOffset.set(Math.trunc(f.offset), f));
            const anchor =
              (latestPlaybackPosRef.current > 1
                ? latestPlaybackPosRef.current
                : currentSimulcastPositionSec() ?? offset) - intro;
            const merged = Array.from(byOffset.values())
              .filter((f) => f.offset >= anchor - 30 && f.offset <= anchor + 120)
              .sort((a, b) => a.offset - b.offset);
            return { ...win, frames: merged.length ? merged : newFrames };
          }
          return win;
        });
      } catch {
        // silent
      }
    },
    [currentSimulcastPositionSec]
  );

  const syncTrackingForAuto = useCallback(
    async (data: AutoBroadcastResponse) => {
      setTrackingLoading(true);
      const isLiveMode =
        data.mode === "live" ||
        (liveChoiceRef.current === "F1TV" &&
          (data.f1tv?.active_race_live === true || data.f1tv?.is_race_day === true));
      const mode = isLiveMode ? "live" : "replay";
      const raceEv = data.live_session?.active_session || data.f1tv?.race;
      const rep = data.replay;
      const year = isLiveMode
        ? (raceEv?.year && raceEv.year > 0 ? raceEv.year : rep?.year || data.year || 2026)
        : rep?.year || data.year || 2026;
      const name = isLiveMode ? raceEv?.gp_name || rep?.name || "" : rep?.name || "";
      const location = isLiveMode ? raceEv?.location || rep?.location || "" : rep?.location || "";
      const session = isLiveMode
        ? raceEv?.session_key || "race"
        : rep?.session || "race";
      const replayKey =
        !isLiveMode && rep ? `${rep.year}:${rep.round}:${rep.session}:${rep.player}` : "";

      try {
        const ts = await apiCall<TrackingSessionResponse>("get_tracking_session", {
          year,
          name,
          location,
          session,
          mode,
          replay_key: replayKey,
          video_duration: isLiveMode ? 0 : rep?.duration_seconds || 0,
        });
        setTrackingSession(ts);
        setTrackingLoading(false);
        if (ts.available && ts.session_key) {
          fetchTrackingWindowOnce(ts, mode);
        }
      } catch {
        setTrackingLoading(false);
      }
    },
    [fetchTrackingWindowOnce]
  );

  const loadAnnouncement = useCallback(async () => {
    try {
      const resp = await apiCall<{ announcement?: Announcement }>("get_announcement");
      if (resp.announcement) setAnnouncement(resp.announcement);
    } catch {
      // ignore
    }
  }, []);

  const loadLeaderboard = useCallback(async () => {
    try {
      const lb = await apiCall<LeaderboardResponse>("get_leaderboard");
      setLeaderboard(lb);
    } catch {
      // ignore
    }
  }, []);

  const loadAuto = useCallback(
    async (force = false, silent = false) => {
      if (!silent) {
        setAutoLoading(true);
        setAutoError(null);
      }
      const reqStartMs = Date.now();
      try {
        const data = await apiCall<AutoBroadcastResponse>("get_auto", { force });
        const reqEndMs = Date.now();
        const rttHalfSec = Math.min(4000, Math.max(0, reqEndMs - reqStartMs)) / 2000;
        const serverNow =
          (data.simulcast?.server_now && data.simulcast.server_now > 0
            ? data.simulcast.server_now
            : data.server_now && data.server_now > 0
              ? data.server_now
              : null);
        if (serverNow != null) {
          serverClockOffsetRef.current = serverNow + rttHalfSec - reqEndMs / 1000;
        }

        const prevAuto = autoDataRef.current;
        const prevRaceDay = Boolean(
          prevAuto?.f1tv &&
            (prevAuto.f1tv.auto_switch ||
              prevAuto.f1tv.is_race_day ||
              prevAuto.f1tv.active_race_live)
        );
        const f1tv = data.f1tv;
        const shouldAutoF1Tv = Boolean(
          f1tv &&
            f1tv.available &&
            (f1tv.auto_switch || f1tv.is_race_day || f1tv.active_race_live)
        );
        const enteredRaceDay = !prevRaceDay && shouldAutoF1Tv;

        if (enteredRaceDay) {
          setLiveStreamChoice("F1TV");
          userPickedLiveModeRef.current = false;
          const gp = f1tv?.race?.gp_name ? ` (${f1tv.race.gp_name})` : "";
          showToast(`Hari Race aktif${gp}! Stream dialihkan otomatis ke F1 TV.`);
        } else if (!userPickedLiveModeRef.current) {
          setLiveStreamChoice(shouldAutoF1Tv ? "F1TV" : "NORMAL");
        }

        setAutoLoading(false);
        setAutoError(null);
        setAutoData(data);
        if (data.live_viewers) {
          setViewerCount((v) => Math.max(v, data.live_viewers || 0));
        }
        if (!silent || !trackingSessionRef.current) {
          syncTrackingForAuto(data);
        }
      } catch (err: any) {
        if (!silent) {
          setAutoLoading(false);
          setAutoError(String(err || "Gagal memuat status siaran."));
        }
      }
    },
    [showToast, syncTrackingForAuto]
  );

  const loadSchedule = useCallback(async (force = false) => {
    setScheduleLoading(true);
    setScheduleError(null);
    try {
      const s = await apiCall<ScheduleResponse>("get_schedule", { force });
      setSchedule(s);
      setScheduleLoading(false);
    } catch (err: any) {
      setScheduleLoading(false);
      setScheduleError(String(err));
    }
  }, []);

  const loadNews = useCallback(async (force = false) => {
    setNewsLoading(true);
    setNewsError(null);
    try {
      const n = await apiCall<{ articles?: NewsItem[] }>("get_news", { limit: 16, force });
      setNews(n.articles || []);
      setNewsLoading(false);
    } catch (err: any) {
      setNewsLoading(false);
      setNewsError(String(err));
    }
  }, []);

  const loadStats = useCallback(async (year: number, force = false) => {
    setStatsYear(year);
    setStatsLoading(true);
    setStatsError(null);
    try {
      const s = await apiCall<StatsResponse>("get_stats", { year, force });
      setStats(s);
      setStatsLoading(false);
    } catch (err: any) {
      setStatsLoading(false);
      setStatsError(String(err));
    }
  }, []);

  const loadReplayCatalog = useCallback(async (year: number) => {
    setSelectedReplayYear(year);
    setReplaysLoading(true);
    setReplaysError(null);
    try {
      apiCall<{ years?: number[] }>("get_years")
        .then((yr) => {
          if (yr.years && yr.years.length > 0) setReplayYears(yr.years);
        })
        .catch(() => {});
      const resp = await apiCall<{ rounds?: ReplayRoundItem[] }>("get_replays", { year });
      setReplays(resp.rounds || []);
      setReplaysLoading(false);
    } catch (err: any) {
      setReplaysLoading(false);
      setReplaysError(String(err));
    }
  }, []);

  const loadFriends = useCallback(async () => {
    if (!userRef.current) return;
    try {
      const resp = await apiCall<FriendsSummaryResponse>("get_friends");
      setFriendsSummary(resp);
    } catch {
      // ignore
    }
  }, []);

  const runCheckForUpdates = useCallback(
    async (manual = false) => {
      if (manual) setCheckingUpdate(true);
      try {
        const info = await checkWindowsUpdate();
        if (info.current_version_name) setAppVersionName(info.current_version_name);
        if (info.has_update) {
          if (!manual && !info.mandatory && dismissedUpdateCodeRef.current === info.latest_version_code) {
            return;
          }
          setUpdateState((cur) => {
            if (cur.kind === "downloading" || cur.kind === "verifying" || cur.kind === "ready") {
              return cur;
            }
            return { kind: "available", info };
          });
        } else if (manual) {
          showToast(`IndoF1 Desktop v${info.current_version_name || appVersionName} sudah versi terbaru.`);
        }
      } catch (err: any) {
        if (manual) {
          showToast(String(err || "Gagal memeriksa pembaruan."));
        }
      } finally {
        if (manual) setCheckingUpdate(false);
      }
    },
    [appVersionName, showToast]
  );

  const handleStartUpdate = useCallback(async () => {
    const info =
      updateState.kind === "available" || updateState.kind === "error"
        ? updateState.info
        : null;
    if (!info) return;

    setUpdateState({
      kind: "downloading",
      info,
      downloadedBytes: 0,
      totalBytes: info.file_size_bytes || 0,
      progress: 0,
    });
    try {
      const filePath = await downloadWindowsUpdate(info);
      setUpdateState({ kind: "ready", info, filePath });
      // Automatically launch verified installer/updater & exit old app
      await applyWindowsUpdate(filePath);
    } catch (err: any) {
      const msg = String(err || "Gagal mengunduh pembaruan.");
      if (msg.toLowerCase().includes("dibatalkan")) {
        setUpdateState({ kind: "idle" });
      } else {
        setUpdateState({ kind: "error", info, message: msg });
      }
    }
  }, [updateState]);

  const handleApplyUpdate = useCallback(
    async (filePath: string) => {
      try {
        await applyWindowsUpdate(filePath);
      } catch (err: any) {
        if (updateState.kind === "ready") {
          setUpdateState({
            kind: "error",
            info: updateState.info,
            message: String(err || "Gagal menjalankan installer."),
          });
        }
      }
    },
    [updateState]
  );

  const handleDismissUpdate = useCallback(() => {
    // Force update aktif: tidak bisa dilewati
    return;
  }, []);

  const handleGoogleCompleteCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code || handledOAuthCodeRef.current === code) return;
      handledOAuthCodeRef.current = code;
      setAuthLoading(true);
      try {
        const res = await apiCall<{ user?: UserProfile }>("complete_google_auth", { code });
        if (res.user) {
          setUser(res.user);
          userRef.current = res.user;
          setShowAuthSheet(false);
          showToast("Berhasil masuk dengan Google.");
          loadFriends();
        } else {
          handledOAuthCodeRef.current = "";
          showToast("Login Google gagal: data akun tidak diterima.");
        }
      } catch (err: any) {
        handledOAuthCodeRef.current = "";
        showToast(String(err || "Login Google gagal."));
      } finally {
        setAuthLoading(false);
      }
    },
    [loadFriends, showToast]
  );

  // Listen for automatic `indof1://auth/complete?code=...` deep-link callbacks from Windows
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    const processPayload = (payload: { code?: string; error?: string } | null) => {
      if (!payload) return;
      if (payload.error) {
        showToast(`Login Google dibatalkan: ${payload.error}`);
        return;
      }
      if (payload.code) {
        handleGoogleCompleteCode(payload.code);
      }
    };

    listenOAuthDeepLink((payload) => {
      consumePendingDeepLink().catch(() => {});
      processPayload(payload);
    })
      .then((fn) => {
        unlisten = fn;
        return consumePendingDeepLink();
      })
      .then((pending) => {
        if (pending) processPayload(pending);
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, [handleGoogleCompleteCode, showToast]);

  // Listen for real-time Rust download & SHA-256 verification progress events
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listenUpdateProgress((ev) => {
      setUpdateState((cur) => {
        if (cur.kind === "idle") return cur;
        const info = cur.info;
        if (ev.stage === "downloading") {
          return {
            kind: "downloading",
            info,
            downloadedBytes: ev.downloaded_bytes,
            totalBytes: ev.total_bytes,
            progress: ev.progress,
          };
        }
        if (ev.stage === "verifying") {
          return { kind: "verifying", info };
        }
        if (ev.stage === "ready") {
          return { kind: "ready", info, filePath: ev.file_path };
        }
        if (ev.stage === "cancelled") {
          return { kind: "idle" };
        }
        if (ev.stage === "error") {
          return { kind: "error", info, message: ev.message || "Gagal mengunduh update." };
        }
        return cur;
      });
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  // Sync live admin announcements emitted by the background Windows notification watcher
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    listenAdminAnnouncement((ann) => {
      setAnnouncement(ann as unknown as Announcement);
      setAnnouncementDismissed(false);
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const bootstrapAll = useCallback(async () => {
    const cfg = await loadAppConfig();
    if (cfg.version_name) setAppVersionName(cfg.version_name);
    if (cfg.last_identifier) setSavedLoginIdentifier(cfg.last_identifier);
    if (cfg.cached_user_json) {
      try {
        setUser(JSON.parse(cfg.cached_user_json));
      } catch {
        // ignore
      }
    }

    (async () => {
      try {
        const me = await apiCall<{ authenticated?: boolean; user?: UserProfile }>("bootstrap_me");
        if (me.authenticated && me.user) {
          setUser(me.user);
          userRef.current = me.user;
          loadFriends();
        } else {
          setUser(null);
          userRef.current = null;
        }
      } catch {
        // ignore
      }
      try {
        const prov = await apiCall<AuthProvidersResponse>("get_auth_providers");
        setAuthProviders(prov);
      } catch {
        // ignore
      }
      setBootstrapReady(true);
    })();

    loadAnnouncement();
    loadAuto(false);
    loadSchedule(false);
    loadLeaderboard();
    loadNews(false);
    apiCall<ImsaStatusResponse>("get_imsa_status").then(setImsaStatus).catch(() => {});
    apiCall<ChatStickersResponse>("get_chat_stickers").then((r) => {
      if (r.packs?.length) setChatStickerPacks(r.packs);
    }).catch(() => {});
    runCheckForUpdates(false);
  }, [loadAnnouncement, loadAuto, loadFriends, loadLeaderboard, loadNews, loadSchedule, runCheckForUpdates]);

  useEffect(() => {
    bootstrapAll();
  }, [bootstrapAll]);

  // Splash timing matching MainActivity.kt (1050ms min, 2200ms max)
  useEffect(() => {
    const tMin = window.setTimeout(() => setMinSplashElapsed(true), 1050);
    const tMax = window.setTimeout(() => setShowLaunchSplash(false), 2200);
    return () => {
      window.clearTimeout(tMin);
      window.clearTimeout(tMax);
    };
  }, []);

  const coreDataReady = !isOnline || (bootstrapReady && (!autoLoading || autoData !== null || autoError !== null));
  useEffect(() => {
    if (minSplashElapsed && coreDataReady) {
      const t = window.setTimeout(() => setShowLaunchSplash(false), 160);
      return () => window.clearTimeout(t);
    }
  }, [minSplashElapsed, coreDataReady]);

  // Online / offline listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      bootstrapAll();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [bootstrapAll]);

  // Live watchers (auto poll, chat poll, heartbeat, tracking window) when on LIVE tab
  useEffect(() => {
    if (selectedTab !== "LIVE") {
      apiCall("viewer_leave").catch(() => {});
      return;
    }

    let cancelled = false;

    // Initial chat load
    apiCall<{ messages?: ChatMessage[] }>("get_chat", { channel: "broadcast", after_id: 0 })
      .then((res) => {
        if (cancelled) return;
        const msgs = res.messages || [];
        setChatMessages(msgs);
        chatLastIdRef.current = msgs[msgs.length - 1]?.id || 0;
      })
      .catch(() => {});

    const sendHeartbeat = () => {
      const mode =
        liveChoiceRef.current === "F1TV" || autoDataRef.current?.mode === "live"
          ? "live"
          : "replay";
      const sk =
        liveChoiceRef.current === "F1TV"
          ? "f1_f1tv"
          : autoDataRef.current?.mode === "live"
            ? "f1_live"
            : autoDataRef.current?.replay
              ? `f1_replay:${autoDataRef.current.replay.year}:${autoDataRef.current.replay.round}:${autoDataRef.current.replay.session}`
              : "f1_replay";
      apiCall<{ viewers?: number; watch_seconds?: number }>("viewer_heartbeat", { mode, stream_key: sk })
        .then((resp) => {
          if (cancelled) return;
          if (resp.viewers != null) setViewerCount(resp.viewers);
          if (resp.watch_seconds && resp.watch_seconds > 0) loadLeaderboard();
        })
        .catch(() => {});
    };
    sendHeartbeat();

    const autoTimer = window.setInterval(() => loadAuto(false, true), 20_000);
    const heartbeatTimer = window.setInterval(sendHeartbeat, 20_000);
    const chatTimer = window.setInterval(() => {
      apiCall<{ messages?: ChatMessage[] }>("get_chat", {
        channel: "broadcast",
        after_id: chatLastIdRef.current,
      })
        .then((resp) => {
          if (cancelled || !resp.messages?.length) return;
          setChatMessages((cur) => {
            const ids = new Set(cur.map((m) => m.id));
            const merged = [...cur, ...resp.messages!.filter((m) => !ids.has(m.id))].slice(-120);
            chatLastIdRef.current = merged[merged.length - 1]?.id || chatLastIdRef.current;
            return merged;
          });
        })
        .catch(() => {});
    }, 3500);

    const trackTimer = window.setInterval(() => {
      const data = autoDataRef.current;
      const ts = trackingSessionRef.current;
      if (ts && ts.available && ts.session_key) {
        const isLiveMode =
          data?.mode === "live" ||
          (liveChoiceRef.current === "F1TV" &&
            (data?.f1tv?.active_race_live === true || data?.f1tv?.is_race_day === true));
        const mode = isLiveMode ? "live" : "replay";
        const intro = ts.saved_intro_seconds ?? ts.auto_intro_seconds ?? 0;
        const basePos =
          latestPlaybackPosRef.current > 1
            ? latestPlaybackPosRef.current
            : currentSimulcastPositionSec() ?? 600;
        const desiredOffset =
          mode === "live" ? ts.live_delay_seconds ?? 25 : Math.max(0, basePos - intro);
        const curFrames = trackingWindowRef.current?.frames || [];
        const needFetch =
          mode === "live" ||
          curFrames.length === 0 ||
          desiredOffset < curFrames[0].offset - 2 ||
          desiredOffset > curFrames[curFrames.length - 1].offset - 14;
        if (needFetch) {
          const fetchOffset =
            mode === "live"
              ? ts.live_delay_seconds ?? 25
              : curFrames.length > 0 &&
                  desiredOffset >= curFrames[0].offset &&
                  desiredOffset <= curFrames[curFrames.length - 1].offset
                ? Math.max(desiredOffset, curFrames[curFrames.length - 1].offset + 1)
                : desiredOffset;
          fetchTrackingWindowOnce(ts, mode, fetchOffset);
        }
      } else if (data && !trackingLoadingRef.current) {
        syncTrackingForAuto(data);
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(autoTimer);
      window.clearInterval(heartbeatTimer);
      window.clearInterval(chatTimer);
      window.clearInterval(trackTimer);
      apiCall("viewer_leave").catch(() => {});
    };
  }, [selectedTab, loadAuto, loadLeaderboard, currentSimulcastPositionSec, fetchTrackingWindowOnce, syncTrackingForAuto]);

  // DM incremental polling
  useEffect(() => {
    if (!activeDmPeer) return;
    let cancelled = false;
    setDmLoading(true);
    setDmMessages([]);
    dmLastIdRef.current = 0;

    apiCall<{ messages?: DmMessage[] }>("get_dm", { peer_id: activeDmPeer.id, after_id: 0 })
      .then((res) => {
        if (cancelled) return;
        const msgs = res.messages || [];
        setDmMessages(msgs);
        dmLastIdRef.current = msgs[msgs.length - 1]?.id || 0;
        setDmLoading(false);
        loadFriends();
      })
      .catch((err) => {
        if (cancelled) return;
        setDmLoading(false);
        showToast(String(err || "Gagal memuat pesan."));
      });

    const t = window.setInterval(() => {
      apiCall<{ messages?: DmMessage[] }>("get_dm", {
        peer_id: activeDmPeer.id,
        after_id: dmLastIdRef.current,
      })
        .then((res) => {
          if (cancelled || !res.messages?.length) return;
          setDmMessages((cur) => {
            const ids = new Set(cur.map((m) => m.id));
            const merged = [...cur, ...res.messages!.filter((m) => !ids.has(m.id))];
            dmLastIdRef.current = merged[merged.length - 1]?.id || dmLastIdRef.current;
            return merged;
          });
        })
        .catch(() => {});
    }, 3500);

    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [activeDmPeer, loadFriends, showToast]);

  // Navigation & lazy-load per tab
  const navigateToTab = useCallback(
    (tab: AppTab) => {
      setSelectedTab(tab);
      setShowDonateScreen(false);
      setShowAdminScreen(false);
      setShowPremiumScreen(false);
      if (tab === "STATS" && !stats) loadStats(statsYear, false);
      if (tab === "REPLAYS" && replays.length === 0) loadReplayCatalog(selectedReplayYear);
    },
    [stats, statsYear, loadStats, replays.length, selectedReplayYear, loadReplayCatalog]
  );

  // Fullscreen & Mini Overlay controls
  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (next) setIsMiniOverlay(false);
    await setFullscreenMode(next).catch(() => {});
  }, [isFullscreen]);

  const requestMiniOverlay = useCallback(async () => {
    const privileged = user?.is_premium === true || user?.is_admin === true;
    if (!privileged) {
      showToast("Pop-Up Overlay Stream khusus pengguna IndoF1 VIP / Admin.");
      return;
    }
    setIsFullscreen(false);
    setIsMiniOverlay(true);
    await setMiniOverlayMode(true, 480).catch(() => {});
  }, [user, showToast]);

  const exitMiniOverlay = useCallback(async () => {
    setIsMiniOverlay(false);
    await setMiniOverlayMode(false).catch(() => {});
  }, []);

  // Windows desktop keyboard shortcuts (Ctrl+1..5, Ctrl+B, F11, F5/Ctrl+R, Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase() || "";
      const typing = tag === "input" || tag === "textarea";

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
        if (e.key === "1") { e.preventDefault(); navigateToTab("HOME"); return; }
        if (e.key === "2") { e.preventDefault(); navigateToTab("LIVE"); return; }
        if (e.key === "3") { e.preventDefault(); navigateToTab("REPLAYS"); return; }
        if (e.key === "4") { e.preventDefault(); navigateToTab("STATS"); return; }
        if (e.key === "5") { e.preventDefault(); navigateToTab("SCHEDULE"); return; }
        if (e.key.toLowerCase() === "b") {
          e.preventDefault();
          setSidebarCollapsed((c) => !c);
          return;
        }
        if (e.key.toLowerCase() === "r") {
          e.preventDefault();
          loadAuto(true);
          loadNews(true);
          loadSchedule(true);
          return;
        }
      }

      if (e.key === "F5") {
        e.preventDefault();
        loadAuto(true);
        loadNews(true);
        loadSchedule(true);
        return;
      }

      if (e.key === "F11" && !typing) {
        if (selectedTab === "LIVE" || (selectedTab === "REPLAYS" && activeReplayTarget)) {
          e.preventDefault();
          toggleFullscreen();
          return;
        }
      }

      if (e.key !== "Escape") return;
      if (isMiniOverlay) {
        exitMiniOverlay();
      } else if (isFullscreen) {
        toggleFullscreen();
      } else if (showAuthSheet) {
        setShowAuthSheet(false);
      } else if (showProfileSheet) {
        setActiveDmPeer(null);
        setShowProfileSheet(false);
      } else if (openArticle) {
        setOpenArticle(null);
      } else if (showDonateScreen) {
        setShowDonateScreen(false);
      } else if (showAdminScreen) {
        setShowAdminScreen(false);
      } else if (showPremiumScreen) {
        setShowPremiumScreen(false);
      } else if (activeReplayTarget) {
        setActiveReplayTarget(null);
        setActiveReplayDetail(null);
      } else if (selectedTab !== "HOME") {
        navigateToTab("HOME");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    isMiniOverlay,
    exitMiniOverlay,
    isFullscreen,
    toggleFullscreen,
    showAuthSheet,
    showProfileSheet,
    openArticle,
    showDonateScreen,
    showAdminScreen,
    showPremiumScreen,
    activeReplayTarget,
    selectedTab,
    navigateToTab,
    loadAuto,
    loadNews,
    loadSchedule,
  ]);

  // Resolve active live stream (exact 1:1 port of MainViewModel.resolveLiveStream)
  const resolvedLiveStream: ResolvedLiveStream = useMemo(() => {
    const auto = autoData;
    if (!auto) {
      return {
        url: "",
        isLive: false,
        isSimulcast: false,
        isF1Tv: false,
        isRaceDay: false,
        title: "Siaran INDOF1",
        subtitle: "",
        activeReplay: null,
      };
    }
    const f1tv = auto.f1tv;
    const live = auto.live;
    const replay = auto.replay || null;
    const isRaceDay = Boolean(
      f1tv?.is_race_day || f1tv?.active_race_live || auto.live_session?.race_day?.is_race_day
    );
    const raceEv = auto.live_session?.active_session || f1tv?.race;

    const f1tvUrl = f1tv?.available ? resolveUrl(f1tv.stream_url || "/api/f1tv/live.m3u8") : "";
    const liveProxy = live?.proxy_url?.trim()
      ? resolveUrl(live.proxy_url)
      : live?.stream || "";
    const replayUrl = replay?.direct?.proxy_url?.trim()
      ? resolveUrl(replay.direct.proxy_url)
      : replay?.direct?.url?.trim() || replay?.direct?.mp4 || "";

    if (liveStreamChoice === "F1TV") {
      const title =
        isRaceDay && raceEv?.gp_name
          ? `F1 TV · ${raceEv.gp_name}`
          : f1tv?.title || "F1 TV Live (US Feed)";
      return {
        url: f1tvUrl,
        isLive: true,
        isSimulcast: false,
        isF1Tv: true,
        isRaceDay,
        title,
        subtitle: isRaceDay ? "Hari Race aktif · F1 TV Live Feed" : "F1 TV · US Live Feed",
        activeReplay: replay,
      };
    }

    if (auto.mode === "live" && live?.online && liveProxy) {
      return {
        url: liveProxy,
        isLive: true,
        isSimulcast: false,
        isF1Tv: false,
        isRaceDay,
        title: raceEv?.gp_name || "Formula 1 Live Broadcast",
        subtitle: "Live Race Feed",
        activeReplay: replay,
      };
    }
    if (replay && replayUrl) {
      const yr = replay.year && replay.year > 0 ? ` (${replay.year})` : "";
      return {
        url: replayUrl,
        isLive: false,
        isSimulcast: true,
        isF1Tv: false,
        isRaceDay,
        title: `${replay.name || "Replay Balapan"}${yr}`,
        subtitle: replay.meta || `Simulcast Voe.sx · Round ${replay.round || 1}`,
        activeReplay: replay,
      };
    }
    if (f1tvUrl) {
      return {
        url: f1tvUrl,
        isLive: true,
        isSimulcast: false,
        isF1Tv: true,
        isRaceDay,
        title: f1tv?.title || "F1 TV Live (US Feed)",
        subtitle: "F1 TV · US Live Feed",
        activeReplay: replay,
      };
    }
    return {
      url: "",
      isLive: false,
      isSimulcast: false,
      isF1Tv: false,
      isRaceDay,
      title: "Siaran INDOF1",
      subtitle: "",
      activeReplay: replay,
    };
  }, [autoData, liveStreamChoice]);

  // Actions
  const handlePredictTeam = async (teamKey: string) => {
    if (!user) {
      showToast("Masuk terlebih dahulu untuk menebak tim pemenang.");
      setShowAuthSheet(true);
      return;
    }
    setLeaderboardSubmitting(true);
    try {
      const lb = await apiCall<LeaderboardResponse>("submit_team_prediction", {
        team_key: teamKey,
        race_key: leaderboard?.race_key || "",
        race_name: leaderboard?.race_name || schedule?.next_event?.name || "",
      });
      setLeaderboard(lb);
      showToast("Tebakan tim pemenang disimpan!");
    } catch (err: any) {
      showToast(String(err || "Gagal menyimpan tebakan."));
    } finally {
      setLeaderboardSubmitting(false);
    }
  };

  const handleOpenArticle = async (url: string, translate = true) => {
    setArticleLoading(true);
    setArticleTranslated(translate);
    try {
      const res = await apiCall<{ article?: NewsArticleDetail }>("get_news_article", {
        url,
        translate,
      });
      setOpenArticle(res.article || null);
    } catch (err: any) {
      showToast(String(err || "Gagal membuka artikel."));
    } finally {
      setArticleLoading(false);
    }
  };

  const handleSendChat = async (text: string, replyToId?: number, stickerId?: string) => {
    const clean = text.trim();
    if (!clean && !stickerId) return;
    if (!user) {
      showToast("Masuk terlebih dahulu untuk mengirim pesan.");
      setShowAuthSheet(true);
      return;
    }
    if (!user.is_admin && Date.now() < chatCooldownUntilMs) {
      const rem = Math.max(1, Math.ceil((chatCooldownUntilMs - Date.now()) / 1000));
      showToast(`Tunggu ${rem} detik sebelum mengirim pesan berikutnya.`);
      return;
    }
    setChatSending(true);
    try {
      const mode = autoData?.mode === "live" ? "live" : "replay";
      const res = await apiCall<{ item?: ChatMessage }>("send_chat", {
        channel: "broadcast",
        message: clean,
        mode,
        reply_to_id: replyToId || 0,
        sticker_id: stickerId || "",
      });
      if (!user.is_admin) setChatCooldownUntilMs(Date.now() + 5000);
      if (res.item) {
        setChatMessages((cur) => {
          if (cur.some((m) => m.id === res.item!.id)) return cur;
          const next = [...cur, res.item!].slice(-120);
          chatLastIdRef.current = next[next.length - 1]?.id || chatLastIdRef.current;
          return next;
        });
      }
    } catch (err: any) {
      showToast(String(err || "Gagal mengirim pesan."));
    } finally {
      setChatSending(false);
    }
  };

  const handleAdminMuteUser = useCallback(
    async (userId: number, durationMinutes: number, reason: string) => {
      if (!userRef.current?.is_admin) return;
      try {
        const res = await apiCall<{ user?: UserProfile }>("admin_mute_user", {
          user_id: userId,
          duration_minutes: durationMinutes,
          reason,
        });
        if (res.user) {
          setAdminUsers((cur) => cur.map((u) => (u.id === res.user!.id ? res.user! : u)));
        }
        showToast(durationMinutes === 0 ? "Mute Live Chat dibuka." : `Pengguna di-mute ${durationMinutes < 0 ? "permanen" : `${durationMinutes} menit`}.`);
      } catch (err: any) {
        showToast(String(err || "Gagal mengubah status mute."));
      }
    },
    [showToast]
  );

  const loadImsaStatus = useCallback(async () => {
    try {
      const st = await apiCall<ImsaStatusResponse>("get_imsa_status");
      setImsaStatus(st);
    } catch {
      // ignore
    }
  }, []);

  const handleSendImsaChat = useCallback(
    async (text: string, replyToId?: number) => {
      const clean = text.trim();
      if (!clean) return;
      if (!userRef.current) {
        showToast("Masuk terlebih dahulu untuk mengirim pesan.");
        setShowAuthSheet(true);
        return;
      }
      setImsaChatSending(true);
      try {
        const res = await apiCall<{ item?: ChatMessage }>("send_chat", {
          channel: "imsa",
          message: clean,
          mode: "live",
          reply_to_id: replyToId || 0,
        });
        if (!userRef.current.is_admin) setChatCooldownUntilMs(Date.now() + 5000);
        if (res.item) {
          setImsaChatMessages((cur) =>
            cur.some((m) => m.id === res.item!.id) ? cur : [...cur, res.item!].slice(-120)
          );
          imsaChatLastIdRef.current = Math.max(imsaChatLastIdRef.current, res.item.id);
        }
      } catch (err: any) {
        showToast(String(err || "Gagal mengirim pesan IMSA."));
      } finally {
        setImsaChatSending(false);
      }
    },
    [showToast]
  );

  // Cooldown 1-second tick for 5-second slow mode
  useEffect(() => {
    if (chatCooldownUntilMs <= Date.now()) {
      setChatCooldownSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.ceil((chatCooldownUntilMs - Date.now()) / 1000);
      setChatCooldownSec(rem > 0 ? rem : 0);
    };
    tick();
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, [chatCooldownUntilMs]);

  // IMSA screen pollers (status + chat + separate viewer count)
  useEffect(() => {
    if (!showImsaScreen) return;
    let alive = true;
    loadImsaStatus();
    const pollChat = async (initial: boolean) => {
      try {
        const res = await apiCall<{ messages?: ChatMessage[] }>("get_chat", {
          channel: "imsa",
          after_id: initial ? 0 : imsaChatLastIdRef.current,
        });
        if (!alive) return;
        const msgs = res.messages || [];
        if (initial) {
          setImsaChatMessages(msgs);
          if (msgs.length) imsaChatLastIdRef.current = msgs[msgs.length - 1].id;
        } else if (msgs.length) {
          setImsaChatMessages((cur) => {
            const ids = new Set(cur.map((m) => m.id));
            return [...cur, ...msgs.filter((m) => !ids.has(m.id))].slice(-120);
          });
          imsaChatLastIdRef.current = Math.max(imsaChatLastIdRef.current, msgs[msgs.length - 1].id);
        }
      } catch {}
    };
    const sendHb = async () => {
      try {
        const r = await apiCall<{ viewers?: number }>("viewer_heartbeat", { mode: "live", stream_key: "imsa_live" });
        if (alive && typeof r.viewers === "number") setImsaViewerCount(r.viewers);
      } catch {}
    };
    pollChat(true);
    sendHb();
    const tSt = window.setInterval(loadImsaStatus, 15000);
    const tChat = window.setInterval(() => pollChat(false), 3500);
    const tHb = window.setInterval(sendHb, 20000);
    return () => {
      alive = false;
      window.clearInterval(tSt);
      window.clearInterval(tChat);
      window.clearInterval(tHb);
      apiCall("viewer_leave", { stream_key: "imsa_live" }).catch(() => {});
    };
  }, [showImsaScreen, loadImsaStatus]);

  const handleTranscribeRadio = async (item: TeamRadioItem) => {
    if (!user) {
      showToast("Masuk terlebih dahulu untuk transkripsi Team Radio.");
      setShowAuthSheet(true);
      return;
    }
    showToast(`Mentranskripsi radio ${item.tla || ""}...`);
    try {
      const res = await apiCall<{ text?: string; text_id?: string }>("transcribe_radio", {
        key: item.key,
        url: item.url || "",
        existing_text: item.text || "",
      });
      setRadioTranscripts((cur) => ({
        ...cur,
        [item.key]: [res.text || "", res.text_id || ""],
      }));
      showToast(`Transkrip ${item.tla || ""} siap.`);
    } catch (err: any) {
      showToast(String(err || "Gagal transkrip radio."));
    }
  };

  const handleOpenReplay = async (
    year: number,
    round: number,
    session: string,
    player = 1,
    title = ""
  ) => {
    setActiveReplayTarget({ year, round, session, player, title });
    setActiveReplayLoading(true);
    setActiveReplayError(null);
    try {
      const detail = await apiCall<ReplayDetail>("get_replay", {
        year,
        round,
        session,
        player,
        auto_fast: true,
        source: "",
      });
      setActiveReplayDetail(detail);
    } catch (err: any) {
      setActiveReplayError(String(err || "Gagal memuat replay."));
    } finally {
      setActiveReplayLoading(false);
    }
  };

  const loadAdminDashboard = async (userQuery = "") => {
    setAdminLoading(true);
    try {
      const [st, u, act] = await Promise.allSettled([
        apiCall<AdminStatsResponse>("get_admin_stats"),
        apiCall<{ users?: UserProfile[] }>("get_admin_users", {
          page: 1,
          per_page: 40,
          sort: "newest",
          query: userQuery,
        }),
        apiCall<{ items?: AdminActivityItem[] }>("get_admin_activity", {
          page: 1,
          per_page: 40,
          event: "",
          query: "",
        }),
      ]);
      if (st.status === "fulfilled") setAdminStats(st.value);
      if (u.status === "fulfilled") setAdminUsers(u.value.users || []);
      if (act.status === "fulfilled") setAdminActivity(act.value.items || []);
    } finally {
      setAdminLoading(false);
    }
  };

  const currentMotoGpSimulcastPositionSec = useCallback((): number | null => {
    const sim = motogpAutoRef.current?.simulcast;
    if (!sim) return null;
    const dur = sim.duration_seconds && sim.duration_seconds > 0 ? sim.duration_seconds : null;
    if (sim.started_at && sim.started_at > 0) {
      const serverNowEst = Date.now() / 1000 + motogpClockOffsetRef.current;
      const elapsed = Math.max(0, serverNowEst - sim.started_at);
      return dur != null ? elapsed % dur : elapsed;
    }
    return sim.position_seconds != null && sim.position_seconds >= 0 ? sim.position_seconds : null;
  }, []);

  const loadMotoGpAuto = useCallback(async (force = false) => {
    setMotogpAutoLoading(true);
    const reqStart = Date.now();
    try {
      const res = await apiCall<MotoGpAutoResponse>("get_motogp_auto", { force });
      const reqEnd = Date.now();
      const rttHalf = Math.min(4000, Math.max(0, reqEnd - reqStart)) / 2000;
      const sNow = res.simulcast?.server_now || res.server_now || 0;
      if (sNow > 0) {
        motogpClockOffsetRef.current = sNow + rttHalf - reqEnd / 1000;
      }
      setMotogpAuto(res);
      if (res.live_tv || res.motogp) {
        setMotogpStatus(res.live_tv || res.motogp || null);
      }
      if (!userPickedMotogpModeRef.current) {
        const liveTvOk = Boolean(res.live_tv?.available || res.live_tv?.online);
        const hasRep = Boolean(res.replay?.proxy_url || res.replay?.stream);
        if (res.is_race_day && liveTvOk) setMotogpStreamChoice("LIVE_TV");
        else if (hasRep) setMotogpStreamChoice("REPLAY");
        else if (liveTvOk) setMotogpStreamChoice("LIVE_TV");
      }
    } catch {
      // keep existing state
    } finally {
      setMotogpAutoLoading(false);
    }
  }, []);

  const loadMotoGpLiveTiming = useCallback(async (silent = false) => {
    if (!silent) {
      setMotogpLiveTimingLoading(true);
      setMotogpLiveTimingError(null);
    }
    try {
      const auto = motogpAutoRef.current;
      const isRaceDayLive = Boolean(auto?.is_race_day && auto?.live_tv?.online);
      const mode = isRaceDayLive ? "live" : "replay";
      const dur = auto?.replay?.duration_seconds || 0;
      const offset = latestMotoGpPosRef.current > 1 ? latestMotoGpPosRef.current : (auto?.simulcast?.position_seconds || 0);
      const res = await apiCall<MotoGpLiveTimingResponse>("get_motogp_live_timing", {
        mode,
        offset,
        duration: dur,
        replay_name: isRaceDayLive ? "" : (auto?.replay?.name || ""),
        replay_year: isRaceDayLive ? 0 : (auto?.replay?.year || 0),
      });
      setMotogpLiveTiming(res);
      setMotogpLiveTimingError(null);
    } catch (err: any) {
      if (!silent) setMotogpLiveTimingError(String(err || "Gagal memuat live timing MotoGP."));
    } finally {
      if (!silent) setMotogpLiveTimingLoading(false);
    }
  }, []);

  const loadMotoGpCalendar = useCallback(async (season?: number) => {
    setMotogpCalendarLoading(true);
    setMotogpCalendarError(null);
    try {
      const res = await apiCall<MotoGpCalendarResponse>("get_motogp_calendar", { season: season || 0 });
      setMotogpCalendar(res);
    } catch (err: any) {
      setMotogpCalendarError(String(err || "Gagal memuat kalender MotoGP."));
    } finally {
      setMotogpCalendarLoading(false);
    }
  }, []);

  const loadMotoGpStandings = useCallback(async (category = "MotoGP", season?: number) => {
    setMotogpStandingsCategory(category);
    setMotogpStandingsLoading(true);
    setMotogpStandingsError(null);
    try {
      const res = await apiCall<MotoGpStandingsResponse>("get_motogp_standings", {
        category,
        season: season || 0,
      });
      setMotogpStandings(res);
    } catch (err: any) {
      setMotogpStandingsError(String(err || "Gagal memuat klasemen MotoGP."));
    } finally {
      setMotogpStandingsLoading(false);
    }
  }, []);

  const loadMotoGpResults = useCallback(async (season?: number, event = "", session = "") => {
    setMotogpResultsLoading(true);
    setMotogpResultsError(null);
    try {
      const res = await apiCall<MotoGpResultsResponse>("get_motogp_results", {
        season: season || 0,
        event,
        session,
      });
      setMotogpResults(res);
    } catch (err: any) {
      setMotogpResultsError(String(err || "Gagal memuat hasil MotoGP."));
    } finally {
      setMotogpResultsLoading(false);
    }
  }, []);

  const loadMotoGpReplays = useCallback(async (year: number, force = false) => {
    setSelectedMotogpReplayYear(year);
    setMotogpReplaysLoading(true);
    setMotogpReplaysError(null);
    try {
      const res = await apiCall<MotoGpReplaysResponse>("get_motogp_replays", { year, force });
      if (res.years?.length) setMotogpReplayYears(res.years);
      setMotogpReplays(res.rounds || []);
    } catch (err: any) {
      setMotogpReplaysError(String(err || "Gagal memuat arsip replay MotoGP."));
    } finally {
      setMotogpReplaysLoading(false);
    }
  }, []);

  const openMotoGpReplayWatch = useCallback(
    async (year: number, round: number, session: string, player = 1, title = "") => {
      setActiveMotogpReplayTarget({ year, round, session, player, title });
      setActiveMotogpReplayLoading(true);
      setActiveMotogpReplayError(null);
      try {
        const res = await apiCall<MotoGpReplayDetail>("get_motogp_replay", {
          year,
          round,
          session,
          player,
        });
        setActiveMotogpReplayDetail(res);
      } catch (err: any) {
        setActiveMotogpReplayError(String(err || "Gagal memuat video replay MotoGP."));
      } finally {
        setActiveMotogpReplayLoading(false);
      }
    },
    []
  );

  const handleSendMotoGpChat = useCallback(
    async (message: string, replyToId?: number) => {
      if (!userRef.current) {
        showToast("Masuk terlebih dahulu untuk mengirim pesan.");
        setShowAuthSheet(true);
        return;
      }
      const clean = message.trim();
      if (!clean) return;
      setMotogpChatSending(true);
      try {
        const res = await apiCall<{ item?: ChatMessage }>("send_chat", {
          channel: "motogp",
          message: clean,
          mode: "live",
          reply_to_id: replyToId || 0,
        });
        if (res.item) {
          setMotogpChatMessages((cur) =>
            cur.some((m) => m.id === res.item!.id) ? cur : [...cur, res.item!].slice(-120)
          );
          motogpChatLastIdRef.current = Math.max(motogpChatLastIdRef.current, res.item.id);
        }
      } catch (err: any) {
        showToast(String(err || "Gagal mengirim pesan."));
      } finally {
        setMotogpChatSending(false);
      }
    },
    [showToast]
  );

  const openMotoGpScreen = useCallback(() => {
    setShowMotoGpScreen(true);
    setShowDonateScreen(false);
    setShowDeveloperScreen(false);
    setShowAdminScreen(false);
    setShowPremiumScreen(false);
    loadMotoGpAuto(false);
    loadMotoGpLiveTiming(false);
    if (motogpReplays.length === 0) loadMotoGpReplays(selectedMotogpReplayYear);
  }, [loadMotoGpAuto, loadMotoGpLiveTiming, loadMotoGpReplays, motogpReplays.length, selectedMotogpReplayYear]);

  // Background polling while MotoGP screen is open (Live Timing 3s, Chat 3.5s, Viewer Heartbeat 20s)
  useEffect(() => {
    if (!showMotoGpScreen) return;
    let alive = true;
    const pollChat = async (initial: boolean) => {
      try {
        const res = await apiCall<{ messages?: ChatMessage[] }>("get_chat", {
          channel: "motogp",
          after_id: initial ? 0 : motogpChatLastIdRef.current,
        });
        if (!alive) return;
        const msgs = res.messages || [];
        if (initial) {
          setMotogpChatMessages(msgs);
          if (msgs.length) motogpChatLastIdRef.current = msgs[msgs.length - 1].id;
        } else if (msgs.length) {
          setMotogpChatMessages((cur) => {
            const ids = new Set(cur.map((m) => m.id));
            return [...cur, ...msgs.filter((m) => !ids.has(m.id))].slice(-120);
          });
          motogpChatLastIdRef.current = Math.max(
            motogpChatLastIdRef.current,
            msgs[msgs.length - 1].id
          );
        }
      } catch {}
    };
    const sendHeartbeat = async () => {
      try {
        const auto = motogpAutoRef.current;
        const rep = auto?.replay;
        const sk =
          motogpStreamChoice === "REPLAY" && rep
            ? `motogp_replay:${rep.year}:${rep.round}:${rep.session}`
            : "motogp_live";
        const res = await apiCall<{ viewers?: number }>("viewer_heartbeat", {
          mode: sk === "motogp_live" ? "live" : "replay",
          stream_key: sk,
        });
        if (alive && typeof res.viewers === "number") setMotogpViewerCount(res.viewers);
      } catch {}
    };
    pollChat(true);
    sendHeartbeat();
    const tTiming = window.setInterval(() => loadMotoGpLiveTiming(true), 3000);
    const tChat = window.setInterval(() => pollChat(false), 3500);
    const tHb = window.setInterval(sendHeartbeat, 20000);
    return () => {
      alive = false;
      window.clearInterval(tTiming);
      window.clearInterval(tChat);
      window.clearInterval(tHb);
    };
  }, [showMotoGpScreen, loadMotoGpLiveTiming]);

  const headerSignal = deriveBroadcastSignal(autoData);
  const isLiveHeader = headerSignal === "LIVE";
  const overlayOpen =
    showDonateScreen || showDeveloperScreen || showMotoGpScreen || showImsaScreen || showNobarScreen || showAdminScreen || showPremiumScreen;

  const splashStatusText = !isOnline
    ? "Tidak ada koneksi internet"
    : !bootstrapReady
      ? "Menghubungkan ke server IndoF1..."
      : autoLoading
        ? "Memuat status siaran & jadwal..."
        : "Siap";

  // Dedicated Fullscreen or Mini-Overlay video shell
  if (isFullscreen || isMiniOverlay) {
    if (showImsaScreen) {
      return (
        <ImsaScreen
          user={user}
          imsaStatus={imsaStatus}
          viewerCount={imsaViewerCount}
          chatMessages={imsaChatMessages}
          chatSending={imsaChatSending}
          cooldownSec={chatCooldownSec}
          isFullscreen={isFullscreen}
          isMiniOverlay={isMiniOverlay}
          onBack={() => setShowImsaScreen(false)}
          onToggleFullscreen={toggleFullscreen}
          onRequestMiniOverlay={requestMiniOverlay}
          onExitMiniOverlay={exitMiniOverlay}
          onRefresh={loadImsaStatus}
          onSendChat={handleSendImsaChat}
          onMuteUser={handleAdminMuteUser}
          onRequireLogin={() => setShowAuthSheet(true)}
        />
      );
    }
    if (showNobarScreen) {
      return (
        <NobarScreen
          user={user}
          replays={replays}
          motogpReplays={motogpReplays}
          imsaStatus={imsaStatus}
          isFullscreen={isFullscreen}
          isMiniOverlay={isMiniOverlay}
          onBack={() => setShowNobarScreen(false)}
          onToggleFullscreen={toggleFullscreen}
          onRequestMiniOverlay={requestMiniOverlay}
          onExitMiniOverlay={exitMiniOverlay}
          onRequireLogin={() => setShowAuthSheet(true)}
          onToast={showToast}
        />
      );
    }
    if (showMotoGpScreen) {
      return (
        <MotoGpScreen
          user={user}
          viewerCount={motogpViewerCount}
          motogpAuto={motogpAuto}
          motogpAutoLoading={motogpAutoLoading}
          motogpStatus={motogpStatus}
          motogpStreamChoice={motogpStreamChoice}
          motogpLiveTiming={motogpLiveTiming}
          motogpLiveTimingLoading={motogpLiveTimingLoading}
          motogpLiveTimingError={motogpLiveTimingError}
          motogpCalendar={motogpCalendar}
          motogpCalendarLoading={motogpCalendarLoading}
          motogpCalendarError={motogpCalendarError}
          motogpStandings={motogpStandings}
          motogpStandingsCategory={motogpStandingsCategory}
          motogpStandingsLoading={motogpStandingsLoading}
          motogpStandingsError={motogpStandingsError}
          motogpResults={motogpResults}
          motogpResultsLoading={motogpResultsLoading}
          motogpResultsError={motogpResultsError}
          motogpChatMessages={motogpChatMessages}
          motogpChatSending={motogpChatSending}
          motogpReplayYears={motogpReplayYears}
          selectedMotoGpReplayYear={selectedMotogpReplayYear}
          motogpReplays={motogpReplays}
          motogpReplaysLoading={motogpReplaysLoading}
          motogpReplaysError={motogpReplaysError}
          activeReplayTarget={activeMotogpReplayTarget}
          activeReplayDetail={activeMotogpReplayDetail}
          activeReplayLoading={activeMotogpReplayLoading}
          activeReplayError={activeMotogpReplayError}
          isFullscreen={isFullscreen}
          isMiniOverlay={isMiniOverlay}
          simulcastSyncTargetProvider={currentMotoGpSimulcastPositionSec}
          onBack={() => setShowMotoGpScreen(false)}
          onToggleFullscreen={toggleFullscreen}
          onRequestMiniOverlay={requestMiniOverlay}
          onExitMiniOverlay={exitMiniOverlay}
          onRefreshAll={() => {
            loadMotoGpAuto(true);
            loadMotoGpLiveTiming(false);
          }}
          onSelectStreamChoice={(c) => {
            setMotogpStreamChoice(c);
            userPickedMotogpModeRef.current = true;
          }}
          onSendChat={handleSendMotoGpChat}
          onRequireLogin={() => setShowAuthSheet(true)}
          onSelectReplayYear={(yr) => loadMotoGpReplays(yr)}
          onOpenReplay={openMotoGpReplayWatch}
          onCloseReplay={() => {
            setActiveMotogpReplayTarget(null);
            setActiveMotogpReplayDetail(null);
          }}
          onLoadStandings={loadMotoGpStandings}
          onLoadCalendar={loadMotoGpCalendar}
          onLoadResults={loadMotoGpResults}
        />
      );
    }
    if (selectedTab === "LIVE") {
      return (
        <LiveScreen
          user={user}
          autoData={autoData}
          autoLoading={autoLoading}
          autoError={autoError}
          schedule={schedule}
          liveStreamChoice={liveStreamChoice}
          resolvedStream={resolvedLiveStream}
          viewerCount={viewerCount}
          chatMessages={chatMessages}
          chatSending={chatSending}
          trackingSession={trackingSession}
          trackingWindow={trackingWindow}
          trackingLoading={trackingLoading}
          radioTranscripts={radioTranscripts}
          isPageActive
          isFullscreen={isFullscreen}
          isMiniOverlay={isMiniOverlay}
          simulcastSyncTargetProvider={currentSimulcastPositionSec}
          onToggleFullscreen={toggleFullscreen}
          onRequestMiniOverlay={requestMiniOverlay}
          onExitMiniOverlay={exitMiniOverlay}
          onSelectSource={(choice) => {
            setLiveStreamChoice(choice);
            userPickedLiveModeRef.current = true;
          }}
          onRefreshBroadcast={() => loadAuto(true)}
          onSendChat={handleSendChat}
          onRequireLogin={() => setShowAuthSheet(true)}
          onOpenReplays={() => navigateToTab("REPLAYS")}
          onPlaybackPosition={(sec) => {
            latestPlaybackPosRef.current = sec;
          }}
          onTranscribeRadio={handleTranscribeRadio}
          onToast={showToast}
        />
      );
    }
    if (selectedTab === "REPLAYS" && activeReplayTarget) {
      return (
        <ReplaysScreen
          user={user}
          replayYears={replayYears}
          selectedReplayYear={selectedReplayYear}
          replays={replays}
          replaysLoading={replaysLoading}
          replaysError={replaysError}
          activeReplayTarget={activeReplayTarget}
          activeReplayDetail={activeReplayDetail}
          activeReplayLoading={activeReplayLoading}
          activeReplayError={activeReplayError}
          isFullscreen={isFullscreen}
          isMiniOverlay={isMiniOverlay}
          onSelectYear={loadReplayCatalog}
          onOpenReplay={handleOpenReplay}
          onCloseReplay={() => {
            setActiveReplayTarget(null);
            setActiveReplayDetail(null);
          }}
          onToggleFullscreen={toggleFullscreen}
          onRequestMiniOverlay={requestMiniOverlay}
          onExitMiniOverlay={exitMiniOverlay}
          onRequireLogin={() => setShowAuthSheet(true)}
        />
      );
    }
  }

  const currentSectionMeta = useMemo(() => {
    if (showImsaScreen) return { code: "IMSA", title: "IMSA WeatherTech SportsCar", canBack: true };
    if (showNobarScreen) return { code: "NOBAR", title: "Ruang Nobar Privat", canBack: true };
    if (showMotoGpScreen) return { code: "MOTOGP", title: "MotoGP Stream & Telemetry", canBack: true };
    if (showDeveloperScreen) return { code: "DEVELOPER", title: "Informasi Developer", canBack: true };
    if (showDonateScreen) return { code: "SUPPORT", title: "Dukung Server INDOF1", canBack: true };
    if (showAdminScreen) return { code: "ADMIN", title: "Panel Administrasi", canBack: true };
    if (showPremiumScreen) return { code: "VIP PASS", title: "IndoF1 VIP Preview", canBack: true };
    if (selectedTab === "REPLAYS" && activeReplayTarget) {
      return {
        code: `REPLAY ${activeReplayTarget.year}`,
        title: activeReplayDetail?.name || activeReplayTarget.title || "Pemutar Replay",
        canBack: true,
      };
    }
    switch (selectedTab) {
      case "HOME":
        return { code: "PITWALL", title: "Beranda", canBack: false };
      case "LIVE":
        return { code: "BROADCAST", title: "Live Stream & Telemetri", canBack: false };
      case "REPLAYS":
        return { code: "ARCHIVE", title: "Arsip Balapan", canBack: false };
      case "STATS":
        return { code: "STANDINGS", title: `Klasemen & Statistik ${statsYear}`, canBack: false };
      case "SCHEDULE":
        return { code: "CALENDAR", title: "Kalender Balapan WIB", canBack: false };
    }
  }, [
    showImsaScreen,
    showNobarScreen,
    showMotoGpScreen,
    showDeveloperScreen,
    showDonateScreen,
    showAdminScreen,
    showPremiumScreen,
    selectedTab,
    activeReplayTarget,
    activeReplayDetail,
    statsYear,
  ]);

  const handleTopRefresh = () => {
    if (showImsaScreen) {
      loadImsaStatus();
    } else if (showMotoGpScreen) {
      loadMotoGpAuto(true);
      loadMotoGpLiveTiming(false);
    } else if (showAdminScreen) {
      loadAdminDashboard();
    } else if (selectedTab === "HOME") {
      loadAuto(true);
      loadMotoGpAuto(false);
      loadNews(true);
      loadSchedule(true);
      loadLeaderboard();
    } else if (selectedTab === "LIVE") {
      loadAuto(true);
    } else if (selectedTab === "REPLAYS") {
      loadReplayCatalog(selectedReplayYear);
    } else if (selectedTab === "STATS") {
      loadStats(statsYear, true);
    } else if (selectedTab === "SCHEDULE") {
      loadSchedule(true);
    }
    showToast("Memperbarui data...");
  };

  const handleTopBack = () => {
    if (activeMotogpReplayTarget) {
      setActiveMotogpReplayTarget(null);
      setActiveMotogpReplayDetail(null);
    } else if (showImsaScreen) setShowImsaScreen(false);
    else if (showNobarScreen) setShowNobarScreen(false);
    else if (showMotoGpScreen) setShowMotoGpScreen(false);
    else if (showDeveloperScreen) setShowDeveloperScreen(false);
    else if (showDonateScreen) setShowDonateScreen(false);
    else if (showAdminScreen) setShowAdminScreen(false);
    else if (showPremiumScreen) setShowPremiumScreen(false);
    else if (activeReplayTarget) {
      setActiveReplayTarget(null);
      setActiveReplayDetail(null);
    }
  };

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        background: "linear-gradient(180deg, #090A0E 0%, #050506 100%)",
        overflow: "hidden",
      }}
    >
      {/* Windows Desktop Left Navigation Rail / Collapsible Sidebar */}
      {isOnline && (
        <DesktopSidebarNav
          selectedTab={selectedTab}
          collapsed={sidebarCollapsed}
          isLiveHeader={isLiveHeader}
          user={user}
          appVersionName={appVersionName}
          checkingUpdate={checkingUpdate}
          hasPendingUpdate={updateState.kind !== "idle"}
          activeOverlay={
            showMotoGpScreen
              ? "MOTOGP"
              : showDeveloperScreen
                ? "DEVELOPER"
                : showDonateScreen
                  ? "DONATE"
                  : showAdminScreen
                    ? "ADMIN"
                    : showPremiumScreen
                      ? "VIP"
                      : null
          }
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onSelectTab={(tab) => {
            setShowMotoGpScreen(false);
            setShowImsaScreen(false);
            setShowNobarScreen(false);
            setShowDeveloperScreen(false);
            navigateToTab(tab);
          }}
          onOpenMotoGp={openMotoGpScreen}
          onOpenDeveloper={() => {
            setShowDeveloperScreen(true);
            setShowMotoGpScreen(false);
            setShowDonateScreen(false);
            setShowAdminScreen(false);
            setShowPremiumScreen(false);
          }}
          onOpenDiscord={() => {
            openExternalUrl("https://discord.gg/XKhCxug4ha").catch((err: any) =>
              showToast(String(err || "Gagal membuka tautan Discord."))
            );
          }}
          onCheckUpdates={() => runCheckForUpdates(true)}
          onOpenDonate={() => {
            setShowDonateScreen(true);
            setShowMotoGpScreen(false);
            setShowDeveloperScreen(false);
            setShowAdminScreen(false);
            setShowPremiumScreen(false);
          }}
          onOpenPremium={() => {
            setShowPremiumScreen(true);
            setShowMotoGpScreen(false);
            setShowDeveloperScreen(false);
            setShowDonateScreen(false);
            setShowAdminScreen(false);
          }}
          onOpenAdmin={() => {
            setShowAdminScreen(true);
            setShowMotoGpScreen(false);
            setShowDeveloperScreen(false);
            setShowDonateScreen(false);
            setShowPremiumScreen(false);
            loadAdminDashboard();
          }}
          onOpenAccount={() => {
            if (!user) {
              setShowAuthSheet(true);
            } else {
              setShowProfileSheet(true);
              loadFriends();
            }
          }}
        />
      )}

      {/* Right Workspace: Desktop Top Command Bar + Scrollable Content */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {isOnline && (
          <header
            style={{
              height: 54,
              flexShrink: 0,
              background: "rgba(8, 9, 13, 0.94)",
              borderBottom: "1px solid rgba(255,255,255,0.08)",
              backdropFilter: "blur(14px)",
              padding: "0 22px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              zIndex: 30,
            }}
          >
            {/* Left: Contextual Back + Breadcrumb Title */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              {currentSectionMeta.canBack && (
                <button
                  type="button"
                  onClick={handleTopBack}
                  className="tactile"
                  title="Kembali (Esc)"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    background: "#101216",
                    border: "1px solid rgba(255,255,255,0.10)",
                    color: "#F4F4F5",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}
                >
                  <ArrowLeft size={16} />
                </button>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span
                  className="font-mono-tech"
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: "1.2px",
                    color: "#C8AC78",
                    flexShrink: 0,
                  }}
                >
                  {currentSectionMeta.code}
                </span>
                <span className="font-mono-tech" style={{ fontSize: 11, color: "rgba(255,255,255,0.22)" }}>
                  /
                </span>
                <span
                  className="font-display line-clamp-1"
                  style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}
                >
                  {currentSectionMeta.title}
                </span>
              </div>
            </div>

            {/* Right: Signal Badge + Refresh + VIP + User Pill */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => navigateToTab("LIVE")}
                className="tactile"
                title="Buka Siaran Live (Ctrl+2)"
                style={{
                  minHeight: 32,
                  borderRadius: 999,
                  background: isLiveHeader ? "#E10600" : "#17191F",
                  border: `1px solid ${isLiveHeader ? "rgba(255,36,30,0.75)" : "rgba(255,255,255,0.08)"}`,
                  padding: "5px 11px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span
                  className={isLiveHeader ? "animate-pulse-dot" : ""}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: isLiveHeader ? "#FFFFFF" : "#888A94",
                  }}
                />
                <span
                  className="font-mono-tech"
                  style={{
                    fontWeight: 700,
                    fontSize: 9.5,
                    letterSpacing: "0.9px",
                    color: isLiveHeader ? "#FFFFFF" : "#A4A6B0",
                  }}
                >
                  {isLiveHeader ? "LIVE" : "OFFLINE"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleTopRefresh}
                className="tactile"
                title="Segarkan halaman (F5)"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: "#101216",
                  border: "1px solid rgba(255,255,255,0.08)",
                  color: "#A4A6B0",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <RefreshCw size={15} />
              </button>

              {user?.is_admin && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPremiumScreen(true);
                    setShowDonateScreen(false);
                    setShowAdminScreen(false);
                  }}
                  className="tactile"
                  style={{
                    minHeight: 32,
                    borderRadius: 999,
                    background: "rgba(200,172,120,0.10)",
                    border: "1px solid rgba(200,172,120,0.24)",
                    padding: "4px 10px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <Crown size={13} color="#C8AC78" />
                  <span
                    className="font-mono-tech"
                    style={{ fontWeight: 700, fontSize: 9.5, letterSpacing: "0.8px", color: "#C8AC78" }}
                  >
                    VIP
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    setShowAuthSheet(true);
                  } else {
                    setShowProfileSheet(true);
                    loadFriends();
                  }
                }}
                className="tactile"
                style={{
                  height: 34,
                  borderRadius: 999,
                  background: "#17191F",
                  border: "1px solid rgba(255,255,255,0.14)",
                  padding: "0 11px 0 4px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    background: "#0B0C0F",
                    display: "grid",
                    placeItems: "center",
                    overflow: "hidden",
                  }}
                >
                  {user?.avatar_url ? (
                    <img
                      src={proxyMediaUrl(user.avatar_url)}
                      alt={user.username}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <User size={14} color="#F4F4F5" />
                  )}
                </div>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "#F4F4F5", maxWidth: 110 }} className="line-clamp-1">
                  {user ? user.username : "Masuk"}
                </span>
              </button>

              {/* Anti-Spoiler Toggle */}
              <button
                type="button"
                title={spoilerFree ? "Anti-Spoiler Aktif (Klik untuk Matikan)" : "Aktifkan Mode Anti-Spoiler"}
                onClick={toggleSpoilerFree}
                className="tactile font-mono-tech"
                style={{
                  height: 32,
                  borderRadius: 8,
                  padding: "0 9px",
                  background: spoilerFree ? "rgba(200,172,120,0.18)" : "#101216",
                  border: `1px solid ${spoilerFree ? "#C8AC78" : "rgba(255,255,255,0.08)"}`,
                  color: spoilerFree ? "#C8AC78" : "#A4A6B0",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                {spoilerFree ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>{spoilerFree ? "ANTI-SPOILER" : "SPOILER"}</span>
              </button>

              {/* Built-in Desktop Window Controls (Minimize / Maximize / Close) */}
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  marginLeft: 4,
                  paddingLeft: 8,
                  borderLeft: "1px solid rgba(255,255,255,0.10)",
                }}
              >
                <button
                  type="button"
                  title="Perkecil (Minimize)"
                  onClick={() => minimizeWindow().catch(() => {})}
                  className="tactile"
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 7,
                    background: "#101216",
                    border: "1px solid rgba(255,255,255,0.08)",
                    color: "#D4D4D8",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Minus size={14} />
                </button>
                <button
                  type="button"
                  title="Perbesar / Pulihkan (Maximize)"
                  onClick={() => toggleMaximizeWindow().catch(() => {})}
                  className="tactile"
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 7,
                    background: "#101216",
                    border: "1px solid rgba(255,255,255,0.08)",
                    color: "#D4D4D8",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Square size={12} />
                </button>
                <button
                  type="button"
                  title="Tutup Aplikasi (Close)"
                  onClick={() => closeAppWindow().catch(() => {})}
                  className="tactile"
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 7,
                    background: "rgba(225,6,0,0.20)",
                    border: "1px solid rgba(225,6,0,0.55)",
                    color: "#FFFFFF",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          </header>
        )}

        {/* Main Scrollable Desktop Viewport */}
        <main
          className="scroll-area"
          style={{
            flex: 1,
            width: "100%",
            padding: "20px 24px 36px",
          }}
        >
          <div
            style={{
              maxWidth: 1260,
              margin: "0 auto",
              width: "100%",
            }}
          >
          {showDonateScreen ? (
            <DonateScreen onBack={() => setShowDonateScreen(false)} />
          ) : showAdminScreen && user?.is_admin ? (
            <AdminScreen
              adminStats={adminStats}
              adminUsers={adminUsers}
              adminActivity={adminActivity}
              adminLoading={adminLoading}
              announcement={announcement}
              imsaStatus={imsaStatus}
              imsaAdminBusy={imsaAdminBusy}
              onBack={() => setShowAdminScreen(false)}
              onRefresh={(q) => loadAdminDashboard(q)}
              onToggleBan={async (id, banned) => {
                try {
                  await apiCall("set_user_banned", { user_id: id, banned });
                  showToast(banned ? "Akun diblokir." : "Blokir dibuka.");
                  loadAdminDashboard();
                } catch (err: any) {
                  showToast(String(err || "Gagal memperbarui status ban."));
                }
              }}
              onMuteUser={handleAdminMuteUser}
              onActivateImsaStream={async (ytUrl) => {
                setImsaAdminBusy(true);
                try {
                  const res = await apiCall<{ status?: ImsaStatusResponse }>("admin_set_imsa_source", { youtube_url: ytUrl });
                  if (res.status) setImsaStatus(res.status);
                  else loadImsaStatus();
                  showToast("Stream IMSA YouTube Live berhasil diaktifkan.");
                } catch (err: any) {
                  showToast(String(err || "Gagal mengaktifkan stream IMSA."));
                } finally {
                  setImsaAdminBusy(false);
                }
              }}
              onStopImsaStream={async () => {
                setImsaAdminBusy(true);
                try {
                  const res = await apiCall<{ status?: ImsaStatusResponse }>("admin_stop_imsa_source");
                  if (res.status) setImsaStatus(res.status);
                  else loadImsaStatus();
                  showToast("Stream IMSA dimatikan.");
                } catch (err: any) {
                  showToast(String(err || "Gagal mematikan stream IMSA."));
                } finally {
                  setImsaAdminBusy(false);
                }
              }}
              onSaveAnnouncement={async (enabled, tone, badge, title, message) => {
                try {
                  const res = await apiCall<{ announcement?: Announcement }>(
                    "save_admin_announcement",
                    {
                      enabled,
                      tone,
                      badge,
                      title,
                      message,
                      link_label: "",
                      link_url: "",
                      dismissible: true,
                    }
                  );
                  if (res.announcement) {
                    setAnnouncement(res.announcement);
                    setAnnouncementDismissed(false);
                  }
                  showToast("Pengumuman berhasil disimpan.");
                } catch (err: any) {
                  showToast(String(err || "Gagal menyimpan pengumuman."));
                }
              }}
            />
          ) : showImsaScreen ? (
            <ImsaScreen
              user={user}
              imsaStatus={imsaStatus}
              viewerCount={imsaViewerCount}
              chatMessages={imsaChatMessages}
              chatSending={imsaChatSending}
              cooldownSec={chatCooldownSec}
              isFullscreen={false}
              isMiniOverlay={false}
              onBack={() => setShowImsaScreen(false)}
              onToggleFullscreen={toggleFullscreen}
              onRequestMiniOverlay={requestMiniOverlay}
              onExitMiniOverlay={exitMiniOverlay}
              onRefresh={loadImsaStatus}
              onSendChat={handleSendImsaChat}
              onMuteUser={handleAdminMuteUser}
              onRequireLogin={() => setShowAuthSheet(true)}
            />
          ) : showNobarScreen ? (
            <NobarScreen
              user={user}
              replays={replays}
              motogpReplays={motogpReplays}
              imsaStatus={imsaStatus}
              isFullscreen={false}
              isMiniOverlay={false}
              onBack={() => setShowNobarScreen(false)}
              onToggleFullscreen={toggleFullscreen}
              onRequestMiniOverlay={requestMiniOverlay}
              onExitMiniOverlay={exitMiniOverlay}
              onRequireLogin={() => setShowAuthSheet(true)}
              onToast={showToast}
            />
          ) : showMotoGpScreen ? (
            <MotoGpScreen
              user={user}
              viewerCount={motogpViewerCount}
              motogpAuto={motogpAuto}
              motogpAutoLoading={motogpAutoLoading}
              motogpStatus={motogpStatus}
              motogpStreamChoice={motogpStreamChoice}
              motogpLiveTiming={motogpLiveTiming}
              motogpLiveTimingLoading={motogpLiveTimingLoading}
              motogpLiveTimingError={motogpLiveTimingError}
              motogpCalendar={motogpCalendar}
              motogpCalendarLoading={motogpCalendarLoading}
              motogpCalendarError={motogpCalendarError}
              motogpStandings={motogpStandings}
              motogpStandingsCategory={motogpStandingsCategory}
              motogpStandingsLoading={motogpStandingsLoading}
              motogpStandingsError={motogpStandingsError}
              motogpResults={motogpResults}
              motogpResultsLoading={motogpResultsLoading}
              motogpResultsError={motogpResultsError}
              motogpChatMessages={motogpChatMessages}
              motogpChatSending={motogpChatSending}
              motogpReplayYears={motogpReplayYears}
              selectedMotoGpReplayYear={selectedMotogpReplayYear}
              motogpReplays={motogpReplays}
              motogpReplaysLoading={motogpReplaysLoading}
              motogpReplaysError={motogpReplaysError}
              activeReplayTarget={activeMotogpReplayTarget}
              activeReplayDetail={activeMotogpReplayDetail}
              activeReplayLoading={activeMotogpReplayLoading}
              activeReplayError={activeMotogpReplayError}
              isFullscreen={false}
              isMiniOverlay={false}
              simulcastSyncTargetProvider={currentMotoGpSimulcastPositionSec}
              onBack={() => setShowMotoGpScreen(false)}
              onToggleFullscreen={toggleFullscreen}
              onRequestMiniOverlay={requestMiniOverlay}
              onExitMiniOverlay={exitMiniOverlay}
              onRefreshAll={() => {
                loadMotoGpAuto(true);
                loadMotoGpLiveTiming(false);
              }}
              onSelectStreamChoice={(c) => {
                setMotogpStreamChoice(c);
                userPickedMotogpModeRef.current = true;
              }}
              onSendChat={handleSendMotoGpChat}
              onRequireLogin={() => setShowAuthSheet(true)}
              onSelectReplayYear={(yr) => loadMotoGpReplays(yr)}
              onOpenReplay={openMotoGpReplayWatch}
              onCloseReplay={() => {
                setActiveMotogpReplayTarget(null);
                setActiveMotogpReplayDetail(null);
              }}
              onLoadStandings={loadMotoGpStandings}
              onLoadCalendar={loadMotoGpCalendar}
              onLoadResults={loadMotoGpResults}
              onPlaybackPosition={(sec) => {
                latestMotoGpPosRef.current = sec;
              }}
              onToast={showToast}
            />
          ) : showDeveloperScreen ? (
            <DeveloperInfoScreen
              onBack={() => setShowDeveloperScreen(false)}
              onOpenExternalUrl={(u) => {
                openExternalUrl(u).catch((err: any) =>
                  showToast(String(err || "Gagal membuka tautan."))
                );
              }}
              onOpenDonate={() => {
                setShowDeveloperScreen(false);
                setShowDonateScreen(true);
              }}
            />
          ) : showPremiumScreen && user?.is_admin ? (
            <PremiumScreen onBack={() => setShowPremiumScreen(false)} />
          ) : selectedTab === "HOME" ? (
            <HomeScreen
              announcement={announcement}
              announcementDismissed={announcementDismissed}
              autoData={autoData}
              motogpStatus={motogpStatus}
              imsaStatus={imsaStatus}
              schedule={schedule}
              viewerCount={viewerCount}
              statsYear={statsYear}
              leaderboard={leaderboard}
              leaderboardSubmitting={leaderboardSubmitting}
              news={news}
              newsLoading={newsLoading}
              newsError={newsError}
              openArticle={openArticle}
              articleLoading={articleLoading}
              articleTranslated={articleTranslated}
              onWatchLive={() => navigateToTab("LIVE")}
              onOpenMotoGp={openMotoGpScreen}
              onOpenImsa={() => {
                setShowImsaScreen(true);
                setShowMotoGpScreen(false);
                setShowNobarScreen(false);
              }}
              onOpenNobar={() => {
                setShowNobarScreen(true);
                setShowMotoGpScreen(false);
                setShowImsaScreen(false);
                if (replays.length === 0) loadReplayCatalog(selectedReplayYear);
                if (motogpReplays.length === 0) loadMotoGpReplays(selectedMotogpReplayYear);
              }}
              onOpenTab={navigateToTab}
              onOpenDonate={() => setShowDonateScreen(true)}
              onOpenDeveloper={() => setShowDeveloperScreen(true)}
              onPredictTeam={handlePredictTeam}
              onDismissAnnouncement={() => setAnnouncementDismissed(true)}
              onOpenArticle={handleOpenArticle}
              onCloseArticle={() => setOpenArticle(null)}
              onRetryNews={() => loadNews(true)}
              spoilerFree={spoilerFree}
              onToggleSpoilerFree={toggleSpoilerFree}
            />
          ) : selectedTab === "LIVE" ? (
            <LiveScreen
              user={user}
              autoData={autoData}
              autoLoading={autoLoading}
              autoError={autoError}
              schedule={schedule}
              liveStreamChoice={liveStreamChoice}
              resolvedStream={resolvedLiveStream}
              viewerCount={viewerCount}
              chatMessages={chatMessages}
              chatSending={chatSending}
              chatStickerPacks={chatStickerPacks}
              chatCooldownSec={chatCooldownSec}
              trackingSession={trackingSession}
              trackingWindow={trackingWindow}
              trackingLoading={trackingLoading}
              radioTranscripts={radioTranscripts}
              isPageActive={!overlayOpen && !showLaunchSplash}
              isFullscreen={false}
              isMiniOverlay={false}
              simulcastSyncTargetProvider={currentSimulcastPositionSec}
              onToggleFullscreen={toggleFullscreen}
              onRequestMiniOverlay={requestMiniOverlay}
              onExitMiniOverlay={exitMiniOverlay}
              onSelectSource={(choice) => {
                setLiveStreamChoice(choice);
                userPickedLiveModeRef.current = true;
                if (autoData && !trackingSession) syncTrackingForAuto(autoData);
              }}
              onRefreshBroadcast={() => loadAuto(true)}
              onSendChat={handleSendChat}
              onMuteUser={handleAdminMuteUser}
              onRequireLogin={() => setShowAuthSheet(true)}
              onOpenReplays={() => navigateToTab("REPLAYS")}
              onPlaybackPosition={(sec) => {
                latestPlaybackPosRef.current = sec;
              }}
              onTranscribeRadio={handleTranscribeRadio}
              onToast={showToast}
            />
          ) : selectedTab === "REPLAYS" ? (
            <ReplaysScreen
              user={user}
              replayYears={replayYears}
              selectedReplayYear={selectedReplayYear}
              replays={replays}
              replaysLoading={replaysLoading}
              replaysError={replaysError}
              activeReplayTarget={activeReplayTarget}
              activeReplayDetail={activeReplayDetail}
              activeReplayLoading={activeReplayLoading}
              activeReplayError={activeReplayError}
              isFullscreen={false}
              isMiniOverlay={false}
              onSelectYear={loadReplayCatalog}
              onOpenReplay={handleOpenReplay}
              onCloseReplay={() => {
                setActiveReplayTarget(null);
                setActiveReplayDetail(null);
              }}
              onToggleFullscreen={toggleFullscreen}
              onRequestMiniOverlay={requestMiniOverlay}
              onExitMiniOverlay={exitMiniOverlay}
              onRequireLogin={() => setShowAuthSheet(true)}
            />
          ) : selectedTab === "STATS" ? (
            <StatsScreen
              statsYear={statsYear}
              stats={stats}
              statsLoading={statsLoading}
              statsError={statsError}
              onSelectYear={(y) => loadStats(y, false)}
              onRefresh={() => loadStats(statsYear, true)}
            />
          ) : (
            <ScheduleScreen
              schedule={schedule}
              scheduleLoading={scheduleLoading}
              scheduleError={scheduleError}
              onRefresh={() => loadSchedule(true)}
            />
          )}
        </div>
        </main>
      </div>

      {/* Floating Liquid Glass Toast */}
      {toastMessage && (
        <div
          className="animate-slide-up"
          style={{
            position: "fixed",
            right: 24,
            bottom: 24,
            zIndex: 85,
            maxWidth: 420,
          }}
        >
          <LiquidGlassSurface
            dense
            accentTint="#E10600"
            style={{ borderRadius: 12, padding: "10px 14px" }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 500, color: "#FFFFFF" }}>
              {toastMessage}
            </span>
          </LiquidGlassSurface>
        </div>
      )}

      {/* Auth Modal Sheet */}
      <ModalSheet open={showAuthSheet} onClose={() => setShowAuthSheet(false)}>
        <AuthSheetContent
          savedLoginIdentifier={savedLoginIdentifier}
          authLoading={authLoading}
          authProviders={authProviders}
          onLogin={async (identifier, password) => {
            setAuthLoading(true);
            try {
              const res = await apiCall<{ user?: UserProfile }>("login", { identifier, password });
              if (res.user) {
                setUser(res.user);
                userRef.current = res.user;
                setSavedLoginIdentifier(identifier);
                setShowAuthSheet(false);
                showToast(`Selamat datang kembali, ${res.user.username}!`);
                loadFriends();
              }
            } catch (err: any) {
              showToast(String(err || "Login gagal."));
            } finally {
              setAuthLoading(false);
            }
          }}
          onRegister={async (username, email, password, favorite_team) => {
            setAuthLoading(true);
            try {
              const res = await apiCall<{ user?: UserProfile }>("register", {
                username,
                email,
                password,
                favorite_team,
              });
              if (res.user) {
                setUser(res.user);
                userRef.current = res.user;
                setSavedLoginIdentifier(email);
                setShowAuthSheet(false);
                showToast("Akun berhasil dibuat.");
                loadFriends();
              }
            } catch (err: any) {
              showToast(String(err || "Pendaftaran gagal."));
            } finally {
              setAuthLoading(false);
            }
          }}
          onGoogleLogin={async () => {
            try {
              const started = await apiCall<{ auth_url: string }>("start_google_auth");
              await openExternalUrl(started.auth_url);
              return true;
            } catch (err: any) {
              showToast(String(err || "Gagal membuka Google Login."));
              return false;
            }
          }}
          onGoogleCompleteCode={handleGoogleCompleteCode}
          onRequestOtp={async (email) => {
            setAuthLoading(true);
            try {
              const res = await apiCall<{ message?: string }>("request_otp", { email });
              return res.message || "Kode OTP telah dikirim ke email.";
            } catch (err: any) {
              showToast(String(err || "Gagal mengirim OTP."));
              return null;
            } finally {
              setAuthLoading(false);
            }
          }}
          onVerifyOtp={async (email, code) => {
            setAuthLoading(true);
            try {
              const res = await apiCall<{ user?: UserProfile }>("verify_otp", { email, code });
              if (res.user) {
                setUser(res.user);
                userRef.current = res.user;
                setShowAuthSheet(false);
                showToast("Berhasil masuk dengan OTP.");
                loadFriends();
              }
            } catch (err: any) {
              showToast(String(err || "OTP tidak valid."));
            } finally {
              setAuthLoading(false);
            }
          }}
          onForgotPassword={async (email) => {
            setAuthLoading(true);
            try {
              const res = await apiCall<{ message?: string }>("forgot_password", { email });
              return res.message || "Kode reset dikirim ke email.";
            } catch (err: any) {
              showToast(String(err || "Gagal mengirim kode reset."));
              return null;
            } finally {
              setAuthLoading(false);
            }
          }}
          onResetPassword={async (email, code, new_password) => {
            setAuthLoading(true);
            try {
              const res = await apiCall<{ user?: UserProfile }>("reset_password", {
                email,
                code,
                new_password,
              });
              if (res.user) {
                setUser(res.user);
                userRef.current = res.user;
                setShowAuthSheet(false);
                showToast("Password berhasil diperbarui.");
                loadFriends();
              }
            } catch (err: any) {
              showToast(String(err || "Gagal reset password."));
            } finally {
              setAuthLoading(false);
            }
          }}
        />
      </ModalSheet>

      {/* Profile & Social Modal Sheet */}
      <ModalSheet
        open={showProfileSheet && user !== null}
        onClose={() => {
          setActiveDmPeer(null);
          setShowProfileSheet(false);
        }}
      >
        {user && (
          <ProfileSocialSheetContent
            user={user}
            friendsSummary={friendsSummary}
            userSearchResults={userSearchResults}
            activeDmPeer={activeDmPeer}
            dmMessages={dmMessages}
            dmLoading={dmLoading}
            onUploadAvatar={async (base64, filename, mime_type) => {
              try {
                const res = await apiCall<{ user?: UserProfile }>("upload_avatar", {
                  base64,
                  filename,
                  mime_type,
                });
                if (res.user) setUser(res.user);
                showToast("Foto profil diperbarui.");
              } catch (err: any) {
                showToast(String(err || "Gagal unggah foto."));
              }
            }}
            onDeleteAvatar={async () => {
              try {
                const res = await apiCall<{ user?: UserProfile }>("delete_avatar");
                if (res.user) setUser(res.user);
                showToast("Foto profil dihapus.");
              } catch (err: any) {
                showToast(String(err || "Gagal menghapus foto."));
              }
            }}
            onUpdateProfile={async (username, bio) => {
              try {
                const res = await apiCall<{ user?: UserProfile }>("update_profile", {
                  username,
                  bio,
                });
                if (res.user) setUser(res.user);
                showToast("Profil diperbarui.");
              } catch (err: any) {
                showToast(String(err || "Gagal menyimpan profil."));
              }
            }}
            onUpdateTeam={async (favorite_team) => {
              try {
                const res = await apiCall<{ user?: UserProfile }>("update_team", { favorite_team });
                if (res.user) setUser(res.user);
                showToast("Tim favorit disimpan.");
              } catch (err: any) {
                showToast(String(err || "Gagal mengubah tim."));
              }
            }}
            onSearchUsers={async (query) => {
              if (query.trim().length < 2) {
                setUserSearchResults([]);
                return;
              }
              try {
                const res = await apiCall<{ users?: PublicUser[] }>("search_users", {
                  query: query.trim(),
                });
                setUserSearchResults(res.users || []);
              } catch {
                // ignore
              }
            }}
            onRequestFriend={async (user_id) => {
              try {
                await apiCall("request_friend", { user_id });
                showToast("Permintaan pertemanan dikirim.");
                loadFriends();
              } catch (err: any) {
                showToast(String(err || "Gagal mengirim permintaan."));
              }
            }}
            onRespondFriend={async (user_id, accept) => {
              try {
                await apiCall("respond_friend", {
                  user_id,
                  action: accept ? "accept" : "reject",
                });
                showToast(accept ? "Permintaan diterima." : "Permintaan ditolak.");
                loadFriends();
              } catch (err: any) {
                showToast(String(err || "Gagal memproses permintaan."));
              }
            }}
            onRemoveFriend={async (user_id) => {
              try {
                await apiCall("remove_friend", { user_id });
                showToast("Pertemanan dihapus.");
                loadFriends();
              } catch (err: any) {
                showToast(String(err || "Gagal menghapus teman."));
              }
            }}
            onOpenDm={(peer) => setActiveDmPeer(peer)}
            onCloseDm={() => setActiveDmPeer(null)}
            onSendDm={async (message) => {
              if (!activeDmPeer) return;
              try {
                const res = await apiCall<{ item?: DmMessage }>("send_dm", {
                  peer_id: activeDmPeer.id,
                  message: message.trim(),
                });
                if (res.item) {
                  setDmMessages((cur) =>
                    cur.some((m) => m.id === res.item!.id) ? cur : [...cur, res.item!]
                  );
                }
              } catch (err: any) {
                showToast(String(err || "Gagal mengirim DM."));
              }
            }}
            onOpenDonate={() => {
              setShowProfileSheet(false);
              setShowDonateScreen(true);
            }}
            onOpenDeveloper={() => {
              setShowProfileSheet(false);
              setShowDeveloperScreen(true);
            }}
            onOpenPremium={() => {
              setShowProfileSheet(false);
              setShowPremiumScreen(true);
            }}
            onOpenAdmin={() => {
              setShowProfileSheet(false);
              setShowAdminScreen(true);
              loadAdminDashboard();
            }}
            onLogout={async () => {
              await apiCall("logout").catch(() => {});
              setUser(null);
              userRef.current = null;
              setShowProfileSheet(false);
              setShowAdminScreen(false);
              setShowPremiumScreen(false);
              setFriendsSummary({});
              setActiveDmPeer(null);
              showToast("Anda telah keluar.");
            }}
          />
        )}
      </ModalSheet>

      {/* Dedicated Offline Screen */}
      {!isOnline && !showLaunchSplash && (
        <OfflineScreen
          retrying={retryingNetwork}
          onRetry={() => {
            setRetryingNetwork(true);
            window.setTimeout(() => {
              setRetryingNetwork(false);
              if (navigator.onLine) {
                setIsOnline(true);
                bootstrapAll();
              } else {
                showToast("Masih belum tersambung ke internet.");
              }
            }, 450);
          }}
        />
      )}

      {/* Desktop Auto-Update Overlay (appears cleanly after splash) */}
      {!showLaunchSplash && isOnline && !isMiniOverlay && (
        <UpdateOverlay
          state={updateState}
          onStartUpdate={handleStartUpdate}
          onApplyUpdate={handleApplyUpdate}
          onDismiss={handleDismissUpdate}
        />
      )}

      {/* Branded IndoF1 + rnd.dev Launch Splash Screen */}
      <LaunchSplashScreen
        statusLabel={splashStatusText}
        isReady={coreDataReady}
        visible={showLaunchSplash}
      />
    </div>
  );
};

const DesktopSidebarNav: React.FC<{
  selectedTab: AppTab;
  collapsed: boolean;
  isLiveHeader: boolean;
  user: UserProfile | null;
  appVersionName: string;
  checkingUpdate: boolean;
  hasPendingUpdate: boolean;
  activeOverlay: "MOTOGP" | "DEVELOPER" | "DONATE" | "ADMIN" | "VIP" | null;
  onToggleCollapse: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenMotoGp: () => void;
  onOpenDeveloper: () => void;
  onOpenDiscord: () => void;
  onCheckUpdates: () => void;
  onOpenDonate: () => void;
  onOpenPremium: () => void;
  onOpenAdmin: () => void;
  onOpenAccount: () => void;
}> = ({
  selectedTab,
  collapsed,
  isLiveHeader,
  user,
  appVersionName,
  checkingUpdate,
  hasPendingUpdate,
  activeOverlay,
  onToggleCollapse,
  onSelectTab,
  onOpenMotoGp,
  onOpenDeveloper,
  onOpenDiscord,
  onCheckUpdates,
  onOpenDonate,
  onOpenPremium,
  onOpenAdmin,
  onOpenAccount,
}) => {
  const iconFor = (tab: AppTab, active: boolean) => {
    const color =
      active && tab === "LIVE" ? "#FF241E" : active ? "#F4F4F5" : "#888A94";
    switch (tab) {
      case "HOME":
        return <Home size={19} color={color} />;
      case "LIVE":
        return <Tv size={19} color={color} />;
      case "REPLAYS":
        return <Film size={19} color={color} />;
      case "STATS":
        return <BarChart3 size={19} color={color} />;
      case "SCHEDULE":
        return <Calendar size={19} color={color} />;
    }
  };

  return (
    <aside
      style={{
        width: collapsed ? 72 : 228,
        flexShrink: 0,
        height: "100%",
        background: "linear-gradient(180deg, #0D0F14 0%, #07080B 100%)",
        borderRight: "1px solid rgba(255,255,255,0.08)",
        display: "flex",
        flexDirection: "column",
        transition: "width 200ms cubic-bezier(0.16, 1, 0.3, 1)",
        zIndex: 35,
      }}
    >
      {/* Top Brand + Collapse Button */}
      <div
        style={{
          height: 54,
          padding: collapsed ? "0 12px" : "0 14px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          gap: 8,
        }}
      >
        {!collapsed && (
          <button
            type="button"
            onClick={() => onSelectTab("HOME")}
            className="tactile"
            style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}
          >
            <span
              style={{
                width: 3.5,
                height: 20,
                borderRadius: 1.5,
                background: "#E10600",
                flexShrink: 0,
              }}
            />
            <span style={{ display: "inline-flex", alignItems: "center" }}>
              <span
                className="font-display"
                style={{ fontWeight: 700, fontSize: 18, letterSpacing: "-0.5px", color: "#F4F4F5" }}
              >
                INDO
              </span>
              <span
                className="font-display"
                style={{ fontWeight: 700, fontSize: 18, letterSpacing: "-0.5px", color: "#FF241E" }}
              >
                F1
              </span>
              <span
                className="font-mono-tech"
                style={{ marginLeft: 5, fontSize: 9.5, color: "rgba(136,138,148,0.72)" }}
              >
                //
              </span>
              <span
                className="font-mono-tech"
                style={{
                  marginLeft: 3,
                  fontSize: 9,
                  fontWeight: 600,
                  letterSpacing: "1px",
                  color: "#A4A6B0",
                }}
              >
                PC
              </span>
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          className="tactile"
          title={collapsed ? "Perluas Sidebar (Ctrl+B)" : "Ciutkan Sidebar (Ctrl+B)"}
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            background: "#101216",
            border: "1px solid rgba(255,255,255,0.08)",
            color: "#A4A6B0",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
          }}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      {/* Primary Navigation Items */}
      <div
        className="scroll-area"
        style={{
          flex: 1,
          padding: collapsed ? "14px 10px" : "14px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {!collapsed && (
            <div
              className="font-mono-tech"
              style={{
                fontSize: 9.5,
                fontWeight: 700,
                letterSpacing: "1.4px",
                color: "#888A94",
                padding: "0 10px 6px",
              }}
            >
              NAVIGASI
            </div>
          )}

          {APP_TABS.map((dest, idx) => {
            const active = activeOverlay === null && dest.key === selectedTab;
            const accentColor = dest.key === "LIVE" ? "#E10600" : "#C8AC78";
            return (
              <button
                key={dest.key}
                type="button"
                onClick={() => onSelectTab(dest.key)}
                title={`${dest.label} (Ctrl+${idx + 1})`}
                className={`nav-item-btn tactile ${active ? "active" : ""}`}
                style={{
                  position: "relative",
                  height: 42,
                  width: "100%",
                  borderRadius: 9,
                  border: `1px solid ${active ? "rgba(255,255,255,0.16)" : "transparent"}`,
                  padding: collapsed ? "0" : "0 11px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: collapsed ? "center" : "space-between",
                  gap: 10,
                }}
              >
                {active && (
                  <span
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 9,
                      bottom: 9,
                      width: 3,
                      borderRadius: "0 3px 3px 0",
                      background: accentColor,
                    }}
                  />
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                  <div style={{ position: "relative", display: "grid", placeItems: "center" }}>
                    {iconFor(dest.key, active)}
                    {dest.key === "LIVE" && isLiveHeader && (
                      <span
                        className="animate-pulse-dot"
                        style={{
                          position: "absolute",
                          top: -2,
                          right: -3,
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background: "#FF241E",
                        }}
                      />
                    )}
                  </div>
                  {!collapsed && (
                    <span
                      style={{
                        fontSize: 13.5,
                        fontWeight: active ? 600 : 500,
                        color: active ? "#F4F4F5" : "#A4A6B0",
                      }}
                    >
                      {dest.label}
                    </span>
                  )}
                </div>

                {!collapsed && (
                  dest.key === "LIVE" && isLiveHeader ? (
                    <span
                      className="font-mono-tech"
                      style={{
                        fontSize: 8.5,
                        fontWeight: 700,
                        borderRadius: 4,
                        padding: "2px 5px",
                        background: "#E10600",
                        color: "#FFFFFF",
                      }}
                    >
                      LIVE
                    </span>
                  ) : (
                    <span
                      className="font-mono-tech"
                      style={{
                        fontSize: 9.5,
                        color: active ? "#C8AC78" : "rgba(136,138,148,0.55)",
                      }}
                    >
                      ^{idx + 1}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </div>

        {/* Secondary Desktop Links */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ height: 1, background: "rgba(255,255,255,0.06)", marginBottom: 6 }} />
          {!collapsed && (
            <div
              className="font-mono-tech"
              style={{
                fontSize: 9.5,
                fontWeight: 700,
                letterSpacing: "1.4px",
                color: "#888A94",
                padding: "0 10px 6px",
              }}
            >
              LAINNYA
            </div>
          )}

          <SidebarSecondaryBtn
            label="MotoGP Live & Replays"
            collapsed={collapsed}
            active={activeOverlay === "MOTOGP"}
            icon={<Flag size={18} color={activeOverlay === "MOTOGP" ? "#FF241E" : "#A4A6B0"} />}
            onClick={onOpenMotoGp}
          />

          <SidebarSecondaryBtn
            label="Informasi Developer"
            collapsed={collapsed}
            active={activeOverlay === "DEVELOPER"}
            icon={<Code2 size={18} color={activeOverlay === "DEVELOPER" ? "#FF241E" : "#A4A6B0"} />}
            onClick={onOpenDeveloper}
          />

          <SidebarSecondaryBtn
            label="Join Discord IndoF1"
            collapsed={collapsed}
            active={false}
            icon={<DiscordMarkIcon size={18} color="#7289DA" />}
            onClick={onOpenDiscord}
          />

          <SidebarSecondaryBtn
            label="Donasi Server"
            collapsed={collapsed}
            active={activeOverlay === "DONATE"}
            icon={<HeartHandshake size={18} color={activeOverlay === "DONATE" ? "#C8AC78" : "#A4A6B0"} />}
            onClick={onOpenDonate}
          />

          <SidebarSecondaryBtn
            label={checkingUpdate ? "Memeriksa..." : `Cek Update · v${appVersionName}`}
            collapsed={collapsed}
            active={hasPendingUpdate}
            icon={<Download size={17} color={hasPendingUpdate ? "#FF241E" : "#A4A6B0"} />}
            onClick={onCheckUpdates}
          />

          {user?.is_admin && (
            <>
              <SidebarSecondaryBtn
                label="IndoF1 VIP"
                collapsed={collapsed}
                active={activeOverlay === "VIP"}
                icon={<Crown size={18} color="#C8AC78" />}
                onClick={onOpenPremium}
              />
              <SidebarSecondaryBtn
                label="Admin Console"
                collapsed={collapsed}
                active={activeOverlay === "ADMIN"}
                icon={<Shield size={18} color={activeOverlay === "ADMIN" ? "#FF241E" : "#A4A6B0"} />}
                onClick={onOpenAdmin}
              />
            </>
          )}
        </div>
      </div>

      {/* Bottom Pinned Account Panel */}
      <div
        style={{
          padding: collapsed ? 10 : 12,
          borderTop: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <button
          type="button"
          onClick={onOpenAccount}
          className="nav-item-btn tactile"
          title={user ? `Profil ${user.username}` : "Masuk / Daftar"}
          style={{
            width: "100%",
            borderRadius: 10,
            background: "#101216",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: collapsed ? "8px 0" : "9px 10px",
            display: "flex",
            alignItems: "center",
            justifyContent: collapsed ? "center" : "flex-start",
            gap: 10,
          }}
        >
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              background: "#17191F",
              border: "1px solid rgba(255,255,255,0.14)",
              display: "grid",
              placeItems: "center",
              overflow: "hidden",
              flexShrink: 0,
            }}
          >
            {user?.avatar_url ? (
              <img
                src={proxyMediaUrl(user.avatar_url)}
                alt={user.username}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : user ? (
              <User size={16} color="#F4F4F5" />
            ) : (
              <LogIn size={15} color="#FF241E" />
            )}
          </div>
          {!collapsed && (
            <div style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span className="line-clamp-1" style={{ fontSize: 13, fontWeight: 600, color: "#F4F4F5" }}>
                  {user ? user.username : "Masuk / Daftar"}
                </span>
                {user?.is_admin && <ShieldCheck size={12} color="#FF241E" />}
                {user?.is_premium && <Crown size={12} color="#C8AC78" />}
              </div>
              <div className="line-clamp-1" style={{ fontSize: 11, color: "#888A94" }}>
                {user ? user.favorite_team_name || "Profil & Teman" : "Akses stream & chat"}
              </div>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
};

const DiscordMarkIcon: React.FC<{ size?: number; color?: string }> = ({
  size = 18,
  color = "#7289DA",
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={color}
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
  </svg>
);

const SidebarSecondaryBtn: React.FC<{
  label: string;
  collapsed: boolean;
  active: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}> = ({ label, collapsed, active, icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    className={`nav-item-btn tactile ${active ? "active" : ""}`}
    style={{
      position: "relative",
      height: 40,
      width: "100%",
      borderRadius: 9,
      border: `1px solid ${active ? "rgba(255,255,255,0.16)" : "transparent"}`,
      padding: collapsed ? "0" : "0 11px",
      display: "flex",
      alignItems: "center",
      justifyContent: collapsed ? "center" : "flex-start",
      gap: 11,
    }}
  >
    {icon}
    {!collapsed && (
      <span
        style={{
          fontSize: 13,
          fontWeight: active ? 600 : 500,
          color: active ? "#F4F4F5" : "#A4A6B0",
        }}
      >
        {label}
      </span>
    )}
  </button>
);
