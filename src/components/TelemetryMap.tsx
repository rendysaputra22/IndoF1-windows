import React, { useEffect, useRef } from "react";
import { AudioLines, Languages, Play, Volume2 } from "lucide-react";
import {
  LeaderboardEntry,
  RaceControlEntry,
  TeamRadioItem,
  TrackingSessionResponse,
  TrackingWindowResponse,
  parseHexColor,
} from "../lib/types";
import { SolidTelemetryCard, TelemetryEqualizerBars } from "./LiquidGlass";

function interpolateDriversAtOffset(
  windowData: TrackingWindowResponse | null,
  offsetSec: number
): Record<string, number[]> {
  const frames = windowData?.frames || [];
  if (frames.length === 0) return {};
  if (frames.length === 1 || offsetSec <= frames[0].offset) return frames[0].drivers || {};
  if (offsetSec >= frames[frames.length - 1].offset) {
    return frames[frames.length - 1].drivers || {};
  }

  let idx = 0;
  while (idx < frames.length - 2 && frames[idx + 1].offset < offsetSec) {
    idx++;
  }
  const f0 = frames[idx];
  const f1 = frames[idx + 1];
  const span = Math.max(0.001, f1.offset - f0.offset);
  const t = Math.max(0, Math.min(1, (offsetSec - f0.offset) / span));

  const result: Record<string, number[]> = {};
  for (const [drv, xy0] of Object.entries(f0.drivers || {})) {
    const xy1 = f1.drivers?.[drv];
    if (xy0.length >= 2 && xy1 && xy1.length >= 2) {
      result[drv] = [xy0[0] + (xy1[0] - xy0[0]) * t, xy0[1] + (xy1[1] - xy0[1]) * t];
    } else {
      result[drv] = xy0;
    }
  }
  return result;
}

