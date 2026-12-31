import React, { useEffect, useRef, useState } from "react";
import { Copy, Crown, LogOut, RefreshCw, Send, Users } from "lucide-react";
import { apiCall } from "../lib/api";
import { UserProfile } from "../lib/types";
import { PrimaryActionButton, SolidTelemetryCard } from "./LiquidGlass";

export interface NobarRoomState {
  code: string;
  title: string;
  sport: string;
  stream_mode: string;
  host_user_id: number;
  host_username: string;
  is_playing: boolean;
  synced_position_sec: number;
  member_count: number;
  members: Array<{
    user_id: number;
    username: string;
    team_color?: string;
    is_host?: boolean;
  }>;
  messages: Array<{
    id: number;
    user_id: number;
    nickname: string;
    message: string;
    time_wib?: string;
    team_color?: string;
  }>;
}

interface VipNobarPanelProps {
  user: UserProfile | null;
  sport: "f1" | "motogp";
  currentPositionSec: number;
  onSyncSeek?: (targetSec: number) => void;
  onRequireLogin: () => void;
  onToast: (msg: string) => void;
}

export const VipNobarPanel: React.FC<VipNobarPanelProps> = ({
  user,
  sport,
  currentPositionSec,
  onSyncSeek,
  onRequireLogin,
  onToast,
}) => {
  const isVip = Boolean(user?.is_premium || user?.is_admin);
  const [room, setRoom] = useState<NobarRoomState | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [roomTitle, setRoomTitle] = useState("");
  const [chatDraft, setChatDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const lastMsgIdRef = useRef(0);
  const curPosRef = useRef(currentPositionSec);
  curPosRef.current = currentPositionSec;

  const isHost = Boolean(room && user && room.host_user_id === user.id);

  // Poll room state every 3s while active; host pushes playback clock every 6s
  useEffect(() => {
    if (!room?.code || !isVip) return;
    let tick = 0;
    const iv = window.setInterval(async () => {
      tick += 1;
      try {
        if (isHost && tick % 2 === 0 && curPosRef.current > 1) {
          await apiCall("nobar_sync", {
            code: room.code,
            position_sec: curPosRef.current,
            is_playing: true,
          });
        }
        const res = await apiCall<{ ok?: boolean; room?: NobarRoomState }>("nobar_state", {
          code: room.code,
          after_id: lastMsgIdRef.current,
        });
        if (res.room) {
          setRoom((prev) => {
            if (!prev) return res.room!;
            const existingIds = new Set(prev.messages.map((m) => m.id));
            const mergedMsgs = [
              ...prev.messages,
              ...res.room!.messages.filter((m) => !existingIds.has(m.id)),
            ].slice(-100);
            if (mergedMsgs.length > 0) {
              lastMsgIdRef.current = mergedMsgs[mergedMsgs.length - 1].id;
            }
            return { ...res.room!, messages: mergedMsgs };
          });
          if (
            !isHost &&
            onSyncSeek &&
            res.room.synced_position_sec > 2 &&
            Math.abs(curPosRef.current - res.room.synced_position_sec) > 4.5
          ) {
            onSyncSeek(res.room.synced_position_sec);
          }
        }
      } catch {
        // silent poll failure
      }
    }, 3000);
    return () => window.clearInterval(iv);
  }, [room?.code, isVip, isHost, onSyncSeek]);

  if (!user) {
    return (
      <SolidTelemetryCard padding={14}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center", textAlign: "center" }}>
          <Crown size={24} color="#C8AC78" />
          <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
            Room Nobar VIP
          </div>
          <div style={{ fontSize: 12, color: "#A4A6B0" }}>
            Masuk dengan akun VIP INDOF1 untuk membuat atau bergabung ke ruang nonton bareng tersinkronisasi.
          </div>
          <PrimaryActionButton text="Masuk Akun" fullWidth onClick={onRequireLogin} />
        </div>
      </SolidTelemetryCard>
    );
  }

  if (!isVip) {
    return (
      <SolidTelemetryCard topAccentColor="#C8AC78" padding={14}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#C8AC78" }}>
            <Crown size={16} />
            <span className="font-mono-tech" style={{ fontSize: 10.5, fontWeight: 700 }}>
              KHUSUS PENGGUNA VIP
            </span>
          </div>
          <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
            Nobar (Watch Party) Tersinkronisasi
          </div>
          <div style={{ fontSize: 12, color: "#A4A6B0", lineHeight: "18px" }}>
            Buat room privat dengan kode undangan, sinkronkan detik video otomatis bersama teman, dan chat khusus sirkel nobar. Upgrade ke VIP untuk membuka fitur ini.
          </div>
        </div>
      </SolidTelemetryCard>
    );
  }

  const handleCreate = async () => {
    setLoading(true);
    try {
      const res = await apiCall<{ ok?: boolean; room?: NobarRoomState }>("nobar_create", {
        title: roomTitle.trim() || `Nobar ${user.username}`,
        sport,
        stream_mode: "live",
        position_sec: currentPositionSec,
      });
      if (res.room) {
        lastMsgIdRef.current = 0;
        setRoom(res.room);
        onToast(`Room Nobar ${res.room.code} dibuat!`);
      }
    } catch (err: any) {
      onToast(String(err || "Gagal membuat room Nobar."));
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 4) {
      onToast("Masukkan kode room Nobar (6 karakter).");
      return;
    }
    setLoading(true);
    try {
      const res = await apiCall<{ ok?: boolean; room?: NobarRoomState }>("nobar_join", {
        code: clean,
      });
      if (res.room) {
        lastMsgIdRef.current = res.room.messages?.[res.room.messages.length - 1]?.id || 0;
        setRoom(res.room);
        if (onSyncSeek && res.room.synced_position_sec > 2) {
          onSyncSeek(res.room.synced_position_sec);
        }
        onToast(`Bergabung ke room ${res.room.code}!`);
      }
    } catch (err: any) {
      onToast(String(err || "Kode room Nobar tidak ditemukan."));
    } finally {
      setLoading(false);
    }
  };

  const handleSendChat = async () => {
    if (!room || !chatDraft.trim()) return;
    const text = chatDraft.trim();
    setChatDraft("");
    try {
      const res = await apiCall<{ ok?: boolean; item?: NobarRoomState["messages"][number] }>("nobar_chat", {
        code: room.code,
        message: text,
      });
      if (res.item) {
        lastMsgIdRef.current = Math.max(lastMsgIdRef.current, res.item.id);
        setRoom((prev) =>
          prev ? { ...prev, messages: [...prev.messages, res.item!].slice(-100) } : prev
        );
      }
    } catch (err: any) {
      onToast(String(err || "Gagal mengirim pesan Nobar."));
    }
  };

  const handleLeave = async () => {
    if (!room) return;
    try {
      await apiCall("nobar_leave", { code: room.code });
    } catch {
      // ignore
    }
    setRoom(null);
    lastMsgIdRef.current = 0;
  };

  if (!room) {
    return (
      <SolidTelemetryCard topAccentColor="#C8AC78" padding={12}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#C8AC78" }}>
            <Crown size={15} />
            <span className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700 }}>
              VIP NOBAR · WATCH PARTY
            </span>
          </div>
          <input
            className="indof1-input"
            value={roomTitle}
            onChange={(e) => setRoomTitle(e.target.value.slice(0, 48))}
            placeholder="Nama room (opsional, mis. Nobar Race Minggu)"
            style={{ fontSize: 12 }}
          />
          <PrimaryActionButton
            text={loading ? "Membuat Room..." : "Buat Room Nobar Baru"}
            fullWidth
            disabled={loading}
            onClick={handleCreate}
          />
          <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
          <div style={{ display: "flex", gap: 6 }}>
            <input
              className="indof1-input font-mono-tech"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
              placeholder="KODE ROOM"
              style={{ fontSize: 12, textTransform: "uppercase" }}
            />
            <button
              type="button"
              disabled={loading}
              onClick={handleJoin}
              className="tactile"
              style={{
                borderRadius: 8,
                padding: "0 14px",
                background: "#17191F",
                border: "1px solid rgba(200,172,120,0.45)",
                color: "#C8AC78",
                fontWeight: 700,
                fontSize: 12,
                whiteSpace: "nowrap",
              }}
            >
              Gabung
            </button>
          </div>
        </div>
      </SolidTelemetryCard>
    );
  }

  return (
    <SolidTelemetryCard topAccentColor="#C8AC78" padding={10}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
          <div style={{ minWidth: 0 }}>
            <div className="font-display line-clamp-1" style={{ fontSize: 13.5, fontWeight: 700, color: "#F4F4F5" }}>
              {room.title}
            </div>
            <div className="font-mono-tech" style={{ fontSize: 10, color: "#C8AC78" }}>
              KODE: {room.code} · <Users size={10} style={{ display: "inline" }} /> {room.member_count} VIP
            </div>
          </div>
          <div style={{ display: "flex", gap: 5 }}>
            <button
              type="button"
              title="Salin kode room"
              onClick={() => {
                navigator.clipboard?.writeText(room.code).catch(() => {});
                onToast(`Kode ${room.code} disalin.`);
              }}
              style={{ padding: 6, borderRadius: 7, background: "#17191F", color: "#C8AC78" }}
            >
              <Copy size={13} />
            </button>
            {isHost && (
              <button
                type="button"
                title="Sinkronkan waktu semua penonton"
                onClick={async () => {
                  await apiCall("nobar_sync", {
                    code: room.code,
                    position_sec: currentPositionSec,
                    is_playing: true,
                  }).catch(() => {});
                  onToast("Waktu video disinkronkan ke semua anggota room.");
                }}
                style={{ padding: 6, borderRadius: 7, background: "#17191F", color: "#22C55E" }}
              >
                <RefreshCw size={13} />
              </button>
            )}
            <button
              type="button"
              title="Keluar room"
              onClick={handleLeave}
              style={{ padding: 6, borderRadius: 7, background: "rgba(225,6,0,0.2)", color: "#FF241E" }}
            >
              <LogOut size={13} />
            </button>
          </div>
        </div>

        {/* Members Strip */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {room.members.map((m) => (
            <span
              key={m.user_id}
              className="font-mono-tech"
              style={{
                fontSize: 9.5,
                padding: "2px 6px",
                borderRadius: 5,
                background: "#101216",
                border: `1px solid ${m.is_host ? "#C8AC78" : "rgba(255,255,255,0.08)"}`,
                color: m.is_host ? "#C8AC78" : "#D4D4D8",
              }}
            >
              {m.is_host ? "★ " : ""}
              {m.username}
            </span>
          ))}
        </div>

        {/* Room Chat */}
        <div
          className="scroll-area"
          style={{
            minHeight: 160,
            maxHeight: 240,
            display: "flex",
            flexDirection: "column",
            gap: 5,
            background: "#050506",
            borderRadius: 8,
            padding: 8,
            border: "1px solid rgba(255,255,255,0.06)",
          }}
        >
          {room.messages.length === 0 ? (
            <div style={{ fontSize: 11.5, color: "#888A94" }}>
              Bagikan kode {room.code} ke teman VIP untuk mulai nobar bareng.
            </div>
          ) : (
            room.messages.map((msg) => (
              <div key={msg.id} style={{ fontSize: 12, lineHeight: "17px" }}>
                <span style={{ fontWeight: 700, color: msg.team_color || "#C8AC78" }}>
                  {msg.nickname}
                </span>{" "}
                <span style={{ color: "#F4F4F5" }}>{msg.message}</span>
                {msg.time_wib && (
                  <span className="font-mono-tech" style={{ fontSize: 9.5, color: "#71717A", marginLeft: 5 }}>
                    {msg.time_wib}
                  </span>
                )}
              </div>
            ))
          )}
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          <input
            className="indof1-input"
            value={chatDraft}
            onChange={(e) => setChatDraft(e.target.value.slice(0, 280))}
            onKeyDown={(e) => e.key === "Enter" && handleSendChat()}
            placeholder="Chat di room Nobar..."
            style={{ fontSize: 12, padding: "8px 10px" }}
          />
          <button
            type="button"
            onClick={handleSendChat}
            className="tactile"
            style={{
              width: 38,
              height: 38,
              borderRadius: 8,
              background: "#E10600",
              color: "#fff",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </SolidTelemetryCard>
  );
};
