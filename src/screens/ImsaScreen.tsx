import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  CornerUpLeft,
  Crown,
  Flag,
  RefreshCw,
  Send,
  ShieldCheck,
  VolumeX,
  X,
} from "lucide-react";
import { proxyMediaUrl, resolveUrl } from "../lib/api";
import {
  ChatMessage,
  ImsaStatusResponse,
  UserProfile,
  parseHexColor,
} from "../lib/types";
import { HlsVideoPlayer } from "../components/HlsVideoPlayer";
import { GlassSecondaryButton, StateFeedbackBox } from "../components/LiquidGlass";

interface ImsaScreenProps {
  user: UserProfile | null;
  imsaStatus: ImsaStatusResponse | null;
  viewerCount: number;
  chatMessages: ChatMessage[];
  chatSending: boolean;
  cooldownSec: number;
  isFullscreen: boolean;
  isMiniOverlay: boolean;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onRequestMiniOverlay: () => void;
  onExitMiniOverlay: (pause?: boolean) => void;
  onRefresh: () => void;
  onSendChat: (text: string, replyToId?: number) => void;
  onMuteUser: (userId: number, durationMinutes: number, reason: string) => void;
  onRequireLogin: () => void;
}

export const ImsaScreen: React.FC<ImsaScreenProps> = ({
  user,
  imsaStatus,
  viewerCount,
  chatMessages,
  chatSending,
  cooldownSec,
  isFullscreen,
  isMiniOverlay,
  onBack,
  onToggleFullscreen,
  onRequestMiniOverlay,
  onExitMiniOverlay,
  onRefresh,
  onSendChat,
  onMuteUser,
  onRequireLogin,
}) => {
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [chatDraft, setChatDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const nextRace = imsaStatus?.next_race;
  const isLive = Boolean(imsaStatus?.online && imsaStatus?.available);
  const streamUrl = resolveUrl(imsaStatus?.stream_url || "/api/imsa/live.m3u8");
  const targetEpoch = nextRace?.target_epoch || 1801334400; // 30 Jan 2027 18:40 UTC
  const rem = Math.max(0, targetEpoch - nowSec);
  const days = Math.floor(rem / 86400);
  const hours = Math.floor((rem % 86400) / 3600);
  const mins = Math.floor((rem % 3600) / 60);
  const secs = rem % 60;

  if ((isFullscreen || isMiniOverlay) && isLive) {
    return (
      <div style={{ width: "100vw", height: "100vh", background: "#000" }}>
        <HlsVideoPlayer
          streamUrl={streamUrl}
          title={nextRace?.name || "IMSA Live Broadcast"}
          isLive
          isSimulcast={false}
          isFullscreen={isFullscreen}
          isMiniOverlay={isMiniOverlay}
          showQualitySelector={!isMiniOverlay}
          onRequestMiniOverlay={onRequestMiniOverlay}
          onExitMiniOverlay={onExitMiniOverlay}
          onToggleFullscreen={onToggleFullscreen}
          onRetry={onRefresh}
        />
      </div>
    );
  }

  const submitChat = () => {
    if (!user) {
      onRequireLogin();
      return;
    }
    const clean = chatDraft.trim();
    if (!clean || cooldownSec > 0) return;
    onSendChat(clean, replyTarget?.id);
    setChatDraft("");
    setReplyTarget(null);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <GlassSecondaryButton text="Home" icon={<ArrowLeft size={15} />} onClick={onBack} />
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="font-display" style={{ fontSize: 20, fontWeight: 700, color: "#F4F4F5" }}>
              IMSA WeatherTech
            </span>
            <span
              className="font-mono-tech"
              style={{
                borderRadius: 6,
                padding: "3px 8px",
                fontSize: 10,
                fontWeight: 700,
                background: isLive ? "#E10600" : "rgba(200,172,120,0.16)",
                color: isLive ? "#FFF" : "#C8AC78",
              }}
            >
              {isLive ? "LIVE HLS" : "RACE 30 JAN 2027"}
            </span>
            {viewerCount > 0 && (
              <span style={{ fontSize: 12, color: "#888A94" }}>· {viewerCount} menonton</span>
            )}
          </div>
        </div>
        <GlassSecondaryButton text="Segarkan" icon={<RefreshCw size={15} />} onClick={onRefresh} />
      </div>

      <div className="desktop-live-split">
        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          {isLive ? (
            <HlsVideoPlayer
              streamUrl={streamUrl}
              title={nextRace?.name || "IMSA Live Broadcast"}
              isLive
              isSimulcast={false}
              isFullscreen={false}
              showQualitySelector
              onRequestMiniOverlay={onRequestMiniOverlay}
              onToggleFullscreen={onToggleFullscreen}
              onRetry={onRefresh}
            />
          ) : (
            <div
              style={{
                position: "relative",
                minHeight: 280,
                borderRadius: 16,
                overflow: "hidden",
                border: "1px solid rgba(200,172,120,0.42)",
              }}
            >
              <img
                src="/img/series_imsa.webp"
                alt="IMSA WeatherTech"
                style={{ width: "100%", height: "100%", objectFit: "cover", position: "absolute", inset: 0 }}
              />
              <div
                style={{
                  position: "relative",
                  zIndex: 1,
                  minHeight: 280,
                  background: "linear-gradient(180deg, rgba(5,5,7,0.35) 0%, rgba(7,8,12,0.88) 65%, rgba(7,8,12,0.96) 100%)",
                  padding: 22,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Flag size={14} color="#C8AC78" />
                  <span className="font-mono-tech" style={{ fontSize: 10.5, fontWeight: 700, color: "#C8AC78", letterSpacing: "1px" }}>
                    IMSA 2027 SEASON OPENER
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div className="font-display" style={{ fontSize: 24, fontWeight: 700, color: "#FFF" }}>
                    {nextRace?.name || "Rolex 24 at Daytona 2027"}
                  </div>
                  <div style={{ fontSize: 13, color: "#C4C7D2" }}>
                    {nextRace?.circuit || "Daytona International Speedway"} · {nextRace?.date_label || "30 Januari 2027"}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, maxWidth: 420 }}>
                    {[
                      [String(days).padStart(2, "0"), "HARI"],
                      [String(hours).padStart(2, "0"), "JAM"],
                      [String(mins).padStart(2, "0"), "MENIT"],
                      [String(secs).padStart(2, "0"), "DETIK"],
                    ].map(([v, l]) => (
                      <div
                        key={l}
                        style={{
                          borderRadius: 10,
                          background: "rgba(17,19,26,0.86)",
                          border: "1px solid rgba(200,172,120,0.35)",
                          padding: "10px 6px",
                          textAlign: "center",
                        }}
                      >
                        <div className="font-mono-tech" style={{ fontSize: 22, fontWeight: 700, color: "#FFF" }}>
                          {v}
                        </div>
                        <div className="font-mono-tech" style={{ fontSize: 9.5, color: "#C8AC78" }}>
                          {l}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="editorial-panel" style={{ padding: 14 }}>
            <div className="font-mono-tech" style={{ fontSize: 10.5, fontWeight: 700, color: "#C8AC78" }}>
              JADWAL BALAPAN: {nextRace?.date_label || "30 Januari 2027"}
            </div>
            <div style={{ fontSize: 12.5, color: "#A4A6B0", marginTop: 4 }}>
              {isLive
                ? "Siaran langsung IMSA HLS sedang berlangsung."
                : "Siaran HLS akan aktif otomatis saat balapan dimulai atau diaktifkan oleh admin."}
            </div>
          </div>
        </div>

        {/* Right Sticky IMSA Live Chat */}
        <div
          className="editorial-panel"
          style={{
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
            maxHeight: "calc(100vh - 140px)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
              Live Chat IMSA
            </span>
            <span className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
              Jeda 5 dtk
            </span>
          </div>
          <div
            className="scroll-area"
            style={{ flex: 1, minHeight: 280, display: "flex", flexDirection: "column-reverse", gap: 6 }}
          >
            {chatMessages.length === 0 ? (
              <StateFeedbackBox
                empty
                emptyTitle="Live Chat IMSA masih sepi"
                emptyDetail="Kirim pesan pertama untuk memulai obrolan."
              />
            ) : (
              [...chatMessages].reverse().map((m) => {
                const col = parseHexColor(m.team_color, "#C8AC78");
                return (
                  <div
                    key={m.id}
                    style={{
                      display: "flex",
                      gap: 8,
                      paddingBottom: 8,
                      borderBottom: "1px solid rgba(255,255,255,0.06)",
                    }}
                  >
                    <div
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: "50%",
                        background: `${col}33`,
                        overflow: "hidden",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      {m.avatar_url ? (
                        <img src={proxyMediaUrl(m.avatar_url)} alt={m.nickname} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      ) : (
                        <span className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: "#FFF" }}>
                          {(m.nickname || "?")[0].toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600, color: m.is_admin ? "#FF241E" : m.is_premium ? "#C8AC78" : "#F4F4F5" }}>
                          {m.nickname}
                          {m.is_admin && <ShieldCheck size={11} color="#FF241E" />}
                          {m.is_premium && <Crown size={11} color="#C8AC78" />}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          {user?.is_admin && !m.is_admin && m.user_id && (
                            <button
                              type="button"
                              onClick={() => onMuteUser(m.user_id!, 30, "Spam / pelanggaran Live Chat IMSA")}
                              title="Mute 30 menit"
                              style={{ width: 22, height: 22, borderRadius: 5, background: "rgba(225,6,0,0.16)", color: "#FF241E", display: "grid", placeItems: "center" }}
                            >
                              <VolumeX size={12} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReplyTarget(m)}
                            title="Balas"
                            style={{ width: 22, height: 22, borderRadius: 5, background: "rgba(255,255,255,0.06)", color: "#A4A6B0", display: "grid", placeItems: "center" }}
                          >
                            <CornerUpLeft size={12} />
                          </button>
                        </div>
                      </div>
                      {m.reply_to && (
                        <div style={{ margin: "3px 0", padding: "3px 7px", borderLeft: `2px solid ${parseHexColor(m.reply_to.team_color, "#C8AC78")}`, background: "rgba(255,255,255,0.04)", borderRadius: 4, fontSize: 11, color: "#A4A6B0" }}>
                          <b>{m.reply_to.nickname}:</b> {m.reply_to.message}
                        </div>
                      )}
                      <div style={{ fontSize: 12.5, color: "#F4F4F5", wordBreak: "break-word" }}>{m.message}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {replyTarget && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, padding: "5px 8px", borderRadius: 6, background: "rgba(255,255,255,0.05)", borderLeft: "3px solid #C8AC78" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#C8AC78" }}>Membalas {replyTarget.nickname}</div>
                <div className="line-clamp-1" style={{ fontSize: 11, color: "#A4A6B0" }}>{replyTarget.message}</div>
              </div>
              <button type="button" onClick={() => setReplyTarget(null)} style={{ color: "#A4A6B0" }}>
                <X size={14} />
              </button>
            </div>
          )}

          <div style={{ display: "flex", gap: 6 }}>
            <input
              className="indof1-input"
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value.slice(0, 280))}
              onKeyDown={(e) => e.key === "Enter" && submitChat()}
              placeholder={!user ? "Masuk untuk chat" : cooldownSec > 0 ? `Tunggu ${cooldownSec} dtk...` : "Tulis pesan IMSA..."}
            />
            <button
              type="button"
              disabled={chatSending || cooldownSec > 0}
              onClick={submitChat}
              className="tactile"
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: cooldownSec > 0 ? "#242731" : "#E10600",
                color: "#FFF",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              {cooldownSec > 0 ? <span className="font-mono-tech" style={{ fontSize: 11 }}>{cooldownSec}s</span> : <Send size={16} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