export const CircuitTelemetryCanvas: React.FC<{
  session: TrackingSessionResponse;
  windowData: TrackingWindowResponse | null;
  playbackOffsetSec: number;
  liveVideoSecProvider?: () => number;
  compact?: boolean;
}> = ({ session, windowData, playbackOffsetSec, liveVideoSecProvider, compact = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestWindowRef = useRef(windowData);
  latestWindowRef.current = windowData;
  const latestFallbackRef = useRef(playbackOffsetSec);
  latestFallbackRef.current = playbackOffsetSec;
  const latestProviderRef = useRef(liveVideoSecProvider);
  latestProviderRef.current = liveVideoSecProvider;

  const points = session.track?.points || [];
  const startPt = session.track?.start || [];
  const introSec = session.saved_intro_seconds ?? session.auto_intro_seconds ?? 0;

  useEffect(() => {
    if (points.length < 3) return;
    let rafId = 0;

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const cssW = Math.max(1, rect.width);
        const cssH = Math.max(1, rect.height);
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
          canvas.width = Math.round(cssW * dpr);
          canvas.height = Math.round(cssH * dpr);
        }

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, cssW, cssH);

          const pad = compact ? 12 : 18;
          const w = Math.max(1, cssW - pad * 2);
          const h = Math.max(1, cssH - pad * 2);
          const mapPt = (pt: number[]) => ({
            x: pad + Math.max(0, Math.min(1, pt[0] ?? 0.5)) * w,
            y: pad + Math.max(0, Math.min(1, pt[1] ?? 0.5)) * h,
          });

          // Track double stroke matching TelemetryMap.kt
          ctx.beginPath();
          const p0 = mapPt(points[0]);
          ctx.moveTo(p0.x, p0.y);
          for (let i = 1; i < points.length; i++) {
            const p = mapPt(points[i]);
            ctx.lineTo(p.x, p.y);
          }
          ctx.closePath();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          ctx.strokeStyle = "#20222A";
          ctx.lineWidth = compact ? 4.5 : 5.5;
          ctx.stroke();

          ctx.strokeStyle = "#606472";
          ctx.lineWidth = compact ? 1.6 : 2.0;
          ctx.stroke();

          const dotOuter = compact ? 4.2 : 5.0;
          const dotInner = compact ? 2.8 : 3.4;

          // Start/finish marker
          if (startPt.length >= 2) {
            const sp = mapPt(startPt);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, dotOuter * 0.9, 0, Math.PI * 2);
            ctx.fillStyle = "#FFFFFF";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, dotInner * 0.7, 0, Math.PI * 2);
            ctx.fillStyle = "#E10600";
            ctx.fill();
          }

          // Compute exact frame-locked offset
          const frames = latestWindowRef.current?.frames || [];
          const providerPos = latestProviderRef.current?.();
          const rawVideoSec =
            providerPos && providerPos > 0.5 ? providerPos : latestFallbackRef.current;
          let smoothOffset = Math.max(0, rawVideoSec - introSec);
          if (frames.length > 0) {
            smoothOffset = Math.max(
              frames[0].offset,
              Math.min(frames[frames.length - 1].offset, smoothOffset)
            );
          }

          const activeFrame = interpolateDriversAtOffset(latestWindowRef.current, smoothOffset);
          const fontSize = compact ? 8 : 9;
          ctx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
          ctx.textBaseline = "middle";

          for (const [drvNum, xy] of Object.entries(activeFrame)) {
            if (!xy || xy.length < 2) continue;
            const pos = mapPt(xy);
            const meta = session.drivers?.[drvNum];
            const drvColor = parseHexColor(meta?.color, "#E10600");

            ctx.beginPath();
            ctx.arc(pos.x, pos.y, dotOuter, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(5,5,6,0.93)";
            ctx.fill();

            ctx.beginPath();
            ctx.arc(pos.x, pos.y, dotInner, 0, Math.PI * 2);
            ctx.fillStyle = drvColor;
            ctx.fill();

            const tla = meta?.tla?.trim() || drvNum;
            const textW = ctx.measureText(tla).width;
            const pillW = textW + 6;
            const pillH = fontSize + 4;
            const gap = 4;

            let drawLeft = pos.x + dotOuter + gap;
            if (drawLeft + pillW > cssW) {
              drawLeft = Math.max(0, pos.x - dotOuter - gap - pillW);
            }
            const drawTop = Math.max(0, Math.min(cssH - pillH, pos.y - pillH / 2));

            ctx.fillStyle = "rgba(10,11,15,0.82)";
            ctx.beginPath();
            ctx.roundRect(drawLeft, drawTop, pillW, pillH, 2.5);
            ctx.fill();

            ctx.fillStyle = "#FFFFFF";
            ctx.fillText(tla, drawLeft + 3, drawTop + pillH / 2 + 0.5);
          }

          ctx.restore();
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [session, introSec, compact]);

  const flagCode = (windowData?.flag?.code || "GREEN").toUpperCase();
  const flagColor =
    flagCode === "YELLOW" || flagCode === "SC" || flagCode === "VSC"
      ? "#EAB308"
      : flagCode === "RED"
        ? "#FF241E"
        : "#22C55E";

  return (
    <SolidTelemetryCard padding={compact ? 8 : 12}>
      <div style={{ display: "flex", flexDirection: "column", gap: compact ? 6 : 10 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              className="font-display line-clamp-1"
              style={{
                fontSize: compact ? 12 : 14,
                fontWeight: 700,
                textTransform: "uppercase",
                color: "#F4F4F5",
              }}
            >
              {[session.gp_name, session.session_name].filter(Boolean).join(" · ")}
            </div>
            <div
              className="font-mono-tech"
              style={{ fontSize: compact ? 9.5 : 10.5, color: "#A4A6B0" }}
            >
              {session.total_laps && session.total_laps > 0
                ? `LAP ${windowData?.current_lap ?? 0} / ${session.total_laps}`
                : "TRACK RADAR LIVE"}
            </div>
          </div>

          <div
            className="chamfer-tag font-mono-tech"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              background: `${flagColor}29`,
              border: `1px solid ${flagColor}8C`,
              padding: compact ? "3px 6px" : "4px 9px",
              fontSize: compact ? 9 : 10,
              fontWeight: 700,
              color: "#F4F4F5",
              whiteSpace: "nowrap",
            }}
          >
            <span style={{ width: 5, height: 5, borderRadius: "50%", background: flagColor }} />
            <span>{windowData?.flag?.label || "GREEN"}</span>
          </div>
        </div>

        <div
          className="blueprint-grid"
          style={{
            width: "100%",
            aspectRatio: compact ? "4 / 3" : "16 / 10",
            borderRadius: 6,
            backgroundColor: "#050506",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: compact ? 8 : 14,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
          }}
        >
          {points.length >= 3 ? (
            <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
          ) : (
            <div style={{ fontSize: 12, color: "#888A94", textAlign: "center" }}>
              Peta sirkuit belum tersedia untuk sesi ini
            </div>
          )}
        </div>
      </div>
    </SolidTelemetryCard>
  );
};

