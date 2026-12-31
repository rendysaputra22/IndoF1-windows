import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  CornerUpLeft,
  Crown,
  Download,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { apiCall, proxyMediaUrl, resolveUrl } from "../lib/api";
import { VipNobarPanel } from "../components/VipNobarPanel";
import {
  ActiveMotoGpReplayTarget,
  ChatMessage,
  MotoGpAutoResponse,
  MotoGpCalendarEvent,
  MotoGpCalendarResponse,
  MotoGpCircuitInfo,
  MotoGpClassificationRow,
  MotoGpLiveTimingResponse,
  MotoGpReplayDetail,
  MotoGpReplayRoundItem,
  MotoGpResultsResponse,
  MotoGpStandingRow,
  MotoGpStandingsResponse,
  MotoGpStatusInfo,
  MotoGpStreamChoice,
  MotoGpTimingRow,
  MotoGpTrackGeometry,
  UserProfile,
  parseHexColor,
} from "../lib/types";
import { HlsVideoPlayer } from "../components/HlsVideoPlayer";
import { ReplayHistoryStrip } from "../components/ReplayHistoryStrip";
import {
  ReplayHistoryEntry,
  clearReplayHistoryEntries,
  getResumeSecondsForReplay,
  loadReplayHistory,
  removeReplayHistoryEntry,
  replayProgressFraction,
  upsertReplayHistoryEntry,
} from "../lib/history";
import {
  GlassSecondaryButton,
  PrimaryActionButton,
  StateFeedbackBox,
} from "../components/LiquidGlass";

type MotoGpTabKey = "CHAT" | "REPLAYS" | "TIMING" | "STANDINGS" | "CALENDAR" | "RESULTS" | "PREDICTIONS" | "HISTORY" | "NOBAR";

interface MotoGpScreenProps {
  user: UserProfile | null;
  viewerCount: number;
  motogpAuto: MotoGpAutoResponse | null;
  motogpAutoLoading: boolean;
  motogpStatus: MotoGpStatusInfo | null;
  motogpStreamChoice: MotoGpStreamChoice;
  motogpLiveTiming: MotoGpLiveTimingResponse | null;
  motogpLiveTimingLoading: boolean;
  motogpLiveTimingError: string | null;
  motogpCalendar: MotoGpCalendarResponse | null;
  motogpCalendarLoading: boolean;
  motogpCalendarError: string | null;
  motogpStandings: MotoGpStandingsResponse | null;
  motogpStandingsCategory: string;
  motogpStandingsLoading: boolean;
  motogpStandingsError: string | null;
  motogpResults: MotoGpResultsResponse | null;
  motogpResultsLoading: boolean;
  motogpResultsError: string | null;
  motogpChatMessages: ChatMessage[];
  motogpChatSending: boolean;
  motogpReplayYears: number[];
  selectedMotoGpReplayYear: number;
  motogpReplays: MotoGpReplayRoundItem[];
  motogpReplaysLoading: boolean;
  motogpReplaysError: string | null;
  activeReplayTarget: ActiveMotoGpReplayTarget | null;
  activeReplayDetail: MotoGpReplayDetail | null;
  activeReplayLoading: boolean;
  activeReplayError: string | null;
  isFullscreen: boolean;
  isMiniOverlay: boolean;
  simulcastSyncTargetProvider: () => number | null;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onRequestMiniOverlay: () => void;
  onExitMiniOverlay: (pause?: boolean) => void;
  onRefreshAll: () => void;
  onSelectStreamChoice: (choice: MotoGpStreamChoice) => void;
  onSendChat: (msg: string, replyToId?: number) => void;
  onRequireLogin: () => void;
  onSelectReplayYear: (year: number) => void;
  onOpenReplay: (year: number, round: number, session: string, player: number, title: string) => void;
  onCloseReplay: () => void;
  onLoadStandings: (category: string, season?: number) => void;
  onLoadCalendar: (season?: number) => void;
  onLoadResults: (season?: number, eventUuid?: string, sessionUuid?: string) => void;
  onPlaybackPosition?: (sec: number) => void;
  onToast?: (msg: string) => void;
}

