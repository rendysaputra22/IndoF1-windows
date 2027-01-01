import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  CornerUpLeft,
  Crown,
  RefreshCw,
  Send,
  ShieldCheck,
  Smile,
  Video,
  VolumeX,
  X,
} from "lucide-react";
import { proxyMediaUrl } from "../lib/api";
import {
  AutoBroadcastResponse,
  ChatMessage,
  ChatStickerPack,
  LiveStreamChoice,
  ResolvedLiveStream,
  ScheduleResponse,
  TeamRadioItem,
  TrackingSessionResponse,
  TrackingWindowResponse,
  UserProfile,
  parseHexColor,
} from "../lib/types";
import { HlsVideoPlayer } from "../components/HlsVideoPlayer";
import {
  GlassSecondaryButton,
  GlassSegmentTabBar,
  ModalSheet,
  PrimaryActionButton,
  StateFeedbackBox,
} from "../components/LiquidGlass";
import {
  CircuitTelemetryCanvas,
  TeamRadioListCard,
  TimingTowerList,
} from "../components/TelemetryMap";
import { F1PitWallPanel } from "../components/F1PitWallPanel";
import { VipHudBadgeButton, VipLiveTrackingOverlay } from "../components/VipLiveTrackingOverlay";

interface LiveScreenProps {
  user: UserProfile | null;
  autoData: AutoBroadcastResponse | null;
  autoLoading: boolean;
  autoError: string | null;
  schedule: ScheduleResponse | null;
  liveStreamChoice: LiveStreamChoice;
  resolvedStream: ResolvedLiveStream;
  viewerCount: number;
  chatMessages: ChatMessage[];
  chatSending: boolean;
  chatStickerPacks?: ChatStickerPack[];
  chatCooldownSec?: number;
  trackingSession: TrackingSessionResponse | null;
  trackingWindow: TrackingWindowResponse | null;
  trackingLoading: boolean;
  radioTranscripts: Record<string, [string, string]>;
  isPageActive: boolean;
  isFullscreen: boolean;
  isMiniOverlay: boolean;
  simulcastSyncTargetProvider: () => number | null;
  onToggleFullscreen: () => void;
  onRequestMiniOverlay: () => void;
  onExitMiniOverlay: (pause?: boolean) => void;
  onSelectSource: (choice: LiveStreamChoice) => void;
  onRefreshBroadcast: () => void;
  onSendChat: (text: string, replyToId?: number, stickerId?: string) => void;
  onMuteUser?: (userId: number, durationMinutes: number, reason: string) => void;
  onRequireLogin: () => void;
  onOpenReplays: () => void;
  onPlaybackPosition: (sec: number) => void;
  onTranscribeRadio: (item: TeamRadioItem) => void;
  onToast: (msg: string) => void;
}

