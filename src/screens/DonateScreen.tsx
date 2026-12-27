import React from "react";
import { ArrowLeft, Download } from "lucide-react";
import { openExternalUrl, proxyMediaUrl, resolveUrl } from "../lib/api";
import {
  GlassSecondaryButton,
  LiquidGlassSurface,
  PrimaryActionButton,
  SolidTelemetryCard,
} from "../components/LiquidGlass";

export const DonateScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const qrisDirect = resolveUrl("/static/img/qris.png");
  const qrisProxy = proxyMediaUrl("/static/img/qris.png");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <GlassSecondaryButton text="Kembali" icon={<ArrowLeft size={15} />} onClick={onBack} />
        <div>
          <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#FF241E" }}>
            DUKUNGAN HOSTING // INDOF1
          </div>
          <div className="font-display" style={{ fontSize: 19, fontWeight: 700, color: "#F4F4F5" }}>
            Dukung Server INDOF1
          </div>
        </div>
      </div>

      <LiquidGlassSurface dense style={{ borderRadius: 16, padding: 16 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 320,
              aspectRatio: "3 / 4",
              borderRadius: 12,
              background: "#FFFFFF",
              padding: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <img
              src={qrisProxy}
              alt="Kode QRIS INDOF1"
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          </div>
          <div style={{ fontWeight: 600, fontSize: 15, color: "#F4F4F5" }}>rnd payment, Konter</div>
          <div className="font-mono-tech" style={{ fontWeight: 600, fontSize: 12.5, color: "#A4A6B0" }}>
            NMID: ID1025405548153
          </div>
          <PrimaryActionButton
            text="Simpan / Buka QRIS"
            icon={<Download size={16} />}
            fullWidth
            onClick={() => openExternalUrl(qrisDirect).catch(() => {})}
          />
        </div>
      </LiquidGlassSurface>

      <SolidTelemetryCard padding={16}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#FF241E" }}>
            CARA DONASI VIA QRIS
          </div>
          <div style={{ fontSize: 12.5, color: "#F4F4F5" }}>
            1. Buka aplikasi e-Wallet (GoPay, OVO, DANA, ShopeePay) atau m-Banking yang mendukung QRIS.
          </div>
          <div style={{ fontSize: 12.5, color: "#F4F4F5" }}>
            2. Pindai kode QRIS di atas atau simpan gambarnya lalu impor dari galeri.
          </div>
          <div style={{ fontSize: 12.5, color: "#F4F4F5" }}>
            3. Masukkan nominal bebas seikhlasnya, pastikan penerima rnd payment, Konter, lalu konfirmasi.
          </div>
          <div style={{ fontSize: 12.5, color: "#A4A6B0", marginTop: 4 }}>
            Seluruh donasi dialokasikan untuk sewa VPS, server relay streaming F1, bandwidth, dan Live Driver Tracker.
          </div>
        </div>
      </SolidTelemetryCard>
    </div>
  );
};
