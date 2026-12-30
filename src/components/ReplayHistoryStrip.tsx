import React from "react";
import { History, Play, X } from "lucide-react";
import { proxyMediaUrl } from "../lib/api";
import { ReplayHistoryEntry, replayProgressFraction } from "../lib/history";
import { formatSeconds } from "../lib/types";

interface ReplayHistoryStripProps {
  title: string;
  entries: ReplayHistoryEntry[];
  onResume: (entry: ReplayHistoryEntry) => void;
  onRemove: (key: string) => void;
  onClearAll: () => void;
}

export const ReplayHistoryStrip: React.FC<ReplayHistoryStripProps> = ({
  title,
  entries,
  onResume,
  onRemove,
  onClearAll,
}) => {
  if (!entries.length) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
          <History size={16} color="#FF241E" style={{ flexShrink: 0 }} />
          <span
            className="font-display line-clamp-1"
            style={{ fontSize: 15, fontWeight: 700, color: "#F4F4F5" }}
          >
            {title}
          </span>
        </div>
        <button
          type="button"
          onClick={onClearAll}
          className="tactile"
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: "#A4A6B0",
            padding: "4px 8px",
            borderRadius: 6,
            flexShrink: 0,
          }}
        >
          Hapus Semua
        </button>
      </div>

      <div className="h-scroll" style={{ gap: 12, paddingBottom: 4 }}>
        {entries.map((entry) => {
          const isMotoGp = entry.sport === "motogp";
          const imgUrl = entry.image ? proxyMediaUrl(entry.image) : "";
          const pct = Math.max(3, Math.round(replayProgressFraction(entry) * 100));
          const timeBadge =
            entry.durationSec > 0
              ? `${formatSeconds(entry.positionSec)} / ${formatSeconds(entry.durationSec)}`
              : formatSeconds(entry.positionSec);

          return (
            <div
              key={entry.key}
              onClick={() => onResume(entry)}
              className="tactile"
              style={{
                width: "clamp(215px, 24vw, 260px)",
                flexShrink: 0,
                borderRadius: 12,
                overflow: "hidden",
                background: "#101216",
                border: "1px solid rgba(255,255,255,0.10)",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  height: 112,
                  background: isMotoGp
                    ? "linear-gradient(135deg, #261214 0%, #10131C 100%)"
                    : "linear-gradient(135deg, #1B1C24 0%, #0C0D12 100%)",
                }}
              >
                {imgUrl && (
                  <img
                    src={imgUrl}
                    alt={entry.title}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                )}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background:
                      "linear-gradient(180deg, rgba(5,5,6,0.28) 0%, rgba(5,5,6,0.82) 100%)",
                  }}
                />

                <div
                  style={{
                    position: "absolute",
                    top: 8,
                    left: 8,
                    right: 36,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    minWidth: 0,
                  }}
                >
                  <span
                    className="font-mono-tech"
                    style={{
                      fontSize: 9.5,
                      fontWeight: 700,
                      color: "#FFF",
                      background: isMotoGp ? "#D97706" : "#E10600",
                      borderRadius: 4,
                      padding: "2px 6px",
                      flexShrink: 0,
                    }}
                  >
                    {isMotoGp ? "MOTOGP" : "F1"}
                  </span>
                  <span
                    className="font-mono-tech line-clamp-1"
                    style={{
                      fontSize: 9.5,
                      fontWeight: 600,
                      color: "rgba(255,255,255,0.92)",
                      background: "rgba(5,5,6,0.72)",
                      borderRadius: 4,
                      padding: "2px 6px",
                    }}
                  >
                    {entry.session.replace(/_/g, " ").toUpperCase()}
                  </span>
                </div>

                <button
                  type="button"
                  title="Hapus dari riwayat"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(entry.key);
                  }}
                  style={{
                    position: "absolute",
                    top: 6,
                    right: 6,
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    background: "rgba(5,5,6,0.76)",
                    display: "grid",
                    placeItems: "center",
                    color: "rgba(255,255,255,0.86)",
                  }}
                >
                  <X size={12} />
                </button>

                <div
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    transform: "translate(-50%, -50%)",
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    background: "rgba(225,6,0,0.86)",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Play size={16} color="#FFF" fill="#FFF" />
                </div>

                <span
                  className="font-mono-tech"
                  style={{
                    position: "absolute",
                    right: 8,
                    bottom: 8,
                    fontSize: 9.5,
                    fontWeight: 700,
                    color: "#FFF",
                    background: "rgba(5,5,6,0.82)",
                    borderRadius: 4,
                    padding: "2px 6px",
                  }}
                >
                  {timeBadge}
                </span>

                {/* YouTube-style red progress bar */}
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: 3.5,
                    background: "rgba(255,255,255,0.22)",
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: "100%",
                      background: "#E10600",
                    }}
                  />
                </div>
              </div>

              <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: 2 }}>
                <div
                  className="font-display line-clamp-1"
                  style={{ fontSize: 13, fontWeight: 700, color: "#F4F4F5" }}
                >
                  {entry.title || `Round ${entry.round}`}
                </div>
                <div className="line-clamp-1" style={{ fontSize: 11, color: "#A4A6B0" }}>
                  {entry.subtitle || `Musim ${entry.year} · Round ${entry.round}`}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