export const LiveScreen: React.FC<LiveScreenProps> = ({
  user,
  autoData,
  autoLoading,
  autoError,
  schedule,
  liveStreamChoice,
  resolvedStream,
  viewerCount,
  chatMessages,
  chatSending,
  chatStickerPacks = [],
  chatCooldownSec = 0,
  trackingSession,
  trackingWindow,
  trackingLoading,
  radioTranscripts,
  isPageActive,
  isFullscreen,
  isMiniOverlay,
  simulcastSyncTargetProvider,
  onToggleFullscreen,
  onRequestMiniOverlay,
  onExitMiniOverlay,
  onSelectSource,
  onRefreshBroadcast,
  onSendChat,
  onMuteUser,
  onRequireLogin,
  onOpenReplays,
  onPlaybackPosition,
  onTranscribeRadio,
  onToast,
}) => {
  const [subTab, setSubTab] = useState(0);
  const [landscapeSidebarOpen, setLandscapeSidebarOpen] = useState(true);
  const [landscapeSidebarTab, setLandscapeSidebarTab] = useState(0);
  const [showOnboardComingSoon, setShowOnboardComingSoon] = useState(false);
  const [showVipHud, setShowVipHud] = useState(false);
  const [syncAdjustSec, setSyncAdjustSec] = useState(0);
  const [chatDraft, setChatDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [stickerPackIdx, setStickerPackIdx] = useState(0);
  const [playbackPos, setPlaybackPos] = useState(0);
  const [playingRadioKey, setPlayingRadioKey] = useState<string | null>(null);
  const [incomingRadioAlert, setIncomingRadioAlert] = useState<TeamRadioItem | null>(null);
  const isVipUser = Boolean(user?.is_premium || user?.is_admin);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const radioAudioRef = useRef<HTMLAudioElement | null>(null);
  const seenRadioKeysRef = useRef<Set<string>>(new Set());
  const baselineSeededRef = useRef(false);
  const lastSessionKeyRef = useRef<string>("");

  const f1tvInfo = autoData?.f1tv;
  const isLiveStream = resolvedStream.isLive;
  const isSimulcast = resolvedStream.isSimulcast;
  const isF1TvActive = resolvedStream.isF1Tv;
  const isDirectLiveOnline = autoData?.mode === "live" && autoData.live?.online === true;
  const effectiveUrl = resolvedStream.url;
  const effectiveTitle = resolvedStream.title;

  useEffect(() => {
    const sk = trackingSession?.session_key || "";
    if (sk !== lastSessionKeyRef.current) {
      lastSessionKeyRef.current = sk;
      seenRadioKeysRef.current = new Set();
      baselineSeededRef.current = false;
    }
  }, [trackingSession?.session_key]);

  useEffect(() => {
    return () => {
      if (radioAudioRef.current) {
        radioAudioRef.current.pause();
        radioAudioRef.current = null;
      }
    };
  }, []);

  const playRadioBeepSound = () => {
    try {
      const beep = new Audio("/audio/f1_radio_beep.mp3");
      beep.volume = 0.85;
      beep.play().catch(() => {});
    } catch {
      // ignore audio block
    }
  };

  const playRadioClip = (item: TeamRadioItem) => {
    if (!item.url) return;
    if (radioAudioRef.current) {
      radioAudioRef.current.pause();
      radioAudioRef.current = null;
    }
    setPlayingRadioKey(item.key);
    const audio = new Audio(proxyMediaUrl(item.url));
    radioAudioRef.current = audio;
    audio.onended = () => setPlayingRadioKey(null);
    audio.onerror = () => setPlayingRadioKey(null);
    audio.play().catch(() => setPlayingRadioKey(null));
  };

  const liveVideoPosProvider = () => {
    const pSec = videoElRef.current?.currentTime || 0;
    if (pSec > 0.5) return pSec;
    return simulcastSyncTargetProvider() ?? autoData?.simulcast?.position_seconds ?? 0;
  };

  const effectiveTrackPosSec =
    playbackPos > 0.5
      ? playbackPos
      : simulcastSyncTargetProvider() ?? autoData?.simulcast?.position_seconds ?? 0;

  const introSec =
    trackingSession?.saved_intro_seconds ?? trackingSession?.auto_intro_seconds ?? 0;
  const currentTrackOffsetSec = Math.max(0, effectiveTrackPosSec - introSec);
  const allSessionRadios = trackingSession?.team_radio || [];

  const syncedRadios = useMemo(() => {
    const isRawLive = isDirectLiveOnline || (isF1TvActive && autoData?.f1tv?.is_race_day === true);
    if (isRawLive) return [...allSessionRadios].reverse();
    const filtered = allSessionRadios
      .filter((r) => (r.offset ?? 0) <= currentTrackOffsetSec + 1.0)
      .reverse();
    return filtered.length > 0 ? filtered : allSessionRadios.slice(0, 15);
  }, [allSessionRadios, currentTrackOffsetSec, isDirectLiveOnline, isF1TvActive, autoData]);

  // Real-time F1 radio beep alert
  useEffect(() => {
    if (!isPageActive || allSessionRadios.length === 0) return;
    const isRawLive = isDirectLiveOnline || (isF1TvActive && autoData?.f1tv?.is_race_day === true);
    const eligible = isRawLive
      ? allSessionRadios
      : allSessionRadios.filter((r) => (r.offset ?? 0) <= currentTrackOffsetSec + 0.6);

    if (!baselineSeededRef.current) {
      eligible.forEach((r) => seenRadioKeysRef.current.add(r.key));
      baselineSeededRef.current = true;
      return;
    }
    const newlyArrived = [...eligible].reverse().find((r) => !seenRadioKeysRef.current.has(r.key));
    if (newlyArrived) {
      eligible.forEach((r) => seenRadioKeysRef.current.add(r.key));
      playRadioBeepSound();
      setIncomingRadioAlert(newlyArrived);
    }
  }, [isPageActive, allSessionRadios, currentTrackOffsetSec, isDirectLiveOnline, isF1TvActive, autoData]);

  useEffect(() => {
    if (!incomingRadioAlert) return;
    const t = window.setTimeout(() => setIncomingRadioAlert(null), 4200);
    return () => window.clearTimeout(t);
  }, [incomingRadioAlert?.key]);

  const statusText =
    isF1TvActive && resolvedStream.isRaceDay
      ? "RACE DAY · F1 TV LIVE"
      : isF1TvActive
        ? "F1 TV · US FEED"
        : isDirectLiveOnline
          ? "LIVE BROADCAST"
          : resolvedStream.activeReplay
            ? "REPLAY SIMULCAST"
            : "OFFLINE";

  const statusDotColor =
    (isF1TvActive && resolvedStream.isRaceDay) || isDirectLiveOnline
      ? "#E10600"
      : isF1TvActive
        ? "#22C55E"
        : resolvedStream.activeReplay
          ? "#C8AC78"
          : "#888A94";

  const needsLoginForStream =
    !user && (effectiveUrl.includes("/api/f1tv/") || effectiveUrl.includes("/proxy?"));

  const handleSendChat = () => {
    if (!user) {
      onRequireLogin();
      return;
    }
    if (chatCooldownSec > 0) return;
    if (chatDraft.trim()) {
      onSendChat(chatDraft, replyTarget?.id, undefined);
      setChatDraft("");
      setReplyTarget(null);
    }
  };

  // Floating Mini Overlay Window Mode (matches Android OverlayStreamManager)
  if (isMiniOverlay) {
    return (
      <div style={{ width: "100vw", height: "100vh", background: "#000" }}>
        <HlsVideoPlayer
          streamUrl={effectiveUrl}
          title={effectiveTitle}
          isLive={isLiveStream}
          isSimulcast={isSimulcast}
          isFullscreen={false}
          isMiniOverlay
          externalVolumeScale={playingRadioKey ? 0.16 : 1}
          onExitMiniOverlay={onExitMiniOverlay}
          onToggleFullscreen={onToggleFullscreen}
          onPositionSeconds={(pos) => {
            setPlaybackPos(pos);
            onPlaybackPosition(pos);
          }}
          onRetry={onRefreshBroadcast}
          seekInitialSeconds={isSimulcast ? simulcastSyncTargetProvider() : null}
          simulcastSyncTargetProvider={isSimulcast ? simulcastSyncTargetProvider : undefined}
          videoRefExternal={videoElRef}
        />
      </div>
    );
  }

  // Landscape Fullscreen Mode with Collapsible Right Sidebar (304px)
  if (isFullscreen) {
    return (
      <div style={{ display: "flex", width: "100vw", height: "100vh", background: "#000" }}>
        <div style={{ flex: 1, height: "100%", minWidth: 0 }}>
          <HlsVideoPlayer
            streamUrl={effectiveUrl}
            title={effectiveTitle}
            isLive={isLiveStream}
            isSimulcast={isSimulcast}
            isFullscreen
            showQualitySelector={true}
            showSidebarToggle
            sidebarOpen={landscapeSidebarOpen}
            externalVolumeScale={playingRadioKey ? 0.16 : 1}
            onToggleSidebar={() => setLandscapeSidebarOpen((s) => !s)}
            onRequestMiniOverlay={onRequestMiniOverlay}
            onToggleFullscreen={onToggleFullscreen}
            onPositionSeconds={(pos) => {
              setPlaybackPos(pos);
              onPlaybackPosition(pos);
            }}
            onRetry={onRefreshBroadcast}
            seekInitialSeconds={isSimulcast ? simulcastSyncTargetProvider() : null}
            simulcastSyncTargetProvider={isSimulcast ? simulcastSyncTargetProvider : undefined}
            videoRefExternal={videoElRef}
            extraHudControls={
              <VipHudBadgeButton active={showVipHud} onClick={() => setShowVipHud((v) => !v)} />
            }
            overlayChildren={
              <VipLiveTrackingOverlay
                visible={showVipHud}
                isVip={isVipUser}
                session={trackingSession}
                windowData={trackingWindow}
                playbackOffsetSec={effectiveTrackPosSec}
                liveVideoSecProvider={liveVideoPosProvider}
                syncAdjustSec={syncAdjustSec}
                onSyncAdjustChange={setSyncAdjustSec}
                onClose={() => setShowVipHud(false)}
              />
            }
          />
        </div>

        {landscapeSidebarOpen && (
          <div
            style={{
              width: 304,
              height: "100%",
              background: "#0C0D11",
              borderLeft: "1px solid rgba(255,255,255,0.08)",
              padding: 10,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {["Chat", "Radar", "Radio"].map((lbl, idx) => {
                const active = landscapeSidebarTab === idx;
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setLandscapeSidebarTab(idx)}
                    className="tactile"
                    style={{
                      flex: 1,
                      borderRadius: 8,
                      padding: "7px 0",
                      background: active ? "#E10600" : "#101216",
                      color: active ? "#FFFFFF" : "#A4A6B0",
                      fontSize: 11.5,
                      fontWeight: active ? 700 : 500,
                    }}
                  >
                    {lbl}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setLandscapeSidebarOpen(false)}
                className="tactile"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "#101216",
                  display: "grid",
                  placeItems: "center",
                  color: "#A4A6B0",
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />

            {landscapeSidebarTab === 0 ? (
              <>
                <div
                  className="scroll-area"
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column-reverse",
                    gap: 4,
                  }}
                >
                  {chatMessages.length === 0 ? (
                    <div style={{ fontSize: 12, color: "#888A94", padding: 8 }}>
                      Belum ada pesan di Live Chat.
                    </div>
                  ) : (
                    [...chatMessages].reverse().map((msg) => (
                      <React.Fragment key={msg.id}>
                        <ChatBubbleRow msg={msg} compact onReply={setReplyTarget} />
                        <div style={{ height: 1, background: "rgba(255,255,255,0.05)" }} />
                      </React.Fragment>
                    ))
                  )}
                </div>

                {replyTarget && (
                  <ReplyPreviewBar target={replyTarget} onCancel={() => setReplyTarget(null)} compact />
                )}

                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input
                    className="indof1-input"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value.slice(0, 280))}
                    onKeyDown={(e) => e.key === "Enter" && handleSendChat()}
                    placeholder={user ? "Ketik pesan..." : "Masuk untuk chat"}
                    style={{ padding: "9px 11px", fontSize: 12 }}
                  />
                  <button
                    type="button"
                    disabled={chatSending}
                    onClick={handleSendChat}
                    className="tactile"
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 8,
                      background: "#E10600",
                      color: "#fff",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Send size={16} />
                  </button>
                </div>
              </>
            ) : landscapeSidebarTab === 1 ? (
              <div className="scroll-area" style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                {!trackingSession || !trackingSession.available ? (
                  <div style={{ fontSize: 12, color: "#888A94", padding: 8 }}>
                    Track Radar belum aktif untuk sesi ini.
                  </div>
                ) : (
                  <>
                    <CircuitTelemetryCanvas
                      session={trackingSession}
                      windowData={trackingWindow}
                      playbackOffsetSec={effectiveTrackPosSec}
                      liveVideoSecProvider={liveVideoPosProvider}
                      compact
                    />
                    <TimingTowerList leaderboard={trackingWindow?.leaderboard || []} compact />
                  </>
                )}
              </div>
            ) : (
              <div className="scroll-area" style={{ flex: 1 }}>
                <TeamRadioListCard
                  radios={syncedRadios}
                  transcripts={radioTranscripts}
                  playingKey={playingRadioKey}
                  onPlayAudio={playRadioClip}
                  onTranscribe={onTranscribeRadio}
                  compact
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Portrait / Normal Desktop Mode
  const leader = trackingWindow?.leaderboard?.[0];
  const f1tvAvailable = f1tvInfo?.available === true;
  const f1tvBadgeText = resolvedStream.isRaceDay
    ? "RACE DAY"
    : f1tvInfo?.configured && !f1tvInfo?.online
      ? "OFFLINE"
      : f1tvAvailable
        ? "US"
        : "OFFLINE";
  const f1tvBadgeColor = resolvedStream.isRaceDay
    ? "#E10600"
    : f1tvAvailable
      ? "#22C55E"
      : "#888A94";

  return (
    <div className="desktop-live-split">
      {/* Left Column: Video Player + Broadcast Meta + Source Switcher */}
      <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
      {/* 1. Video Player Area */}
      {needsLoginForStream ? (
        <div
          className="editorial-panel"
          style={{
            padding: 20,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 10,
            textAlign: "center",
          }}
        >
          <div className="font-display" style={{ fontWeight: 700, fontSize: 17, color: "#F4F4F5" }}>
            Masuk untuk Memutar Siaran
          </div>
          <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>
            Akses stream F1 TV relay dan proxy memerlukan akun INDOF1 aktif.
          </div>
          <PrimaryActionButton text="Masuk / Daftar" fullWidth onClick={onRequireLogin} />
        </div>
      ) : autoError && !effectiveUrl ? (
        <StateFeedbackBox error={autoError} onRetry={onRefreshBroadcast} />
      ) : autoLoading && !effectiveUrl ? (
        <StateFeedbackBox loading loadingLabel="Memeriksa status siaran..." />
      ) : !effectiveUrl ? (
        <div
          className="editorial-panel"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#888A94" }} />
            <span
              className="font-mono-tech"
              style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: "1px", color: "#A4A6B0" }}
            >
              TIDAK ADA SESI AKTIF
            </span>
          </div>
          <div className="font-display" style={{ fontWeight: 700, fontSize: 19, color: "#F4F4F5" }}>
            {schedule?.next_event?.name || "Siaran Sedang Standby"}
          </div>
          <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>
            {schedule?.next_event
              ? `Jadwal berikutnya: ${schedule.next_event.target_wib || schedule.next_event.date} · ${schedule.next_event.circuit || ""}`
              : "Siaran langsung aktif otomatis menjelang sesi Practice, Qualifying, Sprint, dan Race."}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <PrimaryActionButton
              text="Buka Replays"
              editorialWhite
              onClick={onOpenReplays}
              style={{ flex: 1 }}
            />
            <GlassSecondaryButton
              text="Cek Ulang"
              icon={<RefreshCw size={14} />}
              onClick={onRefreshBroadcast}
            />
          </div>
        </div>
      ) : !isPageActive ? (
        <div
          style={{
            height: 210,
            borderRadius: 12,
            background: "#0A0B0E",
            border: "1px solid rgba(255,255,255,0.08)",
            display: "grid",
            placeItems: "center",
            padding: 20,
          }}
        >
          <span className="font-display line-clamp-1" style={{ fontSize: 15, fontWeight: 600, color: "#A4A6B0" }}>
            {effectiveTitle}
          </span>
        </div>
      ) : (
        <HlsVideoPlayer
          streamUrl={effectiveUrl}
          title={effectiveTitle}
          isLive={isLiveStream}
          isSimulcast={isSimulcast}
          isFullscreen={false}
          showQualitySelector={true}
          externalVolumeScale={playingRadioKey ? 0.16 : 1}
          onRequestMiniOverlay={onRequestMiniOverlay}
          onToggleFullscreen={onToggleFullscreen}
          onPositionSeconds={(pos) => {
            setPlaybackPos(pos);
            onPlaybackPosition(pos);
          }}
          onRetry={onRefreshBroadcast}
          seekInitialSeconds={isSimulcast ? simulcastSyncTargetProvider() : null}
          simulcastSyncTargetProvider={isSimulcast ? simulcastSyncTargetProvider : undefined}
          videoRefExternal={videoElRef}
          extraHudControls={
            <VipHudBadgeButton active={showVipHud} onClick={() => setShowVipHud((v) => !v)} />
          }
          overlayChildren={
            <VipLiveTrackingOverlay
              visible={showVipHud}
              isVip={isVipUser}
              session={trackingSession}
              windowData={trackingWindow}
              playbackOffsetSec={effectiveTrackPosSec}
              liveVideoSecProvider={liveVideoPosProvider}
              syncAdjustSec={syncAdjustSec}
              onSyncAdjustChange={setSyncAdjustSec}
              onClose={() => setShowVipHud(false)}
            />
          }
        />
      )}

      {/* 2. Supporting Broadcast Meta */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: statusDotColor }} />
            <span
              className="font-mono-tech"
              style={{
                fontWeight: 700,
                fontSize: 10.5,
                letterSpacing: "1px",
                color: statusDotColor === "#E10600" ? "#FF241E" : "#A4A6B0",
              }}
            >
              {statusText}
            </span>
            {viewerCount > 0 && (
              <span style={{ fontSize: 12, color: "#888A94" }}>· {viewerCount} menonton</span>
            )}
          </div>
          <button
            type="button"
            onClick={onRefreshBroadcast}
            className="tactile"
            title="Muat ulang siaran"
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: "#101216",
              display: "grid",
              placeItems: "center",
              color: "#A4A6B0",
            }}
          >
            <RefreshCw size={17} />
          </button>
        </div>

        <div className="font-display line-clamp-2" style={{ fontWeight: 700, fontSize: 19, color: "#F4F4F5" }}>
          {effectiveTitle}
        </div>
        {resolvedStream.subtitle && (
          <div className="line-clamp-1" style={{ fontSize: 12.5, color: "#A4A6B0" }}>
            {resolvedStream.subtitle}
          </div>
        )}

        {resolvedStream.isRaceDay && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              borderRadius: 8,
              background: "rgba(225,6,0,0.14)",
              border: "1px solid rgba(225,6,0,0.35)",
              padding: "8px 12px",
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#FF241E" }} />
            <span
              className="font-mono-tech line-clamp-1"
              style={{ fontWeight: 600, fontSize: 10.5, letterSpacing: "0.8px", color: "#F4F4F5" }}
            >
              RACE DAY{f1tvInfo?.race?.gp_name ? ` · ${f1tvInfo.race.gp_name}` : ""} · AUTO F1 TV
            </span>
          </div>
        )}

        {incomingRadioAlert && (
          <div
            onClick={() => {
              setSubTab(2);
              if (incomingRadioAlert.url) playRadioClip(incomingRadioAlert);
            }}
            className="tactile animate-fade-in"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              borderRadius: 8,
              background: "#0B0C0F",
              border: `1px solid ${parseHexColor(incomingRadioAlert.color)}A6`,
              padding: "8px 12px",
              cursor: "pointer",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <AudioLines size={16} color={parseHexColor(incomingRadioAlert.color)} />
              <span
                className="font-mono-tech line-clamp-1"
                style={{ fontWeight: 700, fontSize: 11, color: "#F4F4F5" }}
              >
                TEAM RADIO · {incomingRadioAlert.tla || incomingRadioAlert.driver}
              </span>
            </div>
            <span className="font-mono-tech" style={{ fontWeight: 700, fontSize: 9.5, color: "#C8AC78" }}>
              DENGARKAN
            </span>
          </div>
        )}

        {trackingSession?.available && leader && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderRadius: 8,
              background: "#101216",
              padding: "8px 12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 3, height: 14, background: parseHexColor(leader.color) }} />
              <span className="font-mono-tech" style={{ fontWeight: 700, fontSize: 11, color: "#F4F4F5" }}>
                P1 {leader.tla}
              </span>
              <span className="font-mono-tech" style={{ fontSize: 10.5, color: "#A4A6B0" }}>
                Lap {trackingWindow?.current_lap ?? 0}/{trackingSession.total_laps ?? 0}
              </span>
            </div>
            <span className="font-mono-tech" style={{ fontWeight: 600, fontSize: 10, color: "#22C55E" }}>
              {trackingWindow?.flag?.label || "GREEN FLAG"}
            </span>
          </div>
        )}
      </div>

      {/* 3. Dual-Stream Switcher + Onboard Cam Coming Soon */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <DualStreamModeButton
            title={isDirectLiveOnline ? "Stream Race" : "Stream Replay"}
            badge={isDirectLiveOnline ? "LIVE" : "VOE.SX"}
            badgeColor={isDirectLiveOnline ? "#E10600" : "#C8AC78"}
            active={liveStreamChoice === "NORMAL"}
            enabled
            onClick={() => onSelectSource("NORMAL")}
          />
          <DualStreamModeButton
            title="Stream F1 TV"
            badge={f1tvBadgeText}
            badgeColor={f1tvBadgeColor}
            active={liveStreamChoice === "F1TV"}
            enabled={f1tvAvailable}
            onClick={() => onSelectSource("F1TV")}
          />
        </div>

        <button
          type="button"
          onClick={() => setShowOnboardComingSoon(true)}
          className="tactile"
          style={{
            width: "100%",
            minHeight: 46,
            borderRadius: 10,
            background: "#0B0C0F",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: "10px 14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Video size={18} color="#C8AC78" />
            <span style={{ fontWeight: 600, fontSize: 13, color: "#F4F4F5" }}>
              Driver Onboard Cam
            </span>
          </div>
          <span
            className="font-mono-tech"
            style={{
              fontWeight: 700,
              fontSize: 9.5,
              letterSpacing: "0.8px",
              color: "#C8AC78",
              borderRadius: 5,
              background: "rgba(200,172,120,0.10)",
              border: "1px solid rgba(200,172,120,0.24)",
              padding: "3px 8px",
            }}
          >
            COMING SOON
          </span>
        </button>
      </div>
      </div>

      {/* Right Column: Sticky Desktop Pitwall Panel (Live Chat | Track Radar | Team Radio) */}
      <div
        className="editorial-panel"
        style={{
          padding: 12,
          display: "flex",
          flexDirection: "column",
          gap: 12,
          maxHeight: "calc(100vh - 108px)",
          position: "sticky",
          top: 0,
        }}
      >
        <GlassSegmentTabBar
          tabs={["Live Chat", "Track Radar", "Team Radio"]}
          selectedIndex={Math.min(subTab, 2)}
          onSelect={setSubTab}
        />

        {subTab === 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, minHeight: 0, flex: 1 }}>
            <div
              className="scroll-area"
              style={{
                flex: 1,
                minHeight: 300,
                maxHeight: "calc(100vh - 250px)",
                display: "flex",
                flexDirection: "column-reverse",
                gap: 2,
                paddingRight: 2,
              }}
            >
              {chatMessages.length === 0 ? (
                <StateFeedbackBox
                  empty
                  emptyTitle="Live Chat masih sepi"
                  emptyDetail="Mulai obrolan balapan dengan mengirim pesan pertama."
                />
              ) : (
                [...chatMessages].reverse().map((msg) => (
                  <React.Fragment key={msg.id}>
                    <ChatBubbleRow
                      msg={msg}
                      isViewerAdmin={Boolean(user?.is_admin)}
                      onReply={setReplyTarget}
                      onMute={onMuteUser}
                    />
                    <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
                  </React.Fragment>
                ))
              )}
            </div>

            {replyTarget && (
              <ReplyPreviewBar target={replyTarget} onCancel={() => setReplyTarget(null)} />
            )}

            {stickerPickerOpen && chatStickerPacks.length > 0 && (
              <div
                style={{
                  borderRadius: 10,
                  background: "#0B0C0F",
                  border: "1px solid rgba(255,255,255,0.10)",
                  padding: 8,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                  {chatStickerPacks.map((p, idx) => {
                    const sel = idx === Math.min(stickerPackIdx, chatStickerPacks.length - 1);
                    const col = parseHexColor(p.color, "#E10600");
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setStickerPackIdx(idx)}
                        className="tactile font-mono-tech"
                        style={{
                          borderRadius: 6,
                          padding: "4px 8px",
                          fontSize: 10,
                          fontWeight: 700,
                          background: sel ? `${col}33` : "#15171F",
                          border: `1px solid ${sel ? col : "rgba(255,255,255,0.08)"}`,
                          color: sel ? "#FFF" : "#A4A6B0",
                        }}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, maxHeight: 170, overflowY: "auto" }}>
                  {(chatStickerPacks[Math.min(stickerPackIdx, chatStickerPacks.length - 1)]?.items || []).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={chatSending || chatCooldownSec > 0}
                      onClick={() => {
                        if (!user) {
                          onRequireLogin();
                          return;
                        }
                        onSendChat("", replyTarget?.id, st.id);
                        setReplyTarget(null);
                        setStickerPickerOpen(false);
                      }}
                      className="tactile"
                      style={{
                        height: 60,
                        borderRadius: 7,
                        overflow: "hidden",
                        background: "#15171F",
                        border: "1px solid rgba(255,255,255,0.08)",
                        padding: 2,
                      }}
                    >
                      <img src={proxyMediaUrl(st.url)} alt={st.label || "Stiker"} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 5 }} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button
                type="button"
                onClick={() => setStickerPickerOpen((o) => !o)}
                className="tactile"
                title="Stiker F1"
                style={{
                  width: 42,
                  height: 44,
                  borderRadius: 10,
                  background: stickerPickerOpen ? "rgba(200,172,120,0.18)" : "#101216",
                  border: `1px solid ${stickerPickerOpen ? "#C8AC78" : "rgba(255,255,255,0.10)"}`,
                  color: stickerPickerOpen ? "#C8AC78" : "#A4A6B0",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Smile size={18} />
              </button>
              <input
                className="indof1-input"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value.slice(0, 280))}
                onKeyDown={(e) => e.key === "Enter" && handleSendChat()}
                placeholder={!user ? "Masuk untuk ikut Live Chat" : chatCooldownSec > 0 ? `Jeda anti-spam: ${chatCooldownSec} dtk...` : "Tulis pesan di Live Chat..."}
              />
              <button
                type="button"
                disabled={chatSending || chatCooldownSec > 0}
                onClick={handleSendChat}
                className="tactile"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: chatCooldownSec > 0 ? "#242731" : "#E10600",
                  color: "#FFFFFF",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                {chatCooldownSec > 0 ? <span className="font-mono-tech" style={{ fontSize: 11 }}>{chatCooldownSec}s</span> : <Send size={17} />}
              </button>
            </div>
          </div>
        )}

        {subTab === 1 && (
          <div
            className="scroll-area"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              maxHeight: "calc(100vh - 190px)",
              paddingRight: 2,
            }}
          >
            {!trackingSession || !trackingSession.available ? (
              <StateFeedbackBox
                loading={trackingLoading}
                empty={!trackingLoading}
                loadingLabel="Memuat Track Radar & telemetri..."
                emptyTitle="Track Radar belum aktif"
                emptyDetail="Peta posisi pembalap aktif otomatis saat telemetri sesi live tersedia."
                onRetry={onRefreshBroadcast}
              />
            ) : (
              <F1PitWallPanel
                session={trackingSession}
                windowData={trackingWindow}
                playbackOffsetSec={effectiveTrackPosSec}
                liveVideoSecProvider={liveVideoPosProvider}
                compact
              />
            )}
          </div>
        )}

        {subTab === 2 && (
          <div className="scroll-area" style={{ maxHeight: "calc(100vh - 190px)", paddingRight: 2 }}>
            <TeamRadioListCard
              radios={syncedRadios}
              transcripts={radioTranscripts}
              playingKey={playingRadioKey}
              onPlayAudio={playRadioClip}
              onTranscribe={onTranscribeRadio}
              compact
            />
          </div>
        )}

        {subTab === 3 && (
          <div className="scroll-area" style={{ maxHeight: "calc(100vh - 190px)", paddingRight: 2 }}>
            <VipNobarPanel
              user={user}
              sport="f1"
              currentPositionSec={effectiveTrackPosSec}
              onSyncSeek={(sec) => {
                if (videoElRef.current && Number.isFinite(sec)) {
                  videoElRef.current.currentTime = sec;
                }
              }}
              onRequireLogin={onRequireLogin}
              onToast={onToast}
            />
          </div>
        )}
      </div>

      {/* Driver Onboard Cam Coming Soon Modal */}
      <ModalSheet open={showOnboardComingSoon} onClose={() => setShowOnboardComingSoon(false)}>
        <div
          style={{
            padding: "16px 22px 26px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 12,
            textAlign: "center",
          }}
        >
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: "50%",
              background: "rgba(200,172,120,0.10)",
              border: "1px solid rgba(200,172,120,0.24)",
              display: "grid",
              placeItems: "center",
            }}
          >
            <Video size={26} color="#C8AC78" />
          </div>
          <div
            className="font-mono-tech"
            style={{ fontWeight: 700, fontSize: 10.5, letterSpacing: "1.6px", color: "#C8AC78" }}
          >
            COMING SOON
          </div>
          <div className="font-display" style={{ fontWeight: 700, fontSize: 22, color: "#F4F4F5" }}>
            Driver Onboard Cam
          </div>
          <div style={{ fontSize: 13.5, lineHeight: "20px", color: "#A4A6B0" }}>
            Fitur kamera kokpit pembalap langsung untuk memilih sudut pandang tiap mobil Formula 1 sedang disiapkan untuk pembaruan mendatang.
          </div>
          <PrimaryActionButton
            text="Tutup"
            editorialWhite
            fullWidth
            onClick={() => setShowOnboardComingSoon(false)}
          />
        </div>
      </ModalSheet>
    </div>
  );
};

