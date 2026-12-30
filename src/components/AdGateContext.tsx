import React, { createContext, useContext } from "react";
import { LockOpen, RefreshCw } from "lucide-react";

export interface AdGateContextValue {
  enabled: boolean;
  unlocked: boolean;
  durationSec: number;
  loading: boolean;
  hasPendingNonce: boolean;
  requestOpenModal: () => void;
  launchSponsorGate: () => void;
  recheckStatus: () => void;
}

const DEFAULT_AD_GATE: AdGateContextValue = {
  enabled: false,
  unlocked: true,
  durationSec: 86400,
  loading: false,
  hasPendingNonce: false,
  requestOpenModal: () => {},
  launchSponsorGate: () => {},
  recheckStatus: () => {},
};

export const AdGateContext = createContext<AdGateContextValue>(DEFAULT_AD_GATE);

export function useAdGate(): AdGateContextValue {
  return useContext(AdGateContext);
}

export const AdGatePlayerPlaceholder: React.FC<{
  title?: string;
  isFullscreen?: boolean;
}> = ({ title = "", isFullscreen = false }) => {
  const adGate = useAdGate();
  const hrs = Math.max(1, Math.round(adGate.durationSec / 3600));

  return (
    <div
      style={{
        width: "100%",
        height: isFullscreen ? "100%" : undefined,
        aspectRatio: isFullscreen ? undefined : "16 / 9",
        borderRadius: isFullscreen ? 0 : 10,
        border: isFullscreen ? "none" : "1px solid rgba(255,255,255,0.10)",
        background: "linear-gradient(180deg, #141822 0%, #0A0C10 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "20px 24px",
        gap: 10,
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: "50%",
          background: "rgba(225, 6, 0, 0.16)",
          border: "1px solid rgba(225, 6, 0, 0.45)",
          display: "grid",
          placeItems: "center",
        }}
      >
        <LockOpen size={22} color="#E10600" />
      </div>

      <div
        style={{
          fontSize: 16,
          fontWeight: 700,
          color: "#F4F4F5",
        }}
      >
        Buka Akses {hrs} Jam (Gratis)
      </div>

      <div
        style={{
          maxWidth: 420,
          fontSize: 12.5,
          lineHeight: 1.5,
          color: "#9AA3B2",
        }}
      >
        {title
          ? `Kunjungi halaman sponsor 1 kali untuk menonton ${title} dan seluruh Live & Replay F1 serta MotoGP selama ${hrs} jam.`
          : `Kunjungi halaman sponsor 1 kali untuk membuka seluruh Live & Replay F1 serta MotoGP selama ${hrs} jam.`}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
        <button
          type="button"
          onClick={adGate.requestOpenModal}
          disabled={adGate.loading}
          className="tactile"
          style={{
            minHeight: 42,
            padding: "0 18px",
            borderRadius: 10,
            border: "none",
            background: "#E10600",
            color: "#FFFFFF",
            fontSize: 13,
            fontWeight: 700,
            cursor: adGate.loading ? "not-allowed" : "pointer",
            opacity: adGate.loading ? 0.65 : 1,
          }}
        >
          {adGate.loading ? "Membuka Halaman Sponsor..." : `Buka Akses ${hrs} Jam`}
        </button>

        {adGate.hasPendingNonce && (
          <button
            type="button"
            onClick={adGate.recheckStatus}
            className="tactile"
            title="Cek status akses"
            style={{
              minHeight: 42,
              padding: "0 12px",
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.16)",
              background: "#1B1E27",
              color: "#F4F4F5",
              fontSize: 12.5,
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              cursor: "pointer",
            }}
          >
            <RefreshCw size={14} />
            Cek Status
          </button>
        )}
      </div>
    </div>
  );
};

export const AdGateUnlockModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const adGate = useAdGate();
  if (!open || adGate.unlocked) return null;
  const hrs = Math.max(1, Math.round(adGate.durationSec / 3600));

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        background: "rgba(5, 6, 9, 0.78)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 420,
          borderRadius: 16,
          background: "#141821",
          border: "1px solid rgba(255,255,255,0.14)",
          padding: 22,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: "0.09em",
            color: "#E10600",
          }}
        >
          SPONSOR ACCESS
        </div>

        <div style={{ fontSize: 19, fontWeight: 700, color: "#F4F4F5" }}>
          Buka Semua Siaran {hrs} Jam
        </div>

        <div style={{ fontSize: 13, lineHeight: 1.55, color: "#A4A6B0" }}>
          Untuk menjaga server streaming tetap gratis, kunjungi halaman sponsor 1 kali di browser. Setelah tombol aktifkan ditekan, seluruh Live Stream dan Replay F1 serta MotoGP terbuka otomatis selama {hrs} jam.
        </div>

        <div style={{ fontSize: 12, fontWeight: 600, color: "#C8AC78" }}>
          Akun VIP dan Admin bebas iklan otomatis.
        </div>

        {adGate.hasPendingNonce && (
          <div
            style={{
              fontSize: 12,
              padding: "9px 12px",
              borderRadius: 10,
              background: "rgba(225, 6, 0, 0.12)",
              border: "1px solid rgba(225, 6, 0, 0.30)",
              color: "#FECACA",
            }}
          >
            Menunggu konfirmasi dari browser... Aplikasi akan terbuka otomatis begitu kamu menekan tombol aktifkan di halaman sponsor.
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
          <button
            type="button"
            onClick={adGate.launchSponsorGate}
            disabled={adGate.loading}
            className="tactile"
            style={{
              minHeight: 44,
              width: "100%",
              borderRadius: 10,
              border: "none",
              background: "#E10600",
              color: "#FFFFFF",
              fontSize: 13.5,
              fontWeight: 700,
              cursor: adGate.loading ? "not-allowed" : "pointer",
              opacity: adGate.loading ? 0.65 : 1,
            }}
          >
            {adGate.loading ? "Menyiapkan Halaman Sponsor..." : `Lanjut Buka ${hrs} Jam`}
          </button>

          <div style={{ display: "flex", gap: 8 }}>
            {adGate.hasPendingNonce && (
              <button
                type="button"
                onClick={adGate.recheckStatus}
                className="tactile"
                style={{
                  flex: 1,
                  minHeight: 40,
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "#1C202B",
                  color: "#F4F4F5",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Cek Status
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="tactile"
              style={{
                flex: 1,
                minHeight: 40,
                borderRadius: 10,
                border: "1px solid rgba(255,255,255,0.10)",
                background: "#101218",
                color: "#A4A6B0",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Nanti
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
