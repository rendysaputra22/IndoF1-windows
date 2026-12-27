import React from "react";
import {
  ArrowLeft,
  BellRing,
  Crown,
  Lock,
  PictureInPicture2,
  SlidersHorizontal,
} from "lucide-react";
import { GlassSecondaryButton } from "../components/LiquidGlass";

export const PremiumScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <GlassSecondaryButton text="Kembali" icon={<ArrowLeft size={15} />} onClick={onBack} />
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          borderRadius: 999,
          background: "rgba(200,172,120,0.10)",
          border: "1px solid rgba(200,172,120,0.24)",
          padding: "5px 10px",
        }}
      >
        <Lock size={12} color="#C8AC78" />
        <span
          className="font-mono-tech"
          style={{ fontWeight: 700, fontSize: 9.5, letterSpacing: "1px", color: "#C8AC78" }}
        >
          ADMIN PREVIEW
        </span>
      </div>
    </div>

    {/* VIP Hero */}
    <div
      style={{
        borderRadius: 16,
        background: "linear-gradient(180deg, #231E15 0%, #101217 100%)",
        border: "1px solid rgba(200,172,120,0.28)",
        padding: 22,
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: "50%",
            background: "rgba(200,172,120,0.12)",
            border: "1px solid rgba(200,172,120,0.28)",
            display: "grid",
            placeItems: "center",
          }}
        >
          <Crown size={25} color="#C8AC78" />
        </div>
        <div>
          <div
            className="font-mono-tech"
            style={{ fontWeight: 700, fontSize: 10, letterSpacing: "1.4px", color: "#C8AC78" }}
          >
            COMING SOON · VIP PASS
          </div>
          <div
            className="font-display"
            style={{ fontWeight: 700, fontSize: 28, letterSpacing: "-0.6px", color: "#F4F4F5" }}
          >
            IndoF1 VIP
          </div>
        </div>
      </div>
      <div style={{ fontSize: 13.5, lineHeight: "20px", color: "#A4A6B0" }}>
        Akses eksklusif Pitwall VIP sedang dipersiapkan. Halaman pembelian VIP ini saat ini hanya dapat diakses oleh Admin sebagai pratinjau.
      </div>
    </div>

    {/* VIP Perks */}
    <div
      style={{
        borderRadius: 14,
        background: "#101216",
        border: "1px solid rgba(255,255,255,0.08)",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 14,
      }}
    >
      <div className="font-display" style={{ fontWeight: 700, fontSize: 17, color: "#F4F4F5" }}>
        Keuntungan Anggota VIP
      </div>

      <VipRow
        icon={<PictureInPicture2 size={19} color="#C8AC78" />}
        title="Pop-Up Overlay Stream (Always-on-Top)"
        description="Tonton siaran langsung dalam jendela mengambang di atas aplikasi lain di Windows dengan ukuran S / M / L."
      />
      <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
      <VipRow
        icon={<Crown size={19} color="#C8AC78" />}
        title="Badge VIP / PRO di Live Chat"
        description="Lencana eksklusif Champagne Gold di sebelah nama pengguna pada Live Chat portrait maupun sidebar landscape."
      />
      <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
      <VipRow
        icon={<SlidersHorizontal size={19} color="#C8AC78" />}
        title="Resolusi F1 TV HD & Prioritas Race Day"
        description="Pengaturan kualitas stream F1 TV lengkap hingga 1080p dan perpindahan otomatis saat sesi race dimulai."
      />
      <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
      <VipRow
        icon={<BellRing size={19} color="#C8AC78" />}
        title="Pengingat Pitwall Real-Time"
        description="Notifikasi hari balapan, 1 jam sebelum start, 5 menit sebelum Lights Out, dan berita F1 terbaru."
      />
    </div>

    {/* Disabled CTA */}
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div
        style={{
          minHeight: 52,
          borderRadius: 12,
          background: "rgba(200,172,120,0.10)",
          border: "1px solid rgba(200,172,120,0.24)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        <Crown size={19} color="#C8AC78" />
        <span className="font-display" style={{ fontWeight: 700, fontSize: 15, color: "#C8AC78" }}>
          Pembelian VIP Segera Hadir
        </span>
      </div>
      <div style={{ fontSize: 12, color: "#888A94" }}>
        Integrasi pembayaran dan aktivasi otomatis paket VIP akan segera dibuka.
      </div>
    </div>
  </div>
);

const VipRow: React.FC<{ icon: React.ReactNode; title: string; description: string }> = ({
  icon,
  title,
  description,
}) => (
  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
    <div
      style={{
        width: 38,
        height: 38,
        borderRadius: 9,
        background: "rgba(200,172,120,0.10)",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
      }}
    >
      {icon}
    </div>
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3 }}>
      <div style={{ fontWeight: 600, fontSize: 14, color: "#F4F4F5" }}>{title}</div>
      <div style={{ fontSize: 12.5, lineHeight: "18px", color: "#A4A6B0" }}>{description}</div>
    </div>
  </div>
);
