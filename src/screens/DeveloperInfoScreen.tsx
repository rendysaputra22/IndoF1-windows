import React from "react";
import {
  ArrowLeft,
  Camera,
  Code2,
  ExternalLink,
  HeartHandshake,
  Music2,
} from "lucide-react";
import { GlassSecondaryButton } from "../components/LiquidGlass";

const DEV_GITHUB_AVATAR = "https://avatars.githubusercontent.com/u/137188908?v=4";
const DEV_GITHUB_URL = "https://github.com/rendysaputra22";
const DEV_TIKTOK_URL = "https://www.tiktok.com/@not_known9999";
const DEV_INSTAGRAM_URL = "https://www.instagram.com/strange_creatures22";

interface DeveloperInfoScreenProps {
  onBack: () => void;
  onOpenExternalUrl: (url: string) => void;
  onOpenDonate: () => void;
}

export const DeveloperInfoScreen: React.FC<DeveloperInfoScreenProps> = ({
  onBack,
  onOpenExternalUrl,
  onOpenDonate,
}) => {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 820 }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <GlassSecondaryButton
          text="Kembali"
          icon={<ArrowLeft size={15} />}
          onClick={onBack}
        />
        <div>
          <div
            className="font-mono-tech"
            style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1px", color: "#FF241E" }}
          >
            INFORMASI DEVELOPER // INDOF1
          </div>
          <div className="font-display" style={{ fontSize: 22, fontWeight: 700, color: "#F4F4F5" }}>
            Profil Developer
          </div>
        </div>
      </div>

      {/* Developer Profile Card */}
      <div
        style={{
          borderRadius: 16,
          background: "linear-gradient(180deg, #161820 0%, #101216 100%)",
          border: "1px solid rgba(255,255,255,0.08)",
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div
            style={{
              width: 80,
              height: 80,
              borderRadius: "50%",
              overflow: "hidden",
              border: "2px solid #C8AC78",
              background: "#17191F",
              flexShrink: 0,
            }}
          >
            <img
              src={DEV_GITHUB_AVATAR}
              alt="Foto Profil GitHub Rendy Saputra"
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: 1 }}>
            <div className="font-display" style={{ fontSize: 22, fontWeight: 700, color: "#F4F4F5" }}>
              Rendy Saputra
            </div>
            <div className="font-mono-tech" style={{ fontSize: 12, color: "#C8AC78" }}>
              @rendysaputra22 · rnd.dev
            </div>
            <div style={{ marginTop: 2 }}>
              <span
                className="font-mono-tech"
                style={{
                  display: "inline-block",
                  borderRadius: 5,
                  background: "rgba(225,6,0,0.16)",
                  border: "1px solid rgba(225,6,0,0.45)",
                  padding: "3px 8px",
                  fontSize: 9.5,
                  fontWeight: 700,
                  letterSpacing: "0.8px",
                  color: "#FF241E",
                }}
              >
                CREATOR & DEVELOPER
              </span>
            </div>
          </div>
        </div>

        {/* Quote Block */}
        <div
          style={{
            borderRadius: 10,
            background: "#0B0C10",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: 14,
            display: "flex",
            gap: 12,
            alignItems: "stretch",
          }}
        >
          <div
            style={{
              width: 3,
              borderRadius: 2,
              background: "#E10600",
              flexShrink: 0,
            }}
          />
          <div
            style={{
              fontSize: 14.5,
              lineHeight: "22px",
              fontStyle: "italic",
              fontWeight: 500,
              color: "#F4F4F5",
            }}
          >
            &quot;Jeruji hanyalah besi, Penjara hanyalah ruangan, Vonis hanyalah waktu,
            Nusakambangan hanyalah tempat.&quot;
          </div>
        </div>
      </div>

      {/* Social Media Links */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="font-display" style={{ fontSize: 17, fontWeight: 700, color: "#F4F4F5" }}>
          Media Sosial
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
          <SocialLinkCard
            platform="TikTok"
            handle="@not_known9999"
            accent="#FF241E"
            icon={<Music2 size={18} color="#FF241E" />}
            onClick={() => onOpenExternalUrl(DEV_TIKTOK_URL)}
          />
          <SocialLinkCard
            platform="Instagram"
            handle="@strange_creatures22"
            accent="#C8AC78"
            icon={<Camera size={18} color="#C8AC78" />}
            onClick={() => onOpenExternalUrl(DEV_INSTAGRAM_URL)}
          />
          <SocialLinkCard
            platform="GitHub"
            handle="@rendysaputra22"
            accent="#A4A6B0"
            icon={<Code2 size={18} color="#A4A6B0" />}
            onClick={() => onOpenExternalUrl(DEV_GITHUB_URL)}
          />
        </div>
      </div>

      {/* 99% Gratis Community Info */}
      <div
        style={{
          borderRadius: 14,
          background: "#101216",
          border: "1px solid rgba(34,197,94,0.35)",
          padding: 18,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            className="font-mono-tech"
            style={{
              borderRadius: 6,
              background: "rgba(34,197,94,0.16)",
              border: "1px solid rgba(34,197,94,0.45)",
              padding: "3px 8px",
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.8px",
              color: "#22C55E",
            }}
          >
            99% GRATIS
          </span>
          <span className="font-mono-tech" style={{ fontSize: 11, color: "#A4A6B0" }}>
            Untuk Komunitas Motorsport
          </span>
        </div>

        <div className="font-display" style={{ fontSize: 18, fontWeight: 700, color: "#F4F4F5" }}>
          Aplikasi Ini Dibuat 99% Gratis
        </div>
        <div style={{ fontSize: 13.5, lineHeight: "20px", color: "#A4A6B0" }}>
          INDOF1 dibangun dan dikembangkan 99% gratis agar semua penggemar Formula 1 dan MotoGP
          di Indonesia dapat menikmati siaran langsung, arsip replay balapan, live timing,
          klasemen, dan live chat tanpa paywall wajib.
        </div>

        <div style={{ height: 1, background: "rgba(255,255,255,0.08)", margin: "4px 0" }} />

        <button
          type="button"
          onClick={onOpenDonate}
          className="tactile"
          style={{
            minHeight: 46,
            borderRadius: 10,
            background: "#0B0C10",
            border: "1px solid rgba(200,172,120,0.35)",
            padding: "10px 14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10, color: "#F4F4F5", fontSize: 13, fontWeight: 600 }}>
            <HeartHandshake size={18} color="#C8AC78" />
            Bantu Biaya Server (Opsional)
          </span>
          <span className="font-mono-tech" style={{ fontSize: 10.5, fontWeight: 700, color: "#C8AC78" }}>
            QRIS
          </span>
        </button>
      </div>
    </div>
  );
};

const SocialLinkCard: React.FC<{
  platform: string;
  handle: string;
  accent: string;
  icon: React.ReactNode;
  onClick: () => void;
}> = ({ platform, handle, accent, icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="tactile"
    style={{
      minHeight: 58,
      borderRadius: 12,
      background: "#101216",
      border: "1px solid rgba(255,255,255,0.08)",
      padding: "12px 14px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      textAlign: "left",
      width: "100%",
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          background: `${accent}24`,
          border: `1px solid ${accent}52`,
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}>
          {platform}
        </div>
        <div className="font-mono-tech line-clamp-1" style={{ fontSize: 11.5, color: "#A4A6B0" }}>
          {handle}
        </div>
      </div>
    </div>
    <ExternalLink size={16} color="#888A94" style={{ flexShrink: 0 }} />
  </button>
);