const DualStreamModeButton: React.FC<{
  title: string;
  badge: string;
  badgeColor: string;
  active: boolean;
  enabled: boolean;
  onClick: () => void;
}> = ({ title, badge, badgeColor, active, enabled, onClick }) => (
  <button
    type="button"
    disabled={!enabled}
    onClick={onClick}
    className="tactile"
    style={{
      minHeight: 46,
      borderRadius: 10,
      background: active ? "#21242E" : "#101216",
      border: `1px solid ${active ? "rgba(225,6,0,0.72)" : "rgba(255,255,255,0.08)"}`,
      padding: "10px 12px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
    }}
  >
    <span
      className="line-clamp-1"
      style={{
        fontSize: 12.5,
        fontWeight: active ? 600 : 500,
        color: !enabled ? "#888A94" : active ? "#F4F4F5" : "#A4A6B0",
      }}
    >
      {title}
    </span>
    <span
      className="font-mono-tech"
      style={{
        fontSize: 9.5,
        fontWeight: 700,
        borderRadius: 4,
        padding: "2px 6px",
        background: active && badgeColor === "#E10600" ? "#E10600" : `${badgeColor}24`,
        color: active && badgeColor === "#E10600" ? "#FFFFFF" : badgeColor,
        flexShrink: 0,
      }}
    >
      {badge}
    </span>
  </button>
);

