import React from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { PrimaryActionButton } from "../components/LiquidGlass";

export const OfflineScreen: React.FC<{
  retrying: boolean;
  onRetry: () => void;
}> = ({ retrying, onRetry }) => (
  <div
    style={{
      position: "fixed",
      inset: 0,
      zIndex: 90,
      background: "linear-gradient(180deg, #0E1016 0%, #050506 100%)",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "28px 24px",
      textAlign: "center",
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ width: 4, height: 16, borderRadius: 1, background: "#E10600" }} />
      <div className="font-display" style={{ fontSize: 18, fontWeight: 700 }}>
        <span style={{ color: "#F4F4F5" }}>Indo</span>
        <span style={{ color: "#FF241E" }}>F1</span>
      </div>
    </div>

    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 14,
        maxWidth: 380,
        width: "100%",
      }}
    >
      <div
        style={{
          width: 84,
          height: 84,
          borderRadius: "50%",
          background: "#101216",
          border: "1.5px solid rgba(225,6,0,0.55)",
          display: "grid",
          placeItems: "center",
        }}
      >
        <WifiOff size={36} color="#FF241E" />
      </div>

      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          borderRadius: 999,
          background: "rgba(225,6,0,0.14)",
          border: "1px solid rgba(225,6,0,0.40)",
          padding: "5px 12px",
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#FF241E" }} />
        <span
          className="font-mono-tech"
          style={{ fontWeight: 700, fontSize: 10, letterSpacing: "1.2px", color: "#FF241E" }}
        >
          SIGNAL LOST · OFFLINE
        </span>
      </div>

      <div
        className="font-display"
        style={{ fontWeight: 700, fontSize: 24, letterSpacing: "-0.5px", color: "#F4F4F5" }}
      >
        Tidak Ada Koneksi Internet
      </div>

      <div style={{ fontSize: 13.5, lineHeight: "20px", color: "#A4A6B0" }}>
        Sambungkan perangkat ke Wi-Fi atau jaringan internet agar siaran langsung, jadwal WIB, statistik, dan berita IndoF1 dapat dimuat kembali.
      </div>

      <PrimaryActionButton
        text={retrying ? "Memeriksa Koneksi..." : "Coba Lagi"}
        icon={<RefreshCw size={16} />}
        loading={retrying}
        fullWidth
        onClick={onRetry}
      />
    </div>

    <div style={{ fontSize: 11.5, color: "#888A94" }}>
      Halaman otomatis kembali saat koneksi internet tersambung.
    </div>
  </div>
);
