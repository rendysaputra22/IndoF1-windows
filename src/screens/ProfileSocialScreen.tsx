import React, { useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Code2,
  Crown,
  HeartHandshake,
  LogOut,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { proxyMediaUrl } from "../lib/api";
import {
  DmMessage,
  F1_TEAMS_LIST,
  FriendsSummaryResponse,
  PublicUser,
  UserProfile,
  parseHexColor,
} from "../lib/types";
import {
  GlassSecondaryButton,
  GlassSegmentTabBar,
  PrimaryActionButton,
  SolidTelemetryCard,
  StateFeedbackBox,
} from "../components/LiquidGlass";

interface ProfileSocialProps {
  user: UserProfile;
  friendsSummary: FriendsSummaryResponse;
  userSearchResults: PublicUser[];
  activeDmPeer: PublicUser | null;
  dmMessages: DmMessage[];
  dmLoading: boolean;
  onUploadAvatar: (base64: string, filename: string, mime: string) => void;
  onDeleteAvatar: () => void;
  onUpdateProfile: (username: string, bio: string) => void;
  onUpdateTeam: (teamKey: string) => void;
  onSearchUsers: (query: string) => void;
  onRequestFriend: (userId: number) => void;
  onRespondFriend: (userId: number, accept: boolean) => void;
  onRemoveFriend: (userId: number) => void;
  onOpenDm: (peer: PublicUser) => void;
  onCloseDm: () => void;
  onSendDm: (message: string) => void;
  onOpenDonate: () => void;
  onOpenDeveloper: () => void;
  onOpenPremium: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export const ProfileSocialSheetContent: React.FC<ProfileSocialProps> = ({
  user,
  friendsSummary,
  userSearchResults,
  activeDmPeer,
  dmMessages,
  dmLoading,
  onUploadAvatar,
  onDeleteAvatar,
  onUpdateProfile,
  onUpdateTeam,
  onSearchUsers,
  onRequestFriend,
  onRespondFriend,
  onRemoveFriend,
  onOpenDm,
  onCloseDm,
  onSendDm,
  onOpenDonate,
  onOpenDeveloper,
  onOpenPremium,
  onOpenAdmin,
  onLogout,
}) => {
  const [section, setSection] = useState(0);
  const [editUsername, setEditUsername] = useState(user.username || "");
  const [editBio, setEditBio] = useState(user.bio || "");
  const [userSearch, setUserSearch] = useState("");
  const [dmDraft, setDmDraft] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (activeDmPeer) {
    const send = () => {
      if (dmDraft.trim()) {
        onSendDm(dmDraft);
        setDmDraft("");
      }
    };
    return (
      <div style={{ padding: "10px 18px 24px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <GlassSecondaryButton text="Kembali" icon={<ArrowLeft size={14} />} onClick={onCloseDm} />
          <div>
            <div style={{ fontWeight: 600, fontSize: 15, color: "#F4F4F5" }}>
              {activeDmPeer.username}
            </div>
            <div
              className="font-mono-tech"
              style={{ fontSize: 10, color: activeDmPeer.online ? "#22C55E" : "#888A94" }}
            >
              {activeDmPeer.online ? "ONLINE" : "DIRECT MESSAGE"}
            </div>
          </div>
        </div>

        <div
          className="scroll-area"
          style={{
            minHeight: 200,
            maxHeight: 340,
            display: "flex",
            flexDirection: "column",
            gap: 6,
            padding: "4px 2px",
          }}
        >
          {dmLoading && dmMessages.length === 0 ? (
            <StateFeedbackBox loading loadingLabel={`Memuat percakapan dengan ${activeDmPeer.username}...`} />
          ) : dmMessages.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "#888A94" }}>
              Belum ada pesan. Mulai percakapan sekarang.
            </div>
          ) : (
            dmMessages.map((dm) => {
              const mine = dm.sender_id === user.id;
              return (
                <div
                  key={dm.id}
                  style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start" }}
                >
                  <div
                    style={{
                      maxWidth: "82%",
                      borderRadius: 10,
                      background: mine ? "#E10600" : "#101216",
                      padding: "8px 12px",
                      fontSize: 13.5,
                      color: "#FFFFFF",
                      wordBreak: "break-word",
                    }}
                  >
                    {dm.message}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            className="indof1-input red-focus"
            value={dmDraft}
            onChange={(e) => setDmDraft(e.target.value.slice(0, 500))}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Tulis pesan..."
          />
          <button
            type="button"
            onClick={send}
            className="tactile"
            style={{
              width: 44,
              height: 44,
              borderRadius: 8,
              background: "#E10600",
              color: "#fff",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Send size={17} />
          </button>
        </div>
      </div>
    );
  }

  const friends = friendsSummary.friends || [];
  const incoming = friendsSummary.incoming || [];

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const b64 = result.includes(",") ? result.split(",")[1] : result;
      if (b64) {
        onUploadAvatar(b64, file.name || "avatar.jpg", file.type || "image/jpeg");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div style={{ padding: "10px 18px 28px", display: "flex", flexDirection: "column", gap: 12 }}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleFilePick}
      />

      {/* Profile Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {user.avatar_url ? (
          <img
            src={proxyMediaUrl(user.avatar_url)}
            alt={user.username}
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              objectFit: "cover",
              background: "#17191F",
            }}
          />
        ) : (
          <div
            className="font-mono-tech"
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              background: `${parseHexColor(user.favorite_team_color)}4D`,
              display: "grid",
              placeItems: "center",
              fontWeight: 700,
              fontSize: 22,
              color: "#FFFFFF",
              flexShrink: 0,
            }}
          >
            {(user.username || "?")[0].toUpperCase()}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span className="font-display line-clamp-1" style={{ fontWeight: 700, fontSize: 18, color: "#F4F4F5" }}>
              {user.username}
            </span>
            {user.is_admin && <ShieldCheck size={16} color="#FF241E" />}
            {user.is_premium && <Crown size={16} color="#C8AC78" />}
          </div>
          <div className="line-clamp-1" style={{ fontSize: 12.5, color: "#A4A6B0" }}>
            {user.email}
          </div>
          {user.favorite_team_name && (
            <div
              className="font-mono-tech"
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: parseHexColor(user.favorite_team_color, "#FF241E"),
              }}
            >
              {user.favorite_team_name.toUpperCase()}
            </div>
          )}
        </div>
      </div>

      <GlassSegmentTabBar
        tabs={["Profil", `Teman (${friends.length})`, "Cari User"]}
        selectedIndex={section}
        onSelect={setSection}
      />

      {section === 0 && (
        <>
          <div style={{ display: "flex", gap: 8 }}>
            <GlassSecondaryButton
              text="Ganti Foto"
              icon={<Camera size={15} />}
              onClick={() => fileInputRef.current?.click()}
              style={{ flex: 1 }}
            />
            {user.avatar_url && (
              <GlassSecondaryButton
                text="Hapus"
                icon={<Trash2 size={15} />}
                onClick={onDeleteAvatar}
              />
            )}
          </div>

          <input
            className="indof1-input red-focus"
            value={editUsername}
            onChange={(e) => setEditUsername(e.target.value)}
            placeholder="Username"
          />
          <textarea
            className="indof1-input red-focus"
            rows={3}
            value={editBio}
            onChange={(e) => setEditBio(e.target.value.slice(0, 160))}
            placeholder={`Bio (${editBio.length}/160)`}
            style={{ resize: "none" }}
          />
          <PrimaryActionButton
            text="Simpan Profil"
            fullWidth
            onClick={() => onUpdateProfile(editUsername.trim(), editBio.trim())}
          />

          <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#888A94" }}>
            PILIH TIM FAVORIT
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {F1_TEAMS_LIST.map((t) => {
              const active = (user.favorite_team || "").toLowerCase() === t.key.toLowerCase();
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onUpdateTeam(t.key)}
                  className="tactile font-mono-tech"
                  style={{
                    borderRadius: 6,
                    padding: "7px 10px",
                    background: active ? `${t.colorHex}47` : "#101216",
                    border: `1px solid ${active ? t.colorHex : "rgba(255,255,255,0.08)"}`,
                    fontSize: 11,
                    fontWeight: 700,
                    color: active ? "#FFFFFF" : "#A4A6B0",
                  }}
                >
                  {t.shortCode}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <GlassSecondaryButton
              text="Donasi"
              icon={<HeartHandshake size={15} />}
              onClick={onOpenDonate}
              style={{ flex: 1 }}
            />
            <GlassSecondaryButton
              text="Developer"
              icon={<Code2 size={15} />}
              onClick={onOpenDeveloper}
              style={{ flex: 1 }}
            />
          </div>

          {user.is_admin && (
            <GlassSecondaryButton
              text="Admin Panel"
              icon={<Shield size={15} />}
              fullWidth
              onClick={onOpenAdmin}
            />
          )}

          {user.is_admin && (
            <GlassSecondaryButton
              text="IndoF1 VIP (Coming Soon)"
              icon={<Crown size={15} />}
              fullWidth
              onClick={onOpenPremium}
            />
          )}

          <GlassSecondaryButton
            text="Keluar Akun"
            icon={<LogOut size={15} />}
            fullWidth
            onClick={onLogout}
          />
        </>
      )}

      {section === 1 && (
        <>
          {incoming.length > 0 && (
            <>
              <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#FF241E" }}>
                PERMINTAAN MASUK ({incoming.length})
              </div>
              {incoming.map((req) => (
                <SolidTelemetryCard key={req.id} padding={10}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 14, color: "#F4F4F5" }}>
                      {req.username}
                    </span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <GlassSecondaryButton text="Terima" onClick={() => onRespondFriend(req.id, true)} />
                      <GlassSecondaryButton text="Tolak" onClick={() => onRespondFriend(req.id, false)} />
                    </div>
                  </div>
                </SolidTelemetryCard>
              ))}
            </>
          )}

          {friends.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>
              Belum ada teman. Gunakan tab Cari User untuk menambah teman dan mulai DM.
            </div>
          ) : (
            friends.map((friend) => (
              <SolidTelemetryCard key={friend.id} padding={12} onClick={() => onOpenDm(friend)}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          background: friend.online ? "#22C55E" : "#888A94",
                        }}
                      />
                      <span style={{ fontWeight: 600, fontSize: 14.5, color: "#F4F4F5" }}>
                        {friend.username}
                      </span>
                      {friend.unread_count && friend.unread_count > 0 ? (
                        <span
                          className="font-mono-tech"
                          style={{
                            borderRadius: 999,
                            background: "#E10600",
                            color: "#fff",
                            fontSize: 10,
                            fontWeight: 700,
                            padding: "1px 6px",
                          }}
                        >
                          {friend.unread_count}
                        </span>
                      ) : null}
                    </div>
                    {friend.last_message && (
                      <div className="line-clamp-1" style={{ fontSize: 12, color: "#A4A6B0" }}>
                        {friend.last_message}
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6 }} onClick={(e) => e.stopPropagation()}>
                    <GlassSecondaryButton text="DM" onClick={() => onOpenDm(friend)} />
                    <GlassSecondaryButton text="Hapus" onClick={() => onRemoveFriend(friend.id)} />
                  </div>
                </div>
              </SolidTelemetryCard>
            ))
          )}
        </>
      )}

      {section === 2 && (
        <>
          <input
            className="indof1-input red-focus"
            value={userSearch}
            onChange={(e) => {
              setUserSearch(e.target.value);
              onSearchUsers(e.target.value);
            }}
            placeholder="Cari username (min. 2 huruf)"
          />
          {userSearchResults.map((found) => (
            <SolidTelemetryCard key={found.id} padding={10}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, color: "#F4F4F5" }}>
                    {found.username}
                  </div>
                  <div style={{ fontSize: 12, color: "#888A94" }}>
                    {found.favorite_team_name || "Member INDOF1"}
                  </div>
                </div>
                {found.friendship === "accepted" ? (
                  <GlassSecondaryButton text="DM" onClick={() => onOpenDm(found)} />
                ) : found.friendship === "pending_sent" ? (
                  <span className="font-mono-tech" style={{ fontSize: 10, color: "#A4A6B0" }}>
                    TERKIRIM
                  </span>
                ) : found.friendship === "pending_received" ? (
                  <GlassSecondaryButton text="Terima" onClick={() => onRespondFriend(found.id, true)} />
                ) : found.friendship === "self" ? (
                  <span className="font-mono-tech" style={{ fontSize: 10, color: "#A4A6B0" }}>
                    ANDA
                  </span>
                ) : (
                  <GlassSecondaryButton
                    text="Tambah"
                    icon={<UserPlus size={14} />}
                    onClick={() => onRequestFriend(found.id)}
                  />
                )}
              </div>
            </SolidTelemetryCard>
          ))}
        </>
      )}
    </div>
  );
};
