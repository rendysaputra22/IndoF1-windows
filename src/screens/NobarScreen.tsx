import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Copy,
  Film,
  RefreshCw,
  Send,
  Tv,
  Users,
  X,
} from "lucide-react";
import { apiCall, resolveUrl } from "../lib/api";
import {
  ImsaStatusResponse,
  MotoGpReplayRoundItem,
  ReplayRoundItem,
  UserProfile,
} from "../lib/types";
import { HlsVideoPlayer } from "../components/HlsVideoPlayer";
import {
  GlassSecondaryButton,
  GlassSegmentTabBar,
  ModalSheet,
  PrimaryActionButton,
  SolidTelemetryCard,
} from "../components/LiquidGlass";

interface NobarRoomState {
  code: string;
  title: string;
  sport: string;
  stream_mode: string;
  media_url?: string;
  media_title?: string;
  media_version?: number;
  host_user_id: number;
  host_username: string;
  is_playing: boolean;
  synced_position_sec: number;
  member_count: number;
  members: Array<{ user_id: number; username: string; is_host: boolean }>;
  messages: Array<{ id: number; nickname: string; message: string; time_wib: string; team_color?: string }>;
}

interface NobarScreenProps {
  user: UserProfile | null;
  replays: ReplayRoundItem[];
  motogpReplays: MotoGpReplayRoundItem[];
  imsaStatus: ImsaStatusResponse | null;
  isFullscreen: boolean;
  isMiniOverlay: boolean;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onRequestMiniOverlay: () => void;
  onExitMiniOverlay: (pause?: boolean) => void;
  onRequireLogin: () => void;
  onToast: (msg: string) => void;
}

