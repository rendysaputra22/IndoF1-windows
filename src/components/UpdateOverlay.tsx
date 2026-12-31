import React from "react";
import { AlertTriangle, CheckCircle2, Download, ShieldCheck } from "lucide-react";
import { WindowsUpdateInfo } from "../lib/api";

export type AppUpdateUiState =
  | { kind: "idle" }
  | { kind: "available"; info: WindowsUpdateInfo }
  | {
      kind: "downloading";
      info: WindowsUpdateInfo;
      downloadedBytes: number;
      totalBytes: number;
      progress: number;
    }
  | { kind: "verifying"; info: WindowsUpdateInfo }
  | { kind: "ready"; info: WindowsUpdateInfo; filePath: string }
  | { kind: "error"; info: WindowsUpdateInfo; message: string };

interface UpdateOverlayProps {
  state: AppUpdateUiState;
  onStartUpdate: () => void;
  onApplyUpdate: (filePath: string) => void;
  onDismiss: () => void;
}

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UpdateOverlay: React.FC<UpdateOverlayProps> = ({
  state,
  onStartUpdate,
  onApplyUpdate,
  onDismiss,
}) => {
  if (state.kind === "idle") return null;

  const info = state.info;
  const mandatory = true; // Force update: tidak ada tombol Nanti Saja
  const sizeMb = formatMb(info.file_size_bytes);
  const nextVerLabel = info.latest_version || `v${info.latest_version_code}`;

  return (
    <div
      onClick={() => {
        if (!mandatory && state.kind === "available") onDismiss();
      }}
      className="animate-fade-in"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 95,
        background: "rgba(5, 5, 6, 0.84)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-pop"
        style={{
          width: "100%",
          maxWidth: 460,
          borderRadius: 18,
          background: "linear-gradient(180deg, rgba(23,25,32,0.98) 0%, rgba(12,13,18,0.99) 100%)",
          border: "1px solid rgba(255,255,255,0.18)",
          boxShadow: "0 24px 64px rgba(0,0,0,0.8)",
          padding: 22,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {/* Header Row: Motorsport accent bar + status + version pill */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                width: 3.5,
                height: 20,
                borderRadius: 2,
                background: "#E10600",
              }}
            />
            {state.kind === "error" ? (
              <AlertTriangle size={19} color="#EAB308" />
            ) : state.kind === "ready" ? (
              <CheckCircle2 size={19} color="#22C55E" />
            ) : (
              <ShieldCheck size={19} color="#FF241E" />
            )}
            <span
              className="font-mono-tech"
              style={{
                fontWeight: 700,
                fontSize: 11,
                letterSpacing: "1px",
                color: "#C8AC78",
              }}
            >
              {mandatory ? "UPDATE WAJIB" : "UPDATE TERSEDIA"}
            </span>
          </div>

          <div
            className="font-mono-tech"
            style={{
              borderRadius: 6,
              background: "#17191F",
              border: "1px solid rgba(255,255,255,0.08)",
              padding: "4px 8px",
              fontSize: 10,
              fontWeight: 700,
              color: "#F4F4F5",
            }}
          >
            v{info.current_version_name} → v{nextVerLabel.replace(/^v/i, "")}
          </div>
        </div>

        {/* Title & Package Size */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div className="font-display" style={{ fontWeight: 700, fontSize: 19, color: "#F4F4F5" }}>
            {info.title || `Pembaruan INDOF1 Desktop v${nextVerLabel.replace(/^v/i, "")}`}
          </div>
          {(sizeMb || info.file_name) && (
            <div className="font-mono-tech" style={{ fontSize: 11, color: "#888A94" }}>
              {[info.file_name, sizeMb ? `Ukuran: ${sizeMb}` : ""].filter(Boolean).join(" · ")}
            </div>
          )}
        </div>

        {/* Release Notes */}
        {info.release_notes && (
          <div
            className="scroll-area"
            style={{
              maxHeight: 160,
              borderRadius: 10,
              background: "#050506",
              border: "1px solid rgba(255,255,255,0.08)",
              padding: 12,
              fontSize: 13,
              lineHeight: "19px",
              color: "#A4A6B0",
              whiteSpace: "pre-wrap",
            }}
          >
            {info.release_notes}
          </div>
        )}

        <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />

        {/* Dynamic State Actions */}
        {state.kind === "available" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button
              type="button"
              onClick={onStartUpdate}
              className="tactile"
              style={{
                width: "100%",
                minHeight: 46,
                borderRadius: 10,
                background: "#E10600",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <Download size={17} />
              <span>Update & Install Sekarang</span>
            </button>

            {!mandatory && (
              <button
                type="button"
                onClick={onDismiss}
                className="tactile"
                style={{
                  width: "100%",
                  minHeight: 42,
                  borderRadius: 10,
                  background: "#17191F",
                  color: "#A4A6B0",
                  fontWeight: 500,
                  fontSize: 13,
                }}
              >
                Nanti Saja
              </button>
            )}
          </div>
        )}

        {state.kind === "downloading" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: "#F4F4F5" }}>
                Mengunduh pembaruan...
              </span>
              <span className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: "#C8AC78" }}>
                {Math.round(Math.max(0, Math.min(100, state.progress * 100)))}% (
                {formatMb(state.downloadedBytes) || "0.0 MB"} /{" "}
                {formatMb(state.totalBytes) || "..."})
              </span>
            </div>
            <div
              style={{
                width: "100%",
                height: 6,
                borderRadius: 999,
                background: "rgba(255,255,255,0.10)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${Math.max(2, Math.min(100, state.progress * 100))}%`,
                  height: "100%",
                  background: "#E10600",
                  transition: "width 120ms linear",
                }}
              />
            </div>
            {!mandatory && (
              <button
                type="button"
                onClick={onDismiss}
                className="tactile"
                style={{
                  width: "100%",
                  minHeight: 40,
                  borderRadius: 10,
                  background: "#17191F",
                  color: "#A4A6B0",
                  fontSize: 13,
                }}
              >
                Batalkan Unduhan
              </button>
            )}
          </div>
        )}

        {state.kind === "verifying" && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              padding: "10px 0",
            }}
          >
            <span
              className="animate-spin-fast"
              style={{
                width: 18,
                height: 18,
                border: "2px solid rgba(255,255,255,0.18)",
                borderTopColor: "#C8AC78",
                borderRadius: "50%",
              }}
            />
            <span style={{ fontSize: 13, color: "#F4F4F5" }}>
              Memverifikasi keaslian paket (SHA-256)...
            </span>
          </div>
        )}

        {state.kind === "ready" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 12.5, lineHeight: "18px", color: "#A4A6B0" }}>
              Paket update terverifikasi (SHA-256 cocok). Installer Windows sedang dijalankan dan aplikasi lama akan tertutup otomatis.
            </div>
            <button
              type="button"
              onClick={() => onApplyUpdate(state.filePath)}
              className="tactile"
              style={{
                width: "100%",
                minHeight: 46,
                borderRadius: 10,
                background: "#E10600",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              Install Sekarang
            </button>
          </div>
        )}

        {state.kind === "error" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 12.5, lineHeight: "18px", color: "#EAB308" }}>
              {state.message}
            </div>
            <button
              type="button"
              onClick={onStartUpdate}
              className="tactile"
              style={{
                width: "100%",
                minHeight: 46,
                borderRadius: 10,
                background: "#E10600",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              Coba Unduh Ulang
            </button>
            {!mandatory && (
              <button
                type="button"
                onClick={onDismiss}
                className="tactile"
                style={{
                  width: "100%",
                  minHeight: 40,
                  borderRadius: 10,
                  background: "#17191F",
                  color: "#A4A6B0",
                  fontSize: 13,
                }}
              >
                Tutup
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
