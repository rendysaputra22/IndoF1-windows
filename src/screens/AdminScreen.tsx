import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import {
  AdminActivityItem,
  AdminStatsResponse,
  Announcement,
  ImsaStatusResponse,
  UserProfile,
} from "../lib/types";
import {
  GlassSecondaryButton,
  GlassSegmentTabBar,
  PrimaryActionButton,
  SolidTelemetryCard,
  StateFeedbackBox,
} from "../components/LiquidGlass";

interface AdminScreenProps {
  adminStats: AdminStatsResponse | null;
  adminUsers: UserProfile[];
  adminActivity: AdminActivityItem[];
  adminLoading: boolean;
  announcement: Announcement | null;
  imsaStatus?: ImsaStatusResponse | null;
  imsaAdminBusy?: boolean;
  onBack: () => void;
  onRefresh: (query: string) => void;
  onToggleBan: (userId: number, banned: boolean) => void;
  onMuteUser?: (userId: number, durationMinutes: number, reason: string) => void;
  onActivateImsaStream?: (youtubeUrl: string) => void;
  onStopImsaStream?: () => void;
  onSaveAnnouncement: (
    enabled: boolean,
    tone: string,
    badge: string,
    title: string,
    message: string
  ) => void;
}

const TONES = ["info", "live", "warn", "event"];