export const TimingTowerList: React.FC<{
  leaderboard: LeaderboardEntry[];
  compact?: boolean;
}> = ({ leaderboard, compact = false }) => (
  <SolidTelemetryCard padding={compact ? 8 : 12}>
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div
        className="font-mono-tech"
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: "1px",
          color: "#888A94",
          marginBottom: 2,
        }}
      >
        <span>{compact ? "KLASEMEN LIVE" : "LIVE CLASSIFICATION · TIMING TOWER"}</span>
        <span>GAP</span>
      </div>
      {leaderboard.length === 0 ? (
        <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>Menunggu data timing pembalap...</div>
      ) : (
        leaderboard.slice(0, 20).map((row) => {
          const teamColor = parseHexColor(row.color, "#E10600");
          const isP1 = row.pos === 1;
          return (
            <div
              key={`${row.pos}_${row.number || row.tla}`}
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: 4,
                background: isP1 ? "rgba(225,6,0,0.13)" : "#0B0C0F",
                border: `1px solid ${isP1 ? "rgba(225,6,0,0.45)" : "rgba(255,255,255,0.08)"}`,
                padding: compact ? "5px 8px" : "7px 8px",
              }}
            >
              <span
                className="font-mono-tech"
                style={{
                  width: compact ? 28 : 32,
                  fontSize: compact ? 10 : 11,
                  fontWeight: 700,
                  color: isP1 ? "#FF241E" : "#A4A6B0",
                }}
              >
                P{String(row.pos).padStart(2, "0")}
              </span>
              <span
                style={{
                  width: 3,
                  height: compact ? 13 : 16,
                  background: teamColor,
                  marginRight: 7,
                  flexShrink: 0,
                }}
              />
              <span
                className="font-mono-tech"
                style={{
                  width: compact ? 36 : 44,
                  fontSize: compact ? 11 : 12,
                  fontWeight: 700,
                  color: "#F4F4F5",
                }}
              >
                {row.tla || `#${row.number}`}
              </span>
              {!compact ? (
                <span
                  className="line-clamp-1"
                  style={{ flex: 1, fontSize: 12, color: "#A4A6B0", paddingRight: 6 }}
                >
                  {row.team}
                </span>
              ) : (
                <span style={{ flex: 1 }} />
              )}
              <span
                className="font-mono-tech"
                style={{ fontSize: compact ? 10 : 11, fontWeight: 600, color: "#F4F4F5" }}
              >
                {row.gap || row.interval || "-"}
              </span>
            </div>
          );
        })
      )}
    </div>
  </SolidTelemetryCard>
);