export const NobarScreen: React.FC<NobarScreenProps> = ({
  user,
  replays,
  motogpReplays,
  imsaStatus,
  isFullscreen,
  isMiniOverlay,
  onBack,
  onToggleFullscreen,
  onRequestMiniOverlay,
  onExitMiniOverlay,
  onRequireLogin,
  onToast,
}) => {
  const isVip = Boolean(user?.is_premium || user?.is_admin);
  const [room, setRoom] = useState<NobarRoomState | null>(null);
  const [messages, setMessages] = useState<NobarRoomState["messages"]>([]);
  const [roomTitle, setRoomTitle] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [chatDraft, setChatDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerTab, setPickerTab] = useState(0);
  const [playbackPos, setPlaybackPos] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastMsgIdRef = useRef(0);

  const isHost = Boolean(room && user && (user.id === room.host_user_id || user.is_admin));
  const resolvedStreamUrl = room
    ? room.media_url
      ? resolveUrl(room.media_url)
      : room.sport === "motogp"
        ? resolveUrl("/api/motogp/live.m3u8")
        : room.sport === "imsa"
          ? resolveUrl("/api/imsa/live.m3u8")
          : resolveUrl("/api/f1tv/live.m3u8")
    : "";

  useEffect(() => {
    if (!room?.code) return;
    const id = window.setInterval(async () => {
      try {
        const res = await apiCall<{ room?: NobarRoomState }>("nobar_state", {
          code: room.code,
          after_id: lastMsgIdRef.current,
        });
        if (res.room) {
          setRoom(res.room);
          if (res.room.messages?.length) {
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              const merged = [...prev, ...res.room!.messages.filter((m) => !seen.has(m.id))].slice(-120);
              lastMsgIdRef.current = merged[merged.length - 1]?.id || lastMsgIdRef.current;
              return merged;
            });
          }
          if (!isHost && res.room.stream_mode === "replay" && videoRef.current) {
            if (Math.abs((videoRef.current.currentTime || 0) - res.room.synced_position_sec) > 3.5) {
              videoRef.current.currentTime = res.room.synced_position_sec;
            }
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 3500);
    return () => window.clearInterval(id);
  }, [room?.code, isHost]);

  const leaveRoom = async () => {
    if (room?.code) {
      try {
        await apiCall("nobar_leave", { code: room.code });
      } catch {
        // ignore
      }
    }
    setRoom(null);
    setMessages([]);
    lastMsgIdRef.current = 0;
  };

  const switchMedia = async (
    sport: string,
    streamMode: string,
    mediaUrl: string,
    mediaTitle: string,
    replayYear = 0,
    replayRound = 0,
    replaySession = "race"
  ) => {
    if (!room) return;
    setBusy(true);
    try {
      const res = await apiCall<{ room?: NobarRoomState }>("nobar_sync", {
        code: room.code,
        position_sec: 0,
        is_playing: true,
        sport,
        stream_mode: streamMode,
        media_url: mediaUrl,
        media_title: mediaTitle,
        replay_year: replayYear,
        replay_round: replayRound,
        replay_session: replaySession,
      });
      if (res.room) setRoom(res.room);
      setShowPicker(false);
      onToast(`Siaran Nobar diganti ke: ${mediaTitle}`);
    } catch (err: any) {
      onToast(String(err || "Gagal mengganti video Nobar."));
    } finally {
      setBusy(false);
    }
  };

  if ((isFullscreen || isMiniOverlay) && room && resolvedStreamUrl) {
    return (
      <div style={{ width: "100vw", height: "100vh", background: "#000" }}>
        <HlsVideoPlayer
          streamUrl={resolvedStreamUrl}
          title={`${room.title} · ${room.media_title || ""}`}
          isLive={room.stream_mode !== "replay"}
          isSimulcast={false}
          isFullscreen={isFullscreen}
          isMiniOverlay={isMiniOverlay}
          showQualitySelector={!isMiniOverlay}
          onRequestMiniOverlay={onRequestMiniOverlay}
          onExitMiniOverlay={onExitMiniOverlay}
          onToggleFullscreen={onToggleFullscreen}
          onPositionSeconds={setPlaybackPos}
          videoRefExternal={videoRef}
        />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <GlassSecondaryButton
            text={room ? "Keluar Room" : "Home"}
            icon={<ArrowLeft size={15} />}
            onClick={() => (room ? leaveRoom() : onBack())}
          />
          <div>
            <div className="font-display" style={{ fontSize: 19, fontWeight: 700, color: "#F4F4F5" }}>
              {room ? room.title : "Ruang Nobar Privat"}
            </div>
            <div style={{ fontSize: 12, color: "#A4A6B0" }}>
              {room ? `Host: ${room.host_username} · ${room.member_count} peserta` : "Nonton bareng Live HLS & Replay tersinkronisasi (VIP)"}
            </div>
          </div>
        </div>
        {room && (
          <button
            type="button"
            className="tactile font-mono-tech"
            onClick={() => {
              navigator.clipboard?.writeText(room.code).catch(() => {});
              onToast(`Kode room ${room.code} disalin!`);
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 12px",
              borderRadius: 8,
              background: "rgba(200,172,120,0.14)",
              border: "1px solid rgba(200,172,120,0.4)",
              color: "#C8AC78",
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {room.code} <Copy size={13} />
          </button>
        )}
      </div>

      {!user ? (
        <SolidTelemetryCard padding={22}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
            <Users size={30} color="#C8AC78" />
            <div className="font-display" style={{ fontSize: 17, fontWeight: 700, color: "#F4F4F5" }}>
              Masuk untuk Membuka Ruang Nobar
            </div>
            <PrimaryActionButton text="Masuk / Daftar" onClick={onRequireLogin} />
          </div>
        </SolidTelemetryCard>
      ) : !isVip ? (
        <SolidTelemetryCard padding={22}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
            <Users size={30} color="#C8AC78" />
            <div className="font-display" style={{ fontSize: 17, fontWeight: 700, color: "#C8AC78" }}>
              Ruang Nobar Privat Khusus VIP
            </div>
            <div style={{ fontSize: 13, color: "#A4A6B0", maxWidth: 460 }}>
              Buat ruang nonton privat bersama teman dengan sinkronisasi otomatis, bebas memilih siaran Live HLS (F1, MotoGP, IMSA) maupun arsip Replay balapan.
            </div>
          </div>
        </SolidTelemetryCard>
      ) : !room ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
          <SolidTelemetryCard padding={16}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: "#FF241E" }}>
                BUAT ROOM NOBAR BARU
              </div>
              <input
                className="indof1-input"
                value={roomTitle}
                onChange={(e) => setRoomTitle(e.target.value.slice(0, 50))}
                placeholder="Nama Room (mis. Nobar Race Minggu)"
              />
              <PrimaryActionButton
                text={busy ? "Membuat..." : "Buat & Masuk Room"}
                enabled={!busy}
                fullWidth
                onClick={() => {
                  void (async () => {
                    setBusy(true);
                    try {
                      const res = await apiCall<{ room?: NobarRoomState }>("nobar_create", {
                        title: roomTitle.trim() || `Nobar ${user.username}`,
                        sport: "f1",
                        stream_mode: "f1tv",
                        media_url: "/api/f1tv/live.m3u8",
                        media_title: "F1 TV Live Stream",
                        position_sec: 0,
                      });
                      if (res.room) {
                        setRoom(res.room);
                        setMessages(res.room.messages || []);
                        onToast(`Room ${res.room.code} dibuat!`);
                      }
                    } catch (err: any) {
                      onToast(String(err || "Gagal membuat room Nobar."));
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              />
            </div>
          </SolidTelemetryCard>

          <SolidTelemetryCard padding={16}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: "#C8AC78" }}>
                GABUNG ROOM TEMAN
              </div>
              <input
                className="indof1-input"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
                placeholder="Masukkan Kode 6 Digit"
              />
              <PrimaryActionButton
                text="Gabung Room"
                enabled={!busy && joinCode.trim().length >= 4}
                fullWidth
                onClick={() => {
                  void (async () => {
                    setBusy(true);
                    try {
                      const res = await apiCall<{ room?: NobarRoomState }>("nobar_join", { code: joinCode.trim() });
                      if (res.room) {
                        setRoom(res.room);
                        setMessages(res.room.messages || []);
                        onToast(`Berhasil gabung room ${res.room.code}!`);
                      }
                    } catch (err: any) {
                      onToast(String(err || "Kode room tidak ditemukan."));
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              />
            </div>
          </SolidTelemetryCard>
        </div>
      ) : (
        <div className="desktop-live-split">
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            <HlsVideoPlayer
              streamUrl={resolvedStreamUrl}
              title={room.media_title || room.title}
              isLive={room.stream_mode !== "replay"}
              isSimulcast={false}
              isFullscreen={false}
              showQualitySelector
              onRequestMiniOverlay={onRequestMiniOverlay}
              onToggleFullscreen={onToggleFullscreen}
              onPositionSeconds={setPlaybackPos}
              seekInitialSeconds={room.stream_mode === "replay" && room.synced_position_sec > 2 ? room.synced_position_sec : null}
              videoRefExternal={videoRef}
            />

            <SolidTelemetryCard padding={14}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#C8AC78" }}>
                    {room.sport.toUpperCase()} · {room.stream_mode === "replay" ? "REPLAY" : "LIVE HLS"}
                  </div>
                  <div className="font-display" style={{ fontSize: 15.5, fontWeight: 700, color: "#F4F4F5" }}>
                    {room.media_title || room.title}
                  </div>
                </div>
                {isHost && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <PrimaryActionButton text="Pilih Video / Live" onClick={() => setShowPicker(true)} />
                    <GlassSecondaryButton
                      text="Sync Waktu"
                      icon={<RefreshCw size={14} />}
                      onClick={async () => {
                        try {
                          const res = await apiCall<{ room?: NobarRoomState }>("nobar_sync", {
                            code: room.code,
                            position_sec: playbackPos,
                            is_playing: !videoRef.current?.paused,
                          });
                          if (res.room) setRoom(res.room);
                          onToast("Waktu pemutaran disinkronkan!");
                        } catch {
                          // ignore
                        }
                      }}
                    />
                  </div>
                )}
              </div>
              {room.members?.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  {room.members.map((m) => (
                    <span
                      key={m.user_id}
                      className="font-mono-tech"
                      style={{
                        fontSize: 10,
                        padding: "3px 8px",
                        borderRadius: 6,
                        background: "#0B0C0F",
                        border: "1px solid rgba(255,255,255,0.08)",
                        color: m.is_host ? "#C8AC78" : "#A4A6B0",
                      }}
                    >
                      {m.is_host ? `HOST · ${m.username}` : m.username}
                    </span>
                  ))}
                </div>
              )}
            </SolidTelemetryCard>
          </div>

          <div className="editorial-panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10, maxHeight: "calc(100vh - 140px)" }}>
            <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
              Chat Privat Room
            </div>
            <div className="scroll-area" style={{ flex: 1, minHeight: 280, display: "flex", flexDirection: "column-reverse", gap: 6 }}>
              {[...messages].reverse().map((m) => (
                <div key={m.id} style={{ paddingBottom: 6, borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5 }}>
                    <b style={{ color: m.team_color || "#C8AC78" }}>{m.nickname}</b>
                    <span className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>{m.time_wib}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: "#F4F4F5" }}>{m.message}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                className="indof1-input"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value.slice(0, 280))}
                onKeyDown={async (e) => {
                  if (e.key === "Enter" && chatDraft.trim()) {
                    const txt = chatDraft.trim();
                    setChatDraft("");
                    try {
                      const r = await apiCall<{ item?: NobarRoomState["messages"][0] }>("nobar_chat", { code: room.code, message: txt });
                      if (r.item) setMessages((p) => (p.some((x) => x.id === r.item!.id) ? p : [...p, r.item!].slice(-120)));
                    } catch {}
                  }
                }}
                placeholder="Ketik pesan room..."
              />
              <button
                type="button"
                className="tactile"
                onClick={async () => {
                  const txt = chatDraft.trim();
                  if (!txt) return;
                  setChatDraft("");
                  try {
                    const r = await apiCall<{ item?: NobarRoomState["messages"][0] }>("nobar_chat", { code: room.code, message: txt });
                    if (r.item) setMessages((p) => (p.some((x) => x.id === r.item!.id) ? p : [...p, r.item!].slice(-120)));
                  } catch {}
                }}
                style={{ width: 42, height: 42, borderRadius: 8, background: "#E10600", color: "#FFF", display: "grid", placeItems: "center" }}
              >
                <Send size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      <ModalSheet open={showPicker && isHost} onClose={() => setShowPicker(false)}>
        <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="font-display" style={{ fontSize: 17, fontWeight: 700, color: "#F4F4F5" }}>
              Pilih Siaran / Video Replay Nobar
            </div>
            <button type="button" onClick={() => setShowPicker(false)} style={{ color: "#A4A6B0" }}>
              <X size={18} />
            </button>
          </div>
          <GlassSegmentTabBar tabs={["Live HLS", "Replay F1", "Replay MotoGP"]} selectedIndex={pickerTab} onSelect={setPickerTab} />
          <div className="scroll-area" style={{ maxHeight: 340, display: "flex", flexDirection: "column", gap: 8 }}>
            {pickerTab === 0 && (
              <>
                <PickBtn icon={<Tv size={16} color="#FF241E" />} badge="F1 TV HLS" title="Formula 1 Live TV Relay" onClick={() => switchMedia("f1", "f1tv", "/api/f1tv/live.m3u8", "F1 TV Live Stream")} />
                <PickBtn icon={<Tv size={16} color="#FF241E" />} badge="MOTOGP HLS" title="MotoGP Live TV Relay" onClick={() => switchMedia("motogp", "live", "/api/motogp/live.m3u8", "MotoGP Live TV Stream")} />
                <PickBtn icon={<Tv size={16} color="#C8AC78" />} badge={imsaStatus?.online ? "IMSA LIVE" : "IMSA HLS"} title="IMSA WeatherTech Live Relay" onClick={() => switchMedia("imsa", "live", "/api/imsa/live.m3u8", "IMSA Live Stream")} />
              </>
            )}
            {pickerTab === 1 &&
              replays.map((r) => (
                <PickBtn
                  key={`${r.year}_${r.round}`}
                  icon={<Film size={16} color="#C8AC78" />}
                  badge={`F1 ${r.year} R${r.round}`}
                  title={r.name}
                  onClick={async () => {
                    try {
                      const det = await apiCall<any>("get_replay", { year: r.year, round: r.round, session: r.session || "race", player: 1, auto_fast: true });
                      const url = det?.direct?.proxy_url || det?.direct?.url || det?.direct?.mp4 || "";
                      if (url) switchMedia("f1", "replay", url, `${r.name} (${r.year})`, r.year, r.round, r.session || "race");
                    } catch {}
                  }}
                />
              ))}
            {pickerTab === 2 &&
              motogpReplays.map((r) => (
                <PickBtn
                  key={`${r.year}_${r.round}`}
                  icon={<Film size={16} color="#C8AC78" />}
                  badge={`MGP ${r.year} R${r.round}`}
                  title={r.name}
                  onClick={async () => {
                    try {
                      const det = await apiCall<any>("get_motogp_replay", { year: r.year, round: r.round, session: r.session || "race", player: 1 });
                      const url = det?.proxy_url || det?.stream || "";
                      if (url) switchMedia("motogp", "replay", url, `MotoGP ${r.name} (${r.year})`, r.year, r.round, r.session || "race");
                    } catch {}
                  }}
                />
              ))}
          </div>
        </div>
      </ModalSheet>
    </div>
  );
};

const PickBtn: React.FC<{ icon: React.ReactNode; badge: string; title: string; onClick: () => void }> = ({
  icon,
  badge,
  title,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="tactile"
    style={{
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "10px 12px",
      borderRadius: 10,
      background: "#101216",
      border: "1px solid rgba(255,255,255,0.08)",
      textAlign: "left",
    }}
  >
    {icon}
    <div style={{ minWidth: 0, flex: 1 }}>
      <div className="font-mono-tech" style={{ fontSize: 9.5, fontWeight: 700, color: "#C8AC78" }}>{badge}</div>
      <div className="line-clamp-1" style={{ fontSize: 13, fontWeight: 600, color: "#F4F4F5" }}>{title}</div>
    </div>
  </button>
);