export const AdminScreen: React.FC<AdminScreenProps> = ({
  adminStats,
  adminUsers,
  adminActivity,
  adminLoading,
  announcement,
  imsaStatus,
  imsaAdminBusy = false,
  onBack,
  onRefresh,
  onToggleBan,
  onMuteUser,
  onActivateImsaStream,
  onStopImsaStream,
  onSaveAnnouncement,
}) => {
  const [tab, setTab] = useState(0);
  const [searchUser, setSearchUser] = useState("");
  const [imsaUrlDraft, setImsaUrlDraft] = useState(imsaStatus?.youtube_url || "");
  const [annEnabled, setAnnEnabled] = useState(announcement?.enabled ?? false);
  const [annBadge, setAnnBadge] = useState(announcement?.badge || "PENGUMUMAN");
  const [annTitle, setAnnTitle] = useState(announcement?.title || "");
  const [annMessage, setAnnMessage] = useState(announcement?.message || "");
  const [annTone, setAnnTone] = useState(announcement?.tone || "info");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <GlassSecondaryButton text="Kembali" icon={<ArrowLeft size={15} />} onClick={onBack} />
        <div>
          <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#FF241E" }}>
            ADMIN CONSOLE // INDOF1
          </div>
          <div className="font-display" style={{ fontSize: 19, fontWeight: 700, color: "#F4F4F5" }}>
            Panel Administrasi
          </div>
        </div>
      </div>

      <GlassSegmentTabBar
        tabs={["Ringkasan", "Users", "Aktivitas", "Pengumuman", "IMSA"]}
        selectedIndex={tab}
        onSelect={setTab}
      />

      {tab === 0 && (
        !adminStats ? (
          <StateFeedbackBox
            loading={adminLoading}
            empty={!adminLoading}
            loadingLabel="Memuat ringkasan server INDOF1..."
            emptyTitle="Statistik belum tersedia"
            emptyDetail="Tekan Muat Ulang untuk mengambil data admin terbaru."
            onRetry={() => onRefresh(searchUser)}
          />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <KpiTile label="TOTAL USER" value={String(adminStats.total_users ?? 0)} />
            <KpiTile label="ONLINE NOW" value={String(adminStats.online_now ?? 0)} />
            <KpiTile label="LOGIN 24J" value={String(adminStats.logins_24h ?? 0)} />
            <KpiTile label="CHAT 24J" value={String(adminStats.chats_24h ?? 0)} />
            <KpiTile label="BARU 7 HARI" value={String(adminStats.new_7d ?? 0)} />
            <KpiTile label="BANNED" value={String(adminStats.banned ?? 0)} />
          </div>
        )
      )}

      {tab === 1 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="indof1-input"
              value={searchUser}
              onChange={(e) => setSearchUser(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onRefresh(searchUser)}
              placeholder="Cari user / email..."
            />
            <GlassSecondaryButton text="Cari" onClick={() => onRefresh(searchUser)} />
          </div>
          {adminUsers.map((u) => (
            <SolidTelemetryCard key={u.id} padding={12}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 14.5, color: "#F4F4F5" }}>{u.username}</div>
                  <div className="line-clamp-1" style={{ fontSize: 12, color: "#A4A6B0" }}>
                    {u.email} · {u.login_count ?? 0}x login
                  </div>
                </div>
                {!u.is_admin && (
                  <div style={{ display: "flex", gap: 6 }}>
                    {onMuteUser && (
                      <GlassSecondaryButton
                        text={u.is_chat_muted ? "Unmute" : "Mute 30m"}
                        onClick={() =>
                          onMuteUser(
                            u.id,
                            u.is_chat_muted ? 0 : 30,
                            u.is_chat_muted ? "" : "Spam / pelanggaran Live Chat"
                          )
                        }
                      />
                    )}
                    <GlassSecondaryButton
                      text={u.is_banned ? "Unban" : "Ban"}
                      onClick={() => onToggleBan(u.id, !u.is_banned)}
                    />
                  </div>
                )}
              </div>
            </SolidTelemetryCard>
          ))}
        </div>
      )}

      {tab === 2 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {adminActivity.map((act) => (
            <SolidTelemetryCard key={act.id} padding={10}>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <span className="font-mono-tech" style={{ fontWeight: 700, fontSize: 11, color: "#FF241E" }}>
                    {act.username} · {(act.event || "").toUpperCase()}
                  </span>
                  <span className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
                    {(act.created_at || "").slice(0, 19).replace("T", " ")}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: "#F4F4F5" }}>{act.detail}</div>
              </div>
            </SolidTelemetryCard>
          ))}
        </div>
      )}

      {tab === 3 && (
        <SolidTelemetryCard padding={14}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <label
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                cursor: "pointer",
              }}
            >
              <span style={{ fontWeight: 600, fontSize: 14.5, color: "#F4F4F5" }}>
                Aktifkan Banner Pengumuman
              </span>
              <input
                type="checkbox"
                checked={annEnabled}
                onChange={(e) => setAnnEnabled(e.target.checked)}
                style={{ width: 18, height: 18, accentColor: "#E10600" }}
              />
            </label>
            <input
              className="indof1-input"
              value={annBadge}
              onChange={(e) => setAnnBadge(e.target.value)}
              placeholder="Badge"
            />
            <input
              className="indof1-input"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Judul"
            />
            <textarea
              className="indof1-input"
              rows={3}
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              placeholder="Pesan Pengumuman"
              style={{ resize: "none" }}
            />
            <GlassSegmentTabBar
              tabs={TONES}
              selectedIndex={Math.max(0, TONES.indexOf(annTone))}
              onSelect={(i) => setAnnTone(TONES[i])}
            />
            <PrimaryActionButton
              text="Simpan Pengumuman"
              fullWidth
              onClick={() => onSaveAnnouncement(annEnabled, annTone, annBadge, annTitle, annMessage)}
            />
          </div>
        </SolidTelemetryCard>
      )}

      {tab === 4 && (
        <SolidTelemetryCard padding={14}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: imsaStatus?.online ? "#22C55E" : "#C8AC78" }}>
              IMSA YOUTUBE LIVE STREAM RELAY · {imsaStatus?.online ? "ONLINE" : "OFFLINE"}
            </div>
            <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>
              Masukkan URL YouTube Live IMSA. Backend akan mengekstrak manifest via yt-dlp (~2-5 detik) dan menyiarkannya ke /api/imsa/live.m3u8.
            </div>
            <input
              className="indof1-input"
              value={imsaUrlDraft}
              onChange={(e) => setImsaUrlDraft(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
            />
            <div style={{ display: "flex", gap: 8 }}>
              <PrimaryActionButton
                text={imsaAdminBusy ? "Memproses..." : "Aktifkan Stream"}
                enabled={!imsaAdminBusy && !!imsaUrlDraft.trim()}
                onClick={() => {
                  onActivateImsaStream?.(imsaUrlDraft);
                }}
                style={{ flex: 1 }}
              />
              <GlassSecondaryButton
                text="Matikan Stream"
                enabled={!imsaAdminBusy}
                onClick={() => {
                  onStopImsaStream?.();
                }}
              />
            </div>
          </div>
        </SolidTelemetryCard>
      )}
    </div>
  );
};

const KpiTile: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <SolidTelemetryCard padding={12}>
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span className="font-mono-tech" style={{ fontSize: 10, fontWeight: 600, color: "#888A94" }}>
        {label}
      </span>
      <span className="font-mono-tech" style={{ fontSize: 22, fontWeight: 700, color: "#F4F4F5" }}>
        {value}
      </span>
    </div>
  </SolidTelemetryCard>
);