const ReplyPreviewBar: React.FC<{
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
        <div
          className="line-clamp-1"
          style={{ fontSize: compact ? 10.5 : 11, fontWeight: 700, color: accent }}
        >
          Membalas {target.nickname}
        </div>
        <div
          className="line-clamp-1"
          style={{ fontSize: compact ? 11 : 12, color: "#A4A6B0" }}
        >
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

const ChatBubbleRow: React.FC<{
  msg: ChatMessage;
  compact?: boolean;
  isViewerAdmin?: boolean;
  onReply?: (msg: ChatMessage) => void;
  onMute?: (userId: number, durationMinutes: number, reason: string) => void;
}> = ({
  msg,
  compact = false,
  isViewerAdmin = false,
  onReply,
  onMute,
}) => {
  const teamColor = parseHexColor(msg.team_color, "#888A94");
  const replyColor = parseHexColor(msg.reply_to?.team_color, "#E10600");
  const avatarSize = compact ? 24 : 32;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: compact ? 8 : 10,
        padding: compact ? "6px 0" : "10px 0",
      }}
    >
      {msg.avatar_url ? (
        <img
          src={proxyMediaUrl(msg.avatar_url)}
          alt={msg.nickname}
          style={{
            width: avatarSize,
            height: avatarSize,
            borderRadius: "50%",
            objectFit: "cover",
            background: "#17191F",
            flexShrink: 0,
          }}
        />
      ) : (
        <div
          className="font-mono-tech"
          style={{
            width: avatarSize,
            height: avatarSize,
            borderRadius: "50%",
            background: `${teamColor}3D`,
            display: "grid",
            placeItems: "center",
            fontWeight: 700,
            fontSize: compact ? 10 : 12,
            color: "#F4F4F5",
            flexShrink: 0,
          }}
        >
          {(msg.nickname || "?")[0].toUpperCase()}
        </div>
      )}

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, flexWrap: "wrap" }}>
            <span
              className="line-clamp-1"
              style={{
                fontSize: compact ? 11.5 : 12.5,
                fontWeight: 600,
                color: msg.is_admin ? "#FF241E" : msg.is_premium ? "#C8AC78" : "#F4F4F5",
              }}
            >
              {msg.nickname}
            </span>
            {msg.is_admin && (
              <span
                className="font-mono-tech"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 2,
                  borderRadius: 4,
                  background: "rgba(225,6,0,0.22)",
                  border: "1px solid rgba(225,6,0,0.65)",
                  padding: "1px 4px",
                  fontSize: 8,
                  fontWeight: 700,
                  color: "#FF241E",
                }}
              >
                <ShieldCheck size={9} /> ADMIN
              </span>
            )}
            {msg.is_premium && (
              <span
                className="font-mono-tech"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 2,
                  borderRadius: 4,
                  background: "rgba(200,172,120,0.12)",
                  border: "1px solid rgba(200,172,120,0.32)",
                  padding: "1px 4px",
                  fontSize: 8,
                  fontWeight: 700,
                  color: "#C8AC78",
                }}
              >
                <Crown size={9} /> PRO
              </span>
            )}
            {msg.team_short && (
              <span className="font-mono-tech" style={{ fontSize: 9, fontWeight: 700, color: teamColor }}>
                {msg.team_short}
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            {msg.time_wib && !compact && (
              <span className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
                {msg.time_wib}
              </span>
            )}
            {isViewerAdmin && !msg.is_admin && msg.user_id && onMute && (
              <button
                type="button"
                onClick={() => onMute(msg.user_id!, 30, "Spam / pelanggaran Live Chat")}
                className="tactile"
                title="Mute 30 menit"
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  background: "rgba(225,6,0,0.16)",
                  color: "#FF241E",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <VolumeX size={12} />
              </button>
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
              borderLeft: `3px solid ${replyColor}`,
              padding: "4px 8px",
              marginBottom: 2,
            }}
          >
            <div
              className="line-clamp-1"
              style={{ fontSize: compact ? 10 : 10.5, fontWeight: 700, color: replyColor }}
            >
              {msg.reply_to.nickname}
            </div>
            <div
              className="line-clamp-1"
              style={{ fontSize: compact ? 10.5 : 11.5, color: "#A4A6B0" }}
            >
              {msg.reply_to.message}
            </div>
          </div>
        )}
        {msg.sticker?.url && (
          <img
            src={proxyMediaUrl(msg.sticker.url)}
            alt={msg.sticker.label || "Stiker F1"}
            style={{
              width: compact ? 74 : 96,
              height: compact ? 74 : 96,
              objectFit: "cover",
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.1)",
              margin: "2px 0",
            }}
          />
        )}
        {msg.message && (
          <div
            style={{
              fontSize: compact ? 12 : 13.5,
              color: "#F4F4F5",
              wordBreak: "break-word",
            }}
          >
            {msg.message}
          </div>
        )}
      </div>
    </div>
  );
};