export const RaceControlStrip: React.FC<{ events: RaceControlEntry[] }> = ({ events }) => {
  if (!events || events.length === 0) return null;
  return (
    <SolidTelemetryCard topAccentColor="#EAB308" padding={12}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div
          className="font-mono-tech"
          style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1px", color: "#EAB308" }}
        >
          FIA RACE CONTROL
        </div>
        {events
          .slice(-5)
          .reverse()
          .map((rc, idx) => (
            <div key={idx} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              {rc.lap != null && (
                <span
                  className="font-mono-tech"
                  style={{ fontSize: 10.5, fontWeight: 700, color: "#888A94" }}
                >
                  L{rc.lap}
                </span>
              )}
              <span style={{ fontSize: 12.5, color: "#F4F4F5" }}>{rc.message}</span>
            </div>
          ))}
      </div>
    </SolidTelemetryCard>
  );
};

export const TeamRadioListCard: React.FC<{
  radios: TeamRadioItem[];
  transcripts: Record<string, [string, string]>;
  playingKey: string | null;
  onPlayAudio: (item: TeamRadioItem) => void;
  onTranscribe: (item: TeamRadioItem) => void;
  compact?: boolean;
}> = ({ radios, transcripts, playingKey, onPlayAudio, onTranscribe, compact = false }) => (
  <SolidTelemetryCard padding={compact ? 8 : 12}>
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <AudioLines size={15} color="#FF241E" />
        <span
          className="font-mono-tech"
          style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1px", color: "#A4A6B0" }}
        >
          TEAM RADIO ({radios.length})
        </span>
      </div>

      {radios.length === 0 ? (
        <div style={{ fontSize: 12.5, color: "#888A94" }}>
          Belum ada klip Team Radio untuk sesi ini.
        </div>
      ) : (
        radios.slice(0, 15).map((item) => {
          const override = transcripts[item.key];
          const textEn = override?.[0]?.trim() || item.text || "";
          const textId = override?.[1]?.trim() || item.text_id || "";
          const teamColor = parseHexColor(item.color, "#E10600");
          const isPlayingThis = playingKey === item.key;

          return (
            <div
              key={item.key}
              style={{
                display: "flex",
                borderRadius: 6,
                overflow: "hidden",
                background: "#0B0C0F",
                border: `1px solid ${isPlayingThis ? `${teamColor}99` : "rgba(255,255,255,0.08)"}`,
              }}
            >
              <div style={{ width: 3, background: teamColor, flexShrink: 0 }} />
              <div
                style={{
                  flex: 1,
                  padding: compact ? 8 : 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 5,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    <span
                      className="font-mono-tech line-clamp-1"
                      style={{ fontSize: 11, fontWeight: 700, color: "#F4F4F5" }}
                    >
                      {compact
                        ? (item.tla || item.driver || "").toUpperCase()
                        : `${item.tla || ""} · ${item.team || ""}`.toUpperCase()}
                    </span>
                    {item.lap && item.lap > 0 ? (
                      <span className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
                        L{item.lap}
                      </span>
                    ) : null}
                    {isPlayingThis && <TelemetryEqualizerBars active barColor={teamColor} />}
                  </div>

                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    {item.url && (
                      <button
                        type="button"
                        onClick={() => onPlayAudio(item)}
                        className="tactile"
                        title="Putar Radio"
                        style={{
                          width: compact ? 34 : 40,
                          height: compact ? 34 : 40,
                          borderRadius: 6,
                          background: isPlayingThis ? "#C8AC78" : "#E10600",
                          color: isPlayingThis ? "#050506" : "#FFFFFF",
                          display: "grid",
                          placeItems: "center",
                        }}
                      >
                        {isPlayingThis ? <Volume2 size={17} /> : <Play size={17} fill="#fff" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onTranscribe(item)}
                      className="tactile"
                      title="Transkrip Radio"
                      style={{
                        width: compact ? 34 : 40,
                        height: compact ? 34 : 40,
                        borderRadius: 6,
                        background: "#17191F",
                        color: "#F4F4F5",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <Languages size={16} />
                    </button>
                  </div>
                </div>

                {textId && <div style={{ fontSize: 12.5, color: "#F4F4F5" }}>{textId}</div>}
                {textEn && textEn !== textId && (
                  <div style={{ fontSize: 12, color: "#888A94" }}>{textEn}</div>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  </SolidTelemetryCard>
);