function csvEscape(val: unknown): string {
  const s = String(val ?? "").replace(/\r|\n/g, " ");
  return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsvFile(filename: string, csvText: string): void {
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const MotoGpScreen: React.FC<MotoGpScreenProps> = ({
  user,
  viewerCount,
  motogpAuto,
  motogpAutoLoading,
  motogpStatus,
  motogpStreamChoice,
  motogpLiveTiming,
  motogpLiveTimingLoading,
  motogpLiveTimingError,
  motogpCalendar,
  motogpCalendarLoading,
  motogpCalendarError,
  motogpStandings,
  motogpStandingsCategory,
  motogpStandingsLoading,
  motogpStandingsError,
  motogpResults,
  motogpResultsLoading,
  motogpResultsError,
  motogpChatMessages,
  motogpChatSending,
  motogpReplayYears,
  selectedMotoGpReplayYear,
  motogpReplays,
  motogpReplaysLoading,
  motogpReplaysError,
  activeReplayTarget,
  activeReplayDetail,
  activeReplayLoading,
  activeReplayError,
  isFullscreen,
  isMiniOverlay,
  simulcastSyncTargetProvider,
  onBack,
  onToggleFullscreen,
  onRequestMiniOverlay,
  onExitMiniOverlay,
  onRefreshAll,
  onSelectStreamChoice,
  onSendChat,
  onRequireLogin,
  onSelectReplayYear,
  onOpenReplay,
  onCloseReplay,
  onLoadStandings,
  onLoadCalendar,
  onLoadResults,
  onPlaybackPosition,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<MotoGpTabKey>("CHAT");
  const [chatDraft, setChatDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [replaySearch, setReplaySearch] = useState("");
  const [fsSidebarOpen, setFsSidebarOpen] = useState(true);
  const [fsSidebarTab, setFsSidebarTab] = useState<"CHAT" | "TIMING">("CHAT");
  const [playbackPos, setPlaybackPos] = useState(0);
  const [predictionsData, setPredictionsData] = useState<any>(null);
  const [predictionsLoading, setPredictionsLoading] = useState(false);
  const [historyArchiveData, setHistoryArchiveData] = useState<any>(null);
  const [historyArchiveLoading, setHistoryArchiveLoading] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<ReplayHistoryEntry[]>(() => loadReplayHistory());

  const loadPredictions = async () => {
    setPredictionsLoading(true);
    try {
      const res = await apiCall("get_motogp_predictions", { category: motogpStandingsCategory || "MotoGP" });
      setPredictionsData(res);
    } catch {
      // ignore
    } finally {
      setPredictionsLoading(false);
    }
  };

  const loadHistoryArchive = async () => {
    setHistoryArchiveLoading(true);
    try {
      const res = await apiCall("get_motogp_history", { category: motogpStandingsCategory || "MotoGP" });
      setHistoryArchiveData(res);
    } catch {
      // ignore
    } finally {
      setHistoryArchiveLoading(false);
    }
  };
  const motoGpHistory = useMemo(
    () => historyEntries.filter((e) => e.sport === "motogp"),
    [historyEntries]
  );

  // Dedicated Replay Watch view when user clicks a MotoGP Replay round
  if (activeReplayTarget) {
    const repStreamPath = activeReplayDetail?.proxy_url?.trim() || activeReplayDetail?.stream || "";
    const repUrl = repStreamPath ? resolveUrl(repStreamPath) : "";
    const repTitle = activeReplayDetail?.title || activeReplayTarget.title || "MotoGP Replay";
    const repSub = `MotoGP ${activeReplayTarget.year} · R${activeReplayTarget.round} · ${activeReplayTarget.session.replace(/_/g, " ").toUpperCase()}`;
    const repNeedsLogin = !user && repUrl.includes("/proxy");
    const resumeSec = getResumeSecondsForReplay(
      motoGpHistory,
      "motogp",
      activeReplayTarget.year,
      activeReplayTarget.round,
      activeReplayTarget.session
    );
    const saveProgress = (pos: number, dur: number) => {
      setHistoryEntries((prev) =>
        upsertReplayHistoryEntry(prev, {
          sport: "motogp",
          year: activeReplayTarget.year,
          round: activeReplayTarget.round,
          session: activeReplayTarget.session,
          player: activeReplayTarget.player,
          title: repTitle,
          subtitle: repSub,
          image: "",
          positionSec: pos,
          durationSec: dur,
        })
      );
    };

    if ((isFullscreen || isMiniOverlay) && repUrl) {
      return (
        <div style={{ width: "100vw", height: "100vh", background: "#000" }}>
          <HlsVideoPlayer
            streamUrl={repUrl}
            title={repTitle}
            isLive={false}
            isSimulcast={false}
            isFullscreen={isFullscreen}
            isMiniOverlay={isMiniOverlay}
            showQualitySelector={!isMiniOverlay}
            seekInitialSeconds={resumeSec}
            onProgressSample={saveProgress}
            onRequestMiniOverlay={onRequestMiniOverlay}
            onExitMiniOverlay={onExitMiniOverlay}
            onToggleFullscreen={onToggleFullscreen}
          />
        </div>
      );
    }

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <GlassSecondaryButton
            text="Kembali ke Replays"
            icon={<ArrowLeft size={15} />}
            onClick={onCloseReplay}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#C8AC78" }}>
              MOTOGP REPLAY · R{activeReplayTarget.round} {activeReplayTarget.year}
            </div>
            <div className="font-display line-clamp-1" style={{ fontSize: 17, fontWeight: 700, color: "#F4F4F5" }}>
              {repTitle}
            </div>
          </div>
        </div>

        {activeReplayLoading ? (
          <StateFeedbackBox loading loadingLabel="Memuat video replay MotoGP..." />
        ) : activeReplayError && !repUrl ? (
          <StateFeedbackBox
            error={activeReplayError}
            onRetry={() =>
              onOpenReplay(
                activeReplayTarget.year,
                activeReplayTarget.round,
                activeReplayTarget.session,
                activeReplayTarget.player,
                activeReplayTarget.title
              )
            }
          />
        ) : repNeedsLogin ? (
          <div
            style={{
              borderRadius: 12,
              background: "#101216",
              border: "1px solid rgba(255,255,255,0.08)",
              padding: 22,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
              textAlign: "center",
            }}
          >
            <div className="font-display" style={{ fontSize: 17, fontWeight: 700, color: "#F4F4F5" }}>
              Masuk untuk Memutar Replay MotoGP
            </div>
            <div style={{ fontSize: 13, color: "#A4A6B0" }}>
              Pemutaran arsip replay MotoGP memerlukan akun INDOF1 aktif.
            </div>
            <PrimaryActionButton text="Masuk / Daftar" onClick={onRequireLogin} />
          </div>
        ) : (
          <HlsVideoPlayer
            streamUrl={repUrl}
            title={repTitle}
            isLive={false}
            isSimulcast={false}
            isFullscreen={false}
            showQualitySelector={true}
            seekInitialSeconds={resumeSec}
            onProgressSample={saveProgress}
            onRequestMiniOverlay={onRequestMiniOverlay}
            onToggleFullscreen={onToggleFullscreen}
          />
        )}

        {activeReplayDetail && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {(activeReplayDetail.players || []).length > 1 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div className="font-display" style={{ fontSize: 14, fontWeight: 700, color: "#F4F4F5" }}>
                  Pilih Feed / Server
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {(activeReplayDetail.players || []).map((pl) => (
                    <button
                      key={pl.index}
                      type="button"
                      onClick={() =>
                        onOpenReplay(
                          activeReplayTarget.year,
                          activeReplayTarget.round,
                          activeReplayTarget.session,
                          pl.index,
                          activeReplayTarget.title
                        )
                      }
                      className="tactile font-mono-tech"
                      style={{
                        minHeight: 38,
                        borderRadius: 8,
                        padding: "6px 12px",
                        background: pl.active ? "rgba(200,172,120,0.16)" : "#101216",
                        border: `1px solid ${pl.active ? "#C8AC78" : "rgba(255,255,255,0.08)"}`,
                        color: pl.active ? "#C8AC78" : "#A4A6B0",
                        fontSize: 11.5,
                        fontWeight: 700,
                      }}
                    >
                      {pl.label || `Server ${pl.index}`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(activeReplayDetail.sessions || []).length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div className="font-display" style={{ fontSize: 14, fontWeight: 700, color: "#F4F4F5" }}>
                  Pilih Sesi Balapan ({(activeReplayDetail.sessions || []).length})
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {(activeReplayDetail.sessions || []).map((sess) => (
                    <button
                      key={sess.key}
                      type="button"
                      onClick={() =>
                        onOpenReplay(
                          activeReplayTarget.year,
                          activeReplayTarget.round,
                          sess.key,
                          1,
                          activeReplayTarget.title
                        )
                      }
                      className="tactile"
                      style={{
                        minHeight: 38,
                        borderRadius: 8,
                        padding: "6px 12px",
                        background: sess.active ? "#E10600" : "#101216",
                        border: `1px solid ${sess.active ? "#FF241E" : "rgba(255,255,255,0.08)"}`,
                        color: sess.active ? "#FFFFFF" : "#A4A6B0",
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {sess.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const liveTvInfo = motogpAuto?.live_tv || motogpStatus;
  const liveTvAvailable = Boolean(liveTvInfo?.available || liveTvInfo?.online);
  const liveTvUrl = resolveUrl(liveTvInfo?.stream_url || "/api/motogp/live.m3u8");

  const autoReplay = motogpAuto?.replay || null;
  const replayPath = autoReplay?.proxy_url?.trim() || autoReplay?.stream || "";
  const replayAvailable = Boolean(replayPath);
  const replayUrl = replayPath ? resolveUrl(replayPath) : "";

  const isReplayMode = motogpStreamChoice === "REPLAY" && replayAvailable;
  const isLiveTvMode = !isReplayMode;
  const isRaceDay = motogpAuto?.is_race_day === true;
  const activeUrl = isReplayMode ? replayUrl : liveTvUrl;
  const needsLoginForReplay = isReplayMode && !user && activeUrl.includes("/proxy");

  const head = motogpLiveTiming?.head;
  const broadcastTitle = isReplayMode && autoReplay?.title
    ? autoReplay.title
    : [head?.event_name, head?.session_name].filter(Boolean).join(" · ") || "MotoGP Live TV Stream";

  const filteredReplays = useMemo(() => {
    const q = replaySearch.trim().toLowerCase();
    if (!q) return motogpReplays;
    return motogpReplays.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.location || "").toLowerCase().includes(q) ||
        `round ${r.round}`.includes(q) ||
        `r${r.round}`.includes(q)
    );
  }, [motogpReplays, replaySearch]);

  const submitChat = () => {
    if (!user) {
      onRequireLogin();
      return;
    }
    const clean = chatDraft.trim();
    if (!clean) return;
    onSendChat(clean, replyTarget?.id);
    setChatDraft("");
    setReplyTarget(null);
  };

  // Mini Overlay PiP mode
  if (isMiniOverlay) {
    return (
      <div style={{ width: "100vw", height: "100vh", background: "#000" }}>
        <HlsVideoPlayer
          streamUrl={activeUrl}
          title={broadcastTitle}
          isLive={isLiveTvMode}
          isSimulcast={isReplayMode}
          isFullscreen={true}
          isMiniOverlay={true}
          showQualitySelector={false}
          onExitMiniOverlay={onExitMiniOverlay}
          onToggleFullscreen={onToggleFullscreen}
          seekInitialSeconds={isReplayMode ? simulcastSyncTargetProvider() : null}
          simulcastSyncTargetProvider={isReplayMode ? simulcastSyncTargetProvider : undefined}
        />
      </div>
    );
  }

  // Fullscreen Landscape Mode with Collapsible Right Sidebar (Chat | Timing)
  if (isFullscreen) {
    return (
      <div style={{ width: "100vw", height: "100vh", background: "#000", display: "flex" }}>
        <div style={{ flex: 1, minWidth: 0, height: "100%" }}>
          <HlsVideoPlayer
            streamUrl={activeUrl}
            title={broadcastTitle}
            isLive={isLiveTvMode}
            isSimulcast={isReplayMode}
            isFullscreen={true}
            showQualitySelector={true}
            showSidebarToggle={true}
            sidebarOpen={fsSidebarOpen}
            onToggleSidebar={() => setFsSidebarOpen((v) => !v)}
            onRequestMiniOverlay={onRequestMiniOverlay}
            onToggleFullscreen={onToggleFullscreen}
            onRetry={onRefreshAll}
            seekInitialSeconds={isReplayMode ? simulcastSyncTargetProvider() : null}
            simulcastSyncTargetProvider={isReplayMode ? simulcastSyncTargetProvider : undefined}
          />
        </div>
        {fsSidebarOpen && (
          <div
            style={{
              width: 320,
              height: "100%",
              background: "#0C0D11",
              borderLeft: "1px solid rgba(255,255,255,0.10)",
              padding: 10,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              {(["CHAT", "TIMING"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFsSidebarTab(t)}
                  className="tactile"
                  style={{
                    flex: 1,
                    borderRadius: 8,
                    padding: "7px 0",
                    background: fsSidebarTab === t ? "#E10600" : "#101216",
                    color: fsSidebarTab === t ? "#FFF" : "#A4A6B0",
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {t === "CHAT" ? "Chat" : "Timing"}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setFsSidebarOpen(false)}
                className="tactile"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "#101216",
                  color: "#A4A6B0",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
            {fsSidebarTab === "CHAT" ? (
              <>
                <div className="scroll-area" style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
                  {motogpChatMessages.length === 0 ? (
                    <div style={{ fontSize: 12, color: "#888A94", padding: 8 }}>
                      Belum ada pesan di Live Chat MotoGP.
                    </div>
                  ) : (
                    [...motogpChatMessages].reverse().map((m) => (
                      <MotoGpChatRow key={m.id} msg={m} compact onReply={setReplyTarget} />
                    ))
                  )}
                </div>
                {replyTarget && (
                  <MotoGpReplyPreviewBar target={replyTarget} onCancel={() => setReplyTarget(null)} compact />
                )}
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value.slice(0, 280))}
                    onKeyDown={(e) => e.key === "Enter" && submitChat()}
                    placeholder={user ? "Ketik pesan..." : "Masuk untuk chat"}
                    style={{
                      flex: 1,
                      borderRadius: 8,
                      background: "#101216",
                      border: "1px solid rgba(255,255,255,0.12)",
                      color: "#F4F4F5",
                      padding: "8px 10px",
                      fontSize: 12,
                    }}
                  />
                  <button
                    type="button"
                    disabled={motogpChatSending}
                    onClick={submitChat}
                    className="tactile"
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 8,
                      background: "#E10600",
                      color: "#FFF",
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <Send size={15} />
                  </button>
                </div>
              </>
            ) : (
              <div className="scroll-area" style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
                {(motogpLiveTiming?.rows || []).map((r) => (
                  <div
                    key={`${r.pos}_${r.number}_${r.short}`}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "5px 4px",
                      borderBottom: "1px solid rgba(255,255,255,0.06)",
                      fontSize: 11.5,
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#F4F4F5" }}>
                      <span
                        style={{
                          width: 3,
                          height: 14,
                          background: parseHexColor(r.color, "#E10600"),
                          borderRadius: 1,
                        }}
                      />
                      <b className="font-mono-tech" style={{ width: 20, color: "#A4A6B0" }}>
                        {r.pos > 0 ? r.pos : "-"}
                      </b>
                      <span>{r.short || r.name}</span>
                    </span>
                    <span className="font-mono-tech" style={{ color: r.pos === 1 ? "#22C55E" : "#EAB308" }}>
                      {r.gap_first || r.lap_time || "-"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const leader = motogpLiveTiming?.rows?.[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Top Action Strip */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <GlassSecondaryButton text="Home" icon={<ArrowLeft size={15} />} onClick={onBack} />
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span className="font-display" style={{ fontSize: 20, fontWeight: 700, color: "#F4F4F5" }}>
              Moto
            </span>
            <span className="font-display" style={{ fontSize: 20, fontWeight: 700, color: "#FF241E" }}>
              GP
            </span>
            <span
              className="font-mono-tech"
              style={{
                marginLeft: 6,
                borderRadius: 6,
                padding: "3px 8px",
                fontSize: 10,
                fontWeight: 700,
                background: isLiveTvMode && liveTvAvailable ? "#E10600" : "rgba(200,172,120,0.16)",
                color: isLiveTvMode && liveTvAvailable ? "#FFF" : "#C8AC78",
              }}
            >
              {isLiveTvMode && liveTvAvailable ? "LIVE TV" : isReplayMode ? "AUTO REPLAY" : "STANDBY"}
            </span>
          </div>
        </div>

        <GlassSecondaryButton
          text="Segarkan"
          icon={<RefreshCw size={15} />}
          onClick={onRefreshAll}
        />
      </div>

      {/* Main Video Player */}
      {needsLoginForReplay ? (
        <div
          style={{
            borderRadius: 12,
            background: "linear-gradient(180deg, #171921 0%, #0E1014 100%)",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: 24,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 10,
            textAlign: "center",
          }}
        >
          <div className="font-display" style={{ fontSize: 18, fontWeight: 700, color: "#F4F4F5" }}>
            Masuk untuk Memutar Replay MotoGP
          </div>
          <div style={{ fontSize: 13, color: "#A4A6B0" }}>
            Stream Replay simulcast memerlukan akun INDOF1 aktif, atau beralih ke Stream Live TV.
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <PrimaryActionButton text="Masuk / Daftar" onClick={onRequireLogin} />
            {liveTvAvailable && (
              <GlassSecondaryButton
                text="Stream Live TV"
                onClick={() => onSelectStreamChoice("LIVE_TV")}
              />
            )}
          </div>
        </div>
      ) : motogpAutoLoading && !activeUrl ? (
        <StateFeedbackBox loading loadingLabel="Memeriksa jadwal & stream MotoGP..." />
      ) : (
        <HlsVideoPlayer
          streamUrl={activeUrl}
          title={broadcastTitle}
          isLive={isLiveTvMode}
          isSimulcast={isReplayMode}
          isFullscreen={false}
          showQualitySelector={true}
          onRequestMiniOverlay={onRequestMiniOverlay}
          onToggleFullscreen={onToggleFullscreen}
          onPositionSeconds={(sec) => {
            setPlaybackPos(sec);
            onPlaybackPosition?.(sec);
          }}
          onRetry={onRefreshAll}
          seekInitialSeconds={isReplayMode ? simulcastSyncTargetProvider() : null}
          simulcastSyncTargetProvider={isReplayMode ? simulcastSyncTargetProvider : undefined}
        />
      )}

      {/* Broadcast Meta + Viewer Count + Leader Strip */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: isLiveTvMode && liveTvAvailable ? "#E10600" : "#C8AC78",
            }}
          />
          <span
            className="font-mono-tech"
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "1px",
              color: isLiveTvMode && liveTvAvailable ? "#FF241E" : "#C8AC78",
            }}
          >
            {isLiveTvMode && isRaceDay
              ? "RACE DAY · LIVE TV"
              : isLiveTvMode && liveTvAvailable
                ? "LIVE TV MOTOGP"
                : "AUTO REPLAY SIMULCAST"}
          </span>
          {viewerCount > 0 && (
            <span style={{ fontSize: 12, color: "#888A94" }}>· {viewerCount} menonton</span>
          )}
        </div>

        <div className="font-display" style={{ fontSize: 20, fontWeight: 700, color: "#F4F4F5" }}>
          {broadcastTitle}
        </div>

        {leader && (
          <div
            style={{
              borderRadius: 8,
              background: "#101216",
              border: "1px solid rgba(255,255,255,0.08)",
              padding: "9px 12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  width: 3,
                  height: 14,
                  background: parseHexColor(leader.color, "#E10600"),
                }}
              />
              <span className="font-mono-tech" style={{ fontSize: 12, fontWeight: 700, color: "#F4F4F5" }}>
                P1 #{leader.number} {leader.short || leader.name}
              </span>
            </span>
            <span className="font-mono-tech" style={{ fontSize: 11.5, color: "#C8AC78", fontWeight: 600 }}>
              {leader.lap_time || leader.last_lap_time || `Lap ${leader.num_lap || 0}`}
            </span>
          </div>
        )}
      </div>

      {/* Dual-Stream Switcher (Stream Replay vs Stream Live TV) */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <DualStreamBtn
          title="Stream Replay"
          badge={!isRaceDay ? "AUTO" : "REPLAY"}
          badgeColor="#C8AC78"
          active={isReplayMode}
          disabled={!replayAvailable}
          onClick={() => onSelectStreamChoice("REPLAY")}
        />
        <DualStreamBtn
          title="Stream Live TV"
          badge={isRaceDay && liveTvAvailable ? "RACE DAY" : liveTvAvailable ? "LIVE TV" : "OFFLINE"}
          badgeColor={isRaceDay && liveTvAvailable ? "#E10600" : liveTvAvailable ? "#22C55E" : "#888A94"}
          active={isLiveTvMode}
          disabled={!liveTvAvailable}
          onClick={() => onSelectStreamChoice("LIVE_TV")}
        />
      </div>

      {/* MotoSectors Full Section Tabs */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {(
          [
            ["CHAT", "Live Chat"],
            ["REPLAYS", "Replays"],
            ["TIMING", "Timing & Track"],
            ["STANDINGS", "Standings"],
            ["CALENDAR", "Calendar"],
            ["RESULTS", "Results"],
            ["PREDICTIONS", "Prediksi"],
            ["HISTORY", "Sejarah 1949+"],
            ["NOBAR", "Nobar VIP"],
          ] as [MotoGpTabKey, string][]
        ).map(([k, label]) => {
          const sel = activeTab === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => {
                setActiveTab(k);
                if (k === "REPLAYS" && motogpReplays.length === 0) onSelectReplayYear(selectedMotoGpReplayYear);
                if (k === "STANDINGS" && !motogpStandings) onLoadStandings(motogpStandingsCategory);
                if (k === "CALENDAR" && !motogpCalendar) onLoadCalendar();
                if (k === "RESULTS" && !motogpResults) onLoadResults();
                if (k === "PREDICTIONS" && !predictionsData) loadPredictions();
                if (k === "HISTORY" && !historyArchiveData) loadHistoryArchive();
              }}
              className="tactile font-display"
              style={{
                minHeight: 42,
                borderRadius: 10,
                padding: "8px 14px",
                background: sel ? "#E10600" : "#101216",
                border: `1px solid ${sel ? "#FF241E" : "rgba(255,255,255,0.08)"}`,
                color: sel ? "#FFF" : "#A4A6B0",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {activeTab === "CHAT" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {replyTarget && (
            <MotoGpReplyPreviewBar target={replyTarget} onCancel={() => setReplyTarget(null)} />
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <input
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value.slice(0, 280))}
              onKeyDown={(e) => e.key === "Enter" && submitChat()}
              placeholder={user ? "Tulis pesan di Live Chat MotoGP..." : "Masuk untuk ikut Live Chat"}
              style={{
                flex: 1,
                borderRadius: 10,
                background: "#101216",
                border: "1px solid rgba(255,255,255,0.12)",
                color: "#F4F4F5",
                padding: "11px 14px",
                fontSize: 13,
              }}
            />
            <button
              type="button"
              disabled={motogpChatSending}
              onClick={submitChat}
              className="tactile"
              style={{
                width: 48,
                height: 44,
                borderRadius: 10,
                background: "#E10600",
                color: "#FFF",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Send size={18} />
            </button>
          </div>
          {motogpChatMessages.length === 0 ? (
            <StateFeedbackBox
              empty
              emptyTitle="Live Chat MotoGP masih sepi"
              emptyDetail="Mulai obrolan balapan MotoGP dengan mengirim pesan pertama."
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {[...motogpChatMessages].reverse().map((m) => (
                <MotoGpChatRow key={m.id} msg={m} onReply={setReplyTarget} />
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "REPLAYS" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <SeasonChips
            seasons={motogpReplayYears}
            selected={selectedMotoGpReplayYear}
            onSelect={onSelectReplayYear}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              borderRadius: 10,
              background: "#101216",
              border: "1px solid rgba(255,255,255,0.10)",
              padding: "0 12px",
            }}
          >
            <Search size={16} color="#888A94" />
            <input
              value={replaySearch}
              onChange={(e) => setReplaySearch(e.target.value)}
              placeholder="Cari Grand Prix atau sirkuit MotoGP..."
              style={{
                flex: 1,
                background: "transparent",
                border: "none",
                outline: "none",
                color: "#F4F4F5",
                padding: "11px 0",
                fontSize: 13,
              }}
            />
          </div>

          <ReplayHistoryStrip
            title="Lanjutkan Menonton MotoGP"
            entries={motoGpHistory}
            onResume={(entry) =>
              onOpenReplay(entry.year, entry.round, entry.session, entry.player, entry.title)
            }
            onRemove={(key) => setHistoryEntries((prev) => removeReplayHistoryEntry(prev, key))}
            onClearAll={() =>
              setHistoryEntries((prev) => clearReplayHistoryEntries(prev, "motogp"))
            }
          />

          {motogpReplaysLoading && motogpReplays.length === 0 ? (
            <StateFeedbackBox loading loadingLabel={`Memuat arsip replay MotoGP ${selectedMotoGpReplayYear}...`} />
          ) : motogpReplaysError && motogpReplays.length === 0 ? (
            <StateFeedbackBox error={motogpReplaysError} onRetry={() => onSelectReplayYear(selectedMotoGpReplayYear)} />
          ) : filteredReplays.length === 0 ? (
            <StateFeedbackBox
              empty
              emptyTitle="Replay tidak ditemukan"
              emptyDetail="Coba kata kunci lain atau pilih musim berbeda."
            />
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", gap: 10 }}>
              {filteredReplays.map((item) => {
                const hit = motoGpHistory.find((h) => h.year === item.year && h.round === item.round);
                const watchedPct = Math.round(replayProgressFraction(hit) * 100);
                return (
                <button
                  key={`${item.year}_${item.round}`}
                  type="button"
                  onClick={() =>
                    onOpenReplay(item.year, item.round, hit?.session || item.session, 1, item.name)
                  }
                  className="tactile"
                  style={{
                    position: "relative",
                    overflow: "hidden",
                    borderRadius: 12,
                    background: "#101216",
                    border: "1px solid rgba(255,255,255,0.08)",
                    padding: "12px 14px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    textAlign: "left",
                  }}
                >
                  {watchedPct > 1 && (
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        bottom: 0,
                        height: 3,
                        background: "rgba(255,255,255,0.14)",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(3, watchedPct)}%`,
                          height: "100%",
                          background: "#E10600",
                        }}
                      />
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        className="font-mono-tech"
                        style={{
                          borderRadius: 4,
                          background: "rgba(225,6,0,0.16)",
                          color: "#FF241E",
                          padding: "2px 6px",
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        R{item.round}
                      </span>
                      <span className="font-mono-tech" style={{ fontSize: 10.5, color: "#888A94" }}>
                        {item.date || ""}
                      </span>
                    </div>
                    <div className="font-display line-clamp-1" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
                      {item.name}
                    </div>
                    <div className="line-clamp-1" style={{ fontSize: 12, color: "#A4A6B0" }}>
                      {item.location || "MotoGP World Championship"}
                    </div>
                    {(item.sessions || []).length > 0 && (
                      <div className="font-mono-tech line-clamp-1" style={{ fontSize: 10, color: "#C8AC78" }}>
                        {(item.sessions || []).slice(0, 3).map((s) => s.label).join(" · ")}
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      background: "#E10600",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Play size={18} color="#FFF" fill="#FFF" />
                  </div>
                </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "TIMING" && (
        <TimingAndCircuitTab
          data={motogpLiveTiming}
          loading={motogpLiveTimingLoading}
          error={motogpLiveTimingError}
          onRetry={onRefreshAll}
        />
      )}

      {activeTab === "STANDINGS" && (
        <StandingsTab
          data={motogpStandings}
          selectedCategory={motogpStandingsCategory}
          loading={motogpStandingsLoading}
          error={motogpStandingsError}
          onSelectCategory={(cat) => onLoadStandings(cat, motogpStandings?.season)}
          onSelectSeason={(yr) => onLoadStandings(motogpStandingsCategory, yr)}
        />
      )}

      {activeTab === "CALENDAR" && (
        <CalendarTab
          data={motogpCalendar}
          loading={motogpCalendarLoading}
          error={motogpCalendarError}
          onSelectSeason={(yr) => onLoadCalendar(yr)}
          onRetry={() => onLoadCalendar()}
        />
      )}

      {activeTab === "RESULTS" && (
        <ResultsTab
          data={motogpResults}
          loading={motogpResultsLoading}
          error={motogpResultsError}
          onSelectSeason={(yr) => onLoadResults(yr, "", "")}
          onSelectEvent={(evId) => onLoadResults(motogpResults?.season, evId, "")}
          onSelectSession={(evId, sessId) => onLoadResults(motogpResults?.season, evId, sessId)}
          onRetry={() => onLoadResults()}
        />
      )}

      {activeTab === "PREDICTIONS" && (
        <div className="editorial-panel" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: "#C8AC78" }}>
              MOTOSECTORS · PREDIKSI PEMENANG & PODIUM ({predictionsData?.season || 2026})
            </div>
            <button type="button" onClick={loadPredictions} className="tactile" style={{ fontSize: 11.5, color: "#A4A6B0" }}>
              Segarkan
            </button>
          </div>
          {predictionsLoading ? (
            <StateFeedbackBox loading loadingLabel="Menghitung prediksi MotoSectors..." />
          ) : !predictionsData?.predictions?.length ? (
            <StateFeedbackBox empty emptyTitle="Belum ada prediksi" emptyDetail="Coba muat ulang prediksi MotoGP." onRetry={loadPredictions} />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {predictionsData.predictions.map((p: any) => (
                <div
                  key={`${p.rank}_${p.rider}`}
                  style={{
                    borderRadius: 8,
                    background: "#0B0C0F",
                    border: "1px solid rgba(255,255,255,0.08)",
                    padding: "10px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="font-mono-tech" style={{ fontWeight: 700, fontSize: 12.5, color: "#F4F4F5" }}>
                      #{p.rank} {p.rider} ({p.bike})
                    </span>
                    <span className="font-mono-tech" style={{ fontWeight: 700, fontSize: 11.5, color: "#22C55E" }}>
                      WIN {p.win_prob_pct}% · PODIUM {p.podium_prob_pct}%
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#A4A6B0" }}>{p.reason}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "HISTORY" && (
        <div className="editorial-panel" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: "#C8AC78" }}>
            MOTOSECTORS · ARSIP JUARA DUNIA MOTOGP / 500CC (1949 - 2025)
          </div>
          {historyArchiveLoading ? (
            <StateFeedbackBox loading loadingLabel="Memuat arsip sejarah MotoGP..." />
          ) : !historyArchiveData?.champions?.length ? (
            <StateFeedbackBox empty emptyTitle="Arsip belum dimuat" emptyDetail="Ketuk coba lagi." onRetry={loadHistoryArchive} />
          ) : (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {(historyArchiveData.all_time_leaders || []).slice(0, 6).map((l: any) => (
                  <span
                    key={l.rider}
                    className="font-mono-tech"
                    style={{
                      fontSize: 10.5,
                      padding: "4px 8px",
                      borderRadius: 6,
                      background: "rgba(200,172,120,0.14)",
                      border: "1px solid rgba(200,172,120,0.35)",
                      color: "#C8AC78",
                      fontWeight: 700,
                    }}
                  >
                    {l.rider} ({l.titles}x)
                  </span>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 6, maxHeight: 360, overflowY: "auto" }}>
                {historyArchiveData.champions.map((c: any) => (
                  <div
                    key={c.year}
                    style={{
                      borderRadius: 7,
                      background: "#0B0C0F",
                      border: "1px solid rgba(255,255,255,0.08)",
                      padding: "8px 10px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: "#FF241E" }}>
                        {c.year} · {c.category}
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: "#F4F4F5" }}>{c.rider}</div>
                    </div>
                    <span className="font-mono-tech" style={{ fontSize: 10.5, color: "#A4A6B0" }}>
                      {c.bike}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === "NOBAR" && (
        <VipNobarPanel
          user={user}
          sport="motogp"
          currentPositionSec={playbackPos}
          onRequireLogin={onRequireLogin}
          onToast={(m) => onToast?.(m)}
        />
      )}
    </div>
  );
};

const DualStreamBtn: React.FC<{
  title: string;
  badge: string;
  badgeColor: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}> = ({ title, badge, badgeColor, active, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="tactile"
    style={{
      minHeight: 48,
      borderRadius: 10,
      background: active ? "#21242E" : "#101216",
      border: `1px solid ${active ? "rgba(225,6,0,0.72)" : "rgba(255,255,255,0.08)"}`,
      padding: "10px 14px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      opacity: disabled ? 0.5 : 1,
    }}
  >
    <span style={{ fontSize: 13, fontWeight: active ? 600 : 500, color: active ? "#F4F4F5" : "#A4A6B0" }}>
      {title}
    </span>
    <span
      className="font-mono-tech"
      style={{
        fontSize: 10,
        fontWeight: 700,
        borderRadius: 4,
        padding: "2px 7px",
        background: active && badgeColor === "#E10600" ? "#E10600" : `${badgeColor}26`,
        color: active && badgeColor === "#E10600" ? "#FFF" : badgeColor,
      }}
    >
      {badge}
    </span>
  </button>
);

const SeasonChips: React.FC<{
  seasons: number[];
  selected: number;
  onSelect: (yr: number) => void;
}> = ({ seasons, selected, onSelect }) => {
  const unique = Array.from(new Set(seasons)).slice(0, 6);
  if (unique.length <= 1) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {unique.map((yr) => {
        const active = yr === selected;
        return (
          <button
            key={yr}
            type="button"
            onClick={() => onSelect(yr)}
            className="tactile font-mono-tech"
            style={{
              minHeight: 38,
              borderRadius: 8,
              padding: "6px 12px",
              background: active ? "rgba(200,172,120,0.16)" : "#101216",
              border: `1px solid ${active ? "#C8AC78" : "rgba(255,255,255,0.08)"}`,
              color: active ? "#C8AC78" : "#A4A6B0",
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {yr}
          </button>
        );
      })}
    </div>
  );
};

const MotoGpReplyPreviewBar: React.FC<{
  target: ChatMessage;
  onCancel: () => void;
  compact?: boolean;
}> = ({ target, onCancel, compact = false }) => {
  const accent = parseHexColor(target.team_color, "#E10600");
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        borderRadius: 8,
        background: "rgba(255,255,255,0.05)",
        borderLeft: `3px solid ${accent}`,
        padding: compact ? "5px 8px" : "7px 10px",
      }}
    >
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="line-clamp-1" style={{ fontSize: compact ? 10.5 : 11, fontWeight: 700, color: accent }}>
          Membalas {target.nickname}
        </div>
        <div className="line-clamp-1" style={{ fontSize: compact ? 11 : 12, color: "#A4A6B0" }}>
          {target.message}
        </div>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="tactile"
        title="Batal balas"
        style={{
          width: 24,
          height: 24,
          borderRadius: 6,
          background: "rgba(255,255,255,0.07)",
          color: "#A4A6B0",
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
        }}
      >
        <X size={13} />
      </button>
    </div>
  );
};

const MotoGpChatRow: React.FC<{
  msg: ChatMessage;
  compact?: boolean;
  onReply?: (msg: ChatMessage) => void;
}> = ({ msg, compact = false, onReply }) => {
  const teamCol = parseHexColor(msg.team_color, "#888A94");
  const replyCol = parseHexColor(msg.reply_to?.team_color, "#E10600");
  const avatarSize = compact ? 24 : 32;
  return (
    <div
      style={{
        display: "flex",
        gap: compact ? 8 : 10,
        padding: compact ? "6px 0" : "10px 0",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        alignItems: "flex-start",
      }}
    >
      <div
        style={{
          width: avatarSize,
          height: avatarSize,
          borderRadius: "50%",
          background: `${teamCol}3D`,
          overflow: "hidden",
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
        }}
      >
        {msg.avatar_url ? (
          <img
            src={proxyMediaUrl(msg.avatar_url)}
            alt={msg.nickname}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <span className="font-mono-tech" style={{ fontSize: compact ? 10 : 12, fontWeight: 700, color: "#F4F4F5" }}>
            {(msg.nickname || "?").slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
            <span
              style={{
                fontSize: compact ? 11.5 : 12.5,
                fontWeight: 600,
                color: msg.is_admin ? "#FF241E" : msg.is_premium ? "#C8AC78" : "#F4F4F5",
              }}
            >
              {msg.nickname}
            </span>
            {msg.is_admin && <ShieldCheck size={12} color="#FF241E" />}
            {msg.is_premium && <Crown size={12} color="#C8AC78" />}
            {msg.team_short && (
              <span className="font-mono-tech" style={{ fontSize: 9.5, fontWeight: 700, color: teamCol }}>
                {msg.team_short}
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            {!compact && msg.time_wib && (
              <span className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
                {msg.time_wib}
              </span>
            )}
            {onReply && (
              <button
                type="button"
                onClick={() => onReply(msg)}
                className="tactile"
                title="Balas pesan"
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  background: "rgba(255,255,255,0.05)",
                  color: "#A4A6B0",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <CornerUpLeft size={12} />
              </button>
            )}
          </div>
        </div>
        {msg.reply_to && (
          <div
            style={{
              borderRadius: 6,
              background: "rgba(255,255,255,0.045)",
              borderLeft: `3px solid ${replyCol}`,
              padding: "4px 8px",
              marginBottom: 2,
            }}
          >
            <div className="line-clamp-1" style={{ fontSize: compact ? 10 : 10.5, fontWeight: 700, color: replyCol }}>
              {msg.reply_to.nickname}
            </div>
            <div className="line-clamp-1" style={{ fontSize: compact ? 10.5 : 11.5, color: "#A4A6B0" }}>
              {msg.reply_to.message}
            </div>
          </div>
        )}
        <div style={{ fontSize: compact ? 12 : 13.5, color: "#F4F4F5", wordBreak: "break-word" }}>
          {msg.message}
        </div>
      </div>
    </div>
  );
};

const TimingAndCircuitTab: React.FC<{
  data: MotoGpLiveTimingResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}> = ({ data, loading, error, onRetry }) => {
  if (loading && !data) {
    return <StateFeedbackBox loading loadingLabel="Memuat Live Timing MotoGP..." />;
  }
  if (error && !data) {
    return <StateFeedbackBox error={error} onRetry={onRetry} />;
  }
  if (!data) {
    return (
      <StateFeedbackBox
        empty
        emptyTitle="Belum ada data sesi aktif"
        emptyDetail="Tekan Segarkan untuk memeriksa feed live timing MotoGP."
        onRetry={onRetry}
      />
    );
  }

  const rows = data.rows || [];
  const circuit: MotoGpCircuitInfo = data.circuit || {};
  const track: MotoGpTrackGeometry = data.track || {};
  const hasSectors = rows.some((r) => r.sectors && Object.keys(r.sectors).length > 0);

  const exportTimingCsv = () => {
    const lines = [
      "pos,number,rider,team,bike,gap_first,gap_prev,last_lap,best_lap,laps,pit,tyre,sectors",
      ...rows.map((r: MotoGpTimingRow) => {
        const sec = Object.entries(r.sectors || {})
          .map(([k, v]) => `${k}=${v}`)
          .join("|");
        return [
          r.pos,
          r.number || "",
          r.short || r.name || "",
          r.team || "",
          r.bike || "",
          r.gap_first || "",
          r.gap_prev || "",
          r.last_lap_time || "",
          r.lap_time || "",
          r.num_lap || 0,
          r.on_pit ? "PIT" : "",
          r.tyre || "",
          sec,
        ]
          .map(csvEscape)
          .join(",");
      }),
    ];
    downloadCsvFile("motogp_live_timing.csv", lines.join("\n"));
  };

  const ridersXy: any[] = Array.isArray((data as any).riders_xy)
    ? (data as any).riders_xy
    : [];
  const pts = (track.points && track.points.length >= 12 ? track.points : []).map((p) => [
    (p[0] || 0) * 360,
    (p[1] || 0) * 200,
  ]);
  const svgPath = pts.length >= 3
    ? `M ${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" L ")} Z`
    : "";
  const sectorIdx = track.sector_indices && track.sector_indices.length >= 3
    ? track.sector_indices
    : pts.length >= 3
      ? [0, Math.floor(pts.length / 3), Math.floor((pts.length * 2) / 3)]
      : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Real OSM Circuit Geometry + Gap-Projected Riders */}
      <div
        style={{
          borderRadius: 12,
          background: "#101216",
          border: "1px solid rgba(255,255,255,0.08)",
          padding: 14,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
              Track Map MotoGP
            </span>
            {track.real_osm && (
              <span
                className="font-mono-tech"
                style={{
                  fontSize: 9,
                  fontWeight: 700,
                  borderRadius: 4,
                  padding: "2px 6px",
                  background: "rgba(34,197,94,0.16)",
                  color: "#22C55E",
                }}
              >
                OSM REAL
              </span>
            )}
          </div>
          <span className="font-mono-tech" style={{ fontSize: 11.5, color: "#A4A6B0" }}>
            {circuit.name || "Sirkuit MotoGP"}
          </span>
        </div>

        {svgPath && (
          <div
            style={{
              borderRadius: 10,
              background: "#0B0C10",
              border: "1px solid rgba(255,255,255,0.08)",
              padding: 10,
              display: "flex",
              justifyContent: "center",
            }}
          >
            <svg viewBox="0 0 360 200" style={{ width: "100%", maxWidth: 460, height: 195 }}>
              <path d={svgPath} fill="none" stroke="#282B34" strokeWidth={13} strokeLinejoin="round" />
              <path
                d={svgPath}
                fill="none"
                stroke="#E10600"
                strokeWidth={2.5}
                strokeLinejoin="round"
                opacity={0.75}
              />
              {sectorIdx.map((idx, i) => {
                const pt = pts[idx % pts.length];
                return pt ? (
                  <circle key={i} cx={pt[0]} cy={pt[1]} r={3.5} fill="#EAB308" stroke="#000" strokeWidth={1.5} />
                ) : null;
              })}
              {ridersXy.slice(0, 24).map((rp, idx) => {
                const rx = (rp.x || 0) * 360;
                const ry = (rp.y || 0) * 200;
                const col = parseHexColor(rp.color, "#E10600");
                const isTop = (rp.pos || idx + 1) <= 5;
                return (
                  <g key={`rpin_${rp.number || idx}`}>
                    <circle
                      cx={rx}
                      cy={ry}
                      r={isTop ? 6.5 : 4.5}
                      fill={col}
                      stroke="#0B0C10"
                      strokeWidth={1.5}
                    />
                    {isTop && (
                      <text
                        x={rx}
                        y={ry - 9}
                        textAnchor="middle"
                        fill="#F4F4F5"
                        fontSize={8.5}
                        fontWeight={700}
                        fontFamily="monospace"
                      >
                        {rp.short || rp.number}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          <SpecBox label="PANJANG" value={circuit.length_meters ? `${circuit.length_meters} m` : "-"} />
          <SpecBox
            label="TIKUNGAN"
            value={
              circuit.left_corners || circuit.right_corners
                ? `L${circuit.left_corners || 0} / R${circuit.right_corners || 0}`
                : "-"
            }
          />
          <SpecBox label="NEGARA" value={circuit.iso_code || circuit.country || "-"} />
        </div>
        <div style={{ fontSize: 11, color: "#888A94" }}>
          {track.real_osm
            ? "Geometri lintasan asli OpenStreetMap (MotoGPZero) dengan proyeksi posisi pembalap dari gap live timing."
            : "Skema lintasan 2D dari MotoGP PulseLive."}
        </div>
      </div>

      {/* Live Timing Tower */}
      <div
        style={{
          borderRadius: 12,
          background: "#101216",
          border: "1px solid rgba(255,255,255,0.08)",
          padding: 14,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
              Live Timing Tower
            </div>
            <div className="font-mono-tech" style={{ fontSize: 10.5, color: "#888A94" }}>
              {rows.length} pembalap · auto-refresh 3 detik
            </div>
          </div>
          {rows.length > 0 && (
            <GlassSecondaryButton text="Export CSV" icon={<Download size={14} />} onClick={exportTimingCsv} />
          )}
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr className="font-mono-tech" style={{ color: "#888A94", fontSize: 10.5, textAlign: "left" }}>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>POS</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>#</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>RIDER / TEAM</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>BIKE</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>GAP 1ST</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>GAP PREV</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>LAST</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>BEST</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>LAP</th>
                <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>TYRE/PIT</th>
                {hasSectors && (
                  <th style={{ padding: "6px 8px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>SECTORS</th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={`${r.pos}_${r.number}_${idx}`} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                  <td className="font-mono-tech" style={{ padding: "8px", fontWeight: 700, color: "#F4F4F5" }}>
                    <span
                      style={{
                        display: "inline-block",
                        width: 3,
                        height: 14,
                        background: parseHexColor(r.color, "#E10600"),
                        marginRight: 6,
                        verticalAlign: "middle",
                      }}
                    />
                    {r.pos > 0 ? r.pos : "-"}
                  </td>
                  <td className="font-mono-tech" style={{ padding: "8px", color: "#A4A6B0" }}>
                    {r.number || "-"}
                  </td>
                  <td style={{ padding: "8px" }}>
                    <div style={{ fontWeight: 600, color: "#F4F4F5" }}>{r.short || r.name}</div>
                    {r.team && <div style={{ fontSize: 11, color: "#888A94" }}>{r.team}</div>}
                  </td>
                  <td style={{ padding: "8px", color: "#A4A6B0" }}>{r.bike || "-"}</td>
                  <td className="font-mono-tech" style={{ padding: "8px", color: idx === 0 ? "#22C55E" : "#EAB308" }}>
                    {r.gap_first || "-"}
                  </td>
                  <td className="font-mono-tech" style={{ padding: "8px", color: "#A4A6B0" }}>
                    {r.gap_prev || "-"}
                  </td>
                  <td className="font-mono-tech" style={{ padding: "8px", color: "#F4F4F5" }}>
                    {r.last_lap_time || "-"}
                  </td>
                  <td className="font-mono-tech" style={{ padding: "8px", color: "#C8AC78" }}>
                    {r.lap_time || "-"}
                  </td>
                  <td className="font-mono-tech" style={{ padding: "8px", color: "#A4A6B0" }}>
                    {r.num_lap || 0}
                  </td>
                  <td style={{ padding: "8px" }}>
                    <span
                      className="font-mono-tech"
                      style={{
                        borderRadius: 4,
                        padding: "2px 6px",
                        fontSize: 10,
                        fontWeight: 700,
                        background: r.on_pit ? "rgba(225,6,0,0.18)" : "#17191F",
                        color: r.on_pit ? "#FF241E" : "#A4A6B0",
                      }}
                    >
                      {r.on_pit ? "PIT" : r.tyre || r.status || "-"}
                    </span>
                  </td>
                  {hasSectors && (
                    <td style={{ padding: "8px", whiteSpace: "nowrap" }}>
                      {Object.values(r.sectors || {}).map((v, si) => (
                        <span
                          key={si}
                          className="font-mono-tech"
                          style={{
                            display: "inline-block",
                            marginRight: 4,
                            borderRadius: 4,
                            padding: "2px 5px",
                            fontSize: 10,
                            background: "#1A291C",
                            color: "#9FE89F",
                          }}
                        >
                          {v}
                        </span>
                      ))}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const SpecBox: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ borderRadius: 8, background: "#0B0C10", padding: "8px 10px" }}>
    <div className="font-mono-tech" style={{ fontSize: 9.5, color: "#888A94" }}>
      {label}
    </div>
    <div className="font-mono-tech" style={{ fontSize: 13, fontWeight: 700, color: "#F4F4F5" }}>
      {value}
    </div>
  </div>
);

const StandingsTab: React.FC<{
  data: MotoGpStandingsResponse | null;
  selectedCategory: string;
  loading: boolean;
  error: string | null;
  onSelectCategory: (cat: string) => void;
  onSelectSeason: (yr: number) => void;
}> = ({ data, selectedCategory, loading, error, onSelectCategory, onSelectSeason }) => {
  const cats = data?.categories?.length ? data.categories : ["MotoGP", "Moto2", "Moto3"];
  const rows = data?.standings || [];

  const exportCsv = () => {
    const lines = [
      "pos,number,rider,team,bike,points,wins,podiums",
      ...rows.map((r: MotoGpStandingRow) =>
        [r.position, r.number || "", r.rider || "", r.team || "", r.bike || "", r.points, r.wins || 0, r.podiums || 0]
          .map(csvEscape)
          .join(",")
      ),
    ];
    downloadCsvFile(`motogp_standings_${selectedCategory}_${data?.season || ""}.csv`, lines.join("\n"));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {data?.seasons && <SeasonChips seasons={data.seasons} selected={data.season} onSelect={onSelectSeason} />}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {cats.map((c) => {
          const active = c.toLowerCase() === selectedCategory.toLowerCase();
          return (
            <button
              key={c}
              type="button"
              onClick={() => onSelectCategory(c)}
              className="tactile font-display"
              style={{
                minHeight: 38,
                borderRadius: 8,
                padding: "6px 14px",
                background: active ? "#E10600" : "#101216",
                border: `1px solid ${active ? "#FF241E" : "rgba(255,255,255,0.08)"}`,
                color: active ? "#FFF" : "#A4A6B0",
                fontSize: 12.5,
                fontWeight: 700,
              }}
            >
              {c}
            </button>
          );
        })}
      </div>

      {loading && !data ? (
        <StateFeedbackBox loading loadingLabel={`Memuat klasemen ${selectedCategory}...`} />
      ) : error && !data ? (
        <StateFeedbackBox error={error} onRetry={() => onSelectCategory(selectedCategory)} />
      ) : rows.length === 0 ? (
        <StateFeedbackBox empty emptyTitle="Klasemen belum tersedia" emptyDetail="Coba pilih kategori atau musim lain." />
      ) : (
        <div
          style={{
            borderRadius: 12,
            background: "#101216",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="font-display" style={{ fontSize: 16, fontWeight: 700, color: "#F4F4F5" }}>
              Klasemen {data?.category || selectedCategory} ({data?.season})
            </div>
            <GlassSecondaryButton text="Export CSV" icon={<Download size={14} />} onClick={exportCsv} />
          </div>
          {rows.map((r) => (
            <div
              key={`${r.position}_${r.rider}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "8px 0",
                borderTop: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span
                  className="font-mono-tech"
                  style={{ width: 24, fontWeight: 700, color: r.position === 1 ? "#C8AC78" : "#A4A6B0" }}
                >
                  {r.position}
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5, color: "#F4F4F5" }}>{r.rider}</div>
                  <div style={{ fontSize: 11.5, color: "#888A94" }}>
                    {[r.team, r.bike].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="font-mono-tech" style={{ fontWeight: 700, color: "#C8AC78", fontSize: 13 }}>
                  {r.points} PTS
                </div>
                {(r.wins || r.podiums) ? (
                  <div className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
                    W:{r.wins || 0} P:{r.podiums || 0}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const CalendarTab: React.FC<{
  data: MotoGpCalendarResponse | null;
  loading: boolean;
  error: string | null;
  onSelectSeason: (yr: number) => void;
  onRetry: () => void;
}> = ({ data, loading, error, onSelectSeason, onRetry }) => {
  if (loading && !data) return <StateFeedbackBox loading loadingLabel="Memuat kalender MotoGP..." />;
  if (error && !data) return <StateFeedbackBox error={error} onRetry={onRetry} />;
  if (!data) return null;

  const events = data.events || [];
  const exportCsv = () => {
    const lines = [
      "round,event,circuit,country,date_start,date_end,status",
      ...events.map((e: MotoGpCalendarEvent) =>
        [e.round, e.name || e.shortname || "", e.circuit || "", e.country || "", e.date_start || "", e.date_end || "", e.status || ""]
          .map(csvEscape)
          .join(",")
      ),
    ];
    downloadCsvFile(`motogp_calendar_${data.season}.csv`, lines.join("\n"));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {data.seasons && <SeasonChips seasons={data.seasons} selected={data.season} onSelect={onSelectSeason} />}
      {data.next_race && (
        <div
          style={{
            borderRadius: 12,
            background: "#1A0E11",
            border: "1px solid rgba(225,6,0,0.55)",
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <span className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#FF241E" }}>
            NEXT RACE · MUSIM {data.season}
          </span>
          <div className="font-display" style={{ fontSize: 18, fontWeight: 700, color: "#F4F4F5" }}>
            {data.next_race.name || data.next_race.shortname}
          </div>
          <div style={{ fontSize: 13, color: "#A4A6B0" }}>
            {[data.next_race.circuit, data.next_race.country].filter(Boolean).join(" · ")}
          </div>
          <div className="font-mono-tech" style={{ fontSize: 11.5, color: "#C8AC78" }}>
            {data.next_race.date_start}
            {data.next_race.date_end && data.next_race.date_end !== data.next_race.date_start
              ? ` s.d. ${data.next_race.date_end}`
              : ""}
          </div>
        </div>
      )}

      <div
        style={{
          borderRadius: 12,
          background: "#101216",
          border: "1px solid rgba(255,255,255,0.08)",
          padding: 14,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
            Kalender Musim {data.season} ({events.length} seri)
          </div>
          {events.length > 0 && (
            <GlassSecondaryButton text="Export CSV" icon={<Download size={14} />} onClick={exportCsv} />
          )}
        </div>
        {events.map((ev) => (
          <div
            key={ev.id || `${ev.round}_${ev.name}`}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "8px 0",
              borderTop: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className="font-mono-tech" style={{ width: 28, color: "#888A94", fontWeight: 700 }}>
                R{ev.round}
              </span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5, color: "#F4F4F5" }}>{ev.name || ev.shortname}</div>
                <div style={{ fontSize: 11.5, color: "#888A94" }}>
                  {[ev.circuit, ev.country].filter(Boolean).join(" · ")}
                </div>
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="font-mono-tech" style={{ fontSize: 11, color: "#A4A6B0" }}>
                {ev.date_start || "-"}
              </div>
              {ev.status && (
                <div
                  className="font-mono-tech"
                  style={{
                    fontSize: 9.5,
                    fontWeight: 700,
                    color: ev.status.toUpperCase() === "FINISHED" ? "#888A94" : "#22C55E",
                  }}
                >
                  {ev.status}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const ResultsTab: React.FC<{
  data: MotoGpResultsResponse | null;
  loading: boolean;
  error: string | null;
  onSelectSeason: (yr: number) => void;
  onSelectEvent: (evId: string) => void;
  onSelectSession: (evId: string, sessId: string) => void;
  onRetry: () => void;
}> = ({ data, loading, error, onSelectSeason, onSelectEvent, onSelectSession, onRetry }) => {
  if (loading && !data) return <StateFeedbackBox loading loadingLabel="Memuat arsip hasil MotoGP..." />;
  if (error && !data) return <StateFeedbackBox error={error} onRetry={onRetry} />;
  if (!data) return null;

  const rows = data.classification || [];
  const exportCsv = () => {
    const lines = [
      "pos,number,rider,team,time,gap,points",
      ...rows.map((r: MotoGpClassificationRow) =>
        [r.position, r.number || "", r.rider || "", r.team || "", r.time || "", r.gap || "", r.points || 0]
          .map(csvEscape)
          .join(",")
      ),
    ];
    downloadCsvFile(`motogp_classification_${data.season}.csv`, lines.join("\n"));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {data.seasons && <SeasonChips seasons={data.seasons} selected={data.season} onSelect={onSelectSeason} />}

      {(data.events || []).length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(data.events || []).map((ev) => {
            const active = ev.id === data.selected_event;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent(ev.id)}
                className="tactile"
                style={{
                  minHeight: 36,
                  borderRadius: 8,
                  padding: "6px 11px",
                  background: active ? "#E10600" : "#101216",
                  border: `1px solid ${active ? "#FF241E" : "rgba(255,255,255,0.08)"}`,
                  color: active ? "#FFF" : "#A4A6B0",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                R{ev.round} {ev.shortname || ev.name}
              </button>
            );
          })}
        </div>
      )}

      {(data.sessions || []).length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(data.sessions || []).map((sess) => {
            const active = sess.id === data.selected_session;
            return (
              <button
                key={sess.id}
                type="button"
                onClick={() => onSelectSession(data.selected_event || "", sess.id)}
                className="tactile font-mono-tech"
                style={{
                  minHeight: 36,
                  borderRadius: 8,
                  padding: "6px 11px",
                  background: active ? "rgba(200,172,120,0.16)" : "#101216",
                  border: `1px solid ${active ? "#C8AC78" : "rgba(255,255,255,0.08)"}`,
                  color: active ? "#C8AC78" : "#A4A6B0",
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {sess.category} · {sess.shortname || sess.name}
              </button>
            );
          })}
        </div>
      )}

      {rows.length > 0 && (
        <div
          style={{
            borderRadius: 12,
            background: "#101216",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
              Klasifikasi ({rows.length} pembalap)
            </div>
            <GlassSecondaryButton text="Export CSV" icon={<Download size={14} />} onClick={exportCsv} />
          </div>
          {rows.map((r, idx) => (
            <div
              key={`${r.position}_${r.rider}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "7px 0",
                borderTop: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span
                  className="font-mono-tech"
                  style={{ width: 24, fontWeight: 700, color: r.position === 1 ? "#C8AC78" : "#F4F4F5" }}
                >
                  {r.position}
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5, color: "#F4F4F5" }}>{r.rider}</div>
                  {r.team && <div style={{ fontSize: 11.5, color: "#888A94" }}>{r.team}</div>}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="font-mono-tech" style={{ fontSize: 11.5, color: idx === 0 ? "#22C55E" : "#EAB308" }}>
                  {r.gap || r.time || "-"}
                </div>
                {(r.points || 0) > 0 && (
                  <div className="font-mono-tech" style={{ fontSize: 10, color: "#C8AC78" }}>
                    +{r.points} pts
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
