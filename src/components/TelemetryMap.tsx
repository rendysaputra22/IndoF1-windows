import React, { useEffect, useRef } from "react";
import { AudioLines, Languages, Play, Volume2 } from "lucide-react";
import {
  LeaderboardEntry,
  RaceControlEntry,
  SafetyCarPosition,
  TeamRadioItem,
  TrackingSessionResponse,
  TrackingWindowResponse,
  parseHexColor,
} from "../lib/types";
import { SolidTelemetryCard, TelemetryEqualizerBars } from "./LiquidGlass";
import { TyreWheelIcon } from "./TyreIcon";

function interpolateDriversAtOffset(
  windowData: TrackingWindowResponse | null,
  offsetSec: number
): { drivers: Record<string, number[]>; safetyCar: SafetyCarPosition | null } {
  const frames = windowData?.frames || [];
  if (frames.length === 0) return { drivers: {}, safetyCar: null };
  if (frames.length === 1 || offsetSec <= frames[0].offset) {
    return { drivers: frames[0].drivers || {}, safetyCar: frames[0].safety_car || null };
  }
  if (offsetSec >= frames[frames.length - 1].offset) {
    const last = frames[frames.length - 1];
    return { drivers: last.drivers || {}, safetyCar: last.safety_car || null };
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

  let safetyCar: SafetyCarPosition | null = null;
  if (f0.safety_car && f1.safety_car) {
    safetyCar = {
      x: f0.safety_car.x + (f1.safety_car.x - f0.safety_car.x) * t,
      y: f0.safety_car.y + (f1.safety_car.y - f0.safety_car.y) * t,
      phase: f1.safety_car.phase || f0.safety_car.phase,
      label: f1.safety_car.label || f0.safety_car.label || "SC",
      alpha:
        (f0.safety_car.alpha ?? 1) +
        ((f1.safety_car.alpha ?? 1) - (f0.safety_car.alpha ?? 1)) * t,
    };
  } else {
    safetyCar = f0.safety_car || f1.safety_car || null;
  }

  return { drivers: result, safetyCar };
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
  const drsZones = session.track?.drs_zones || [];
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

          // DRS Zones (emerald green arcs)
          for (const zone of drsZones) {
            if (!zone.points || zone.points.length < 2) continue;
            ctx.beginPath();
            const zp0 = mapPt(zone.points[0]);
            ctx.moveTo(zp0.x, zp0.y);
            for (let zi = 1; zi < zone.points.length; zi++) {
              const zp = mapPt(zone.points[zi]);
              ctx.lineTo(zp.x, zp.y);
            }
            ctx.strokeStyle = "#22C55E";
            ctx.lineWidth = compact ? 3.2 : 3.8;
            ctx.stroke();
          }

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

          const { drivers: activeFrame, safetyCar } = interpolateDriversAtOffset(
            latestWindowRef.current,
            smoothOffset
          );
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

          // 3-Phase Safety Car GPS Marker
          if (safetyCar && (safetyCar.alpha ?? 1) > 0.05) {
            const scPos = mapPt([safetyCar.x, safetyCar.y]);
            const alpha = Math.max(0, Math.min(1, safetyCar.alpha ?? 1));
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.arc(scPos.x, scPos.y, dotOuter * 2.0, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(245, 158, 11, 0.30)";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(scPos.x, scPos.y, dotOuter * 1.15, 0, Math.PI * 2);
            ctx.fillStyle = "#F59E0B";
            ctx.fill();

            const scLbl = safetyCar.label || "SC";
            const scW = ctx.measureText(scLbl).width + 6;
            const scH = fontSize + 4;
            ctx.fillStyle = "rgba(245, 158, 11, 0.92)";
            ctx.beginPath();
            ctx.roundRect(scPos.x + 8, scPos.y - scH / 2, scW, scH, 3);
            ctx.fill();
            ctx.fillStyle = "#050506";
            ctx.fillText(scLbl, scPos.x + 11, scPos.y + 0.5);
            ctx.restore();
          }

          ctx.restore();
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [session, introSec, compact]);

  const statusCode = windowData?.track_status?.code || "";
  const flagCode = (windowData?.flag?.code || "GREEN").toUpperCase();
  const statusLabel =
    windowData?.track_status?.label || windowData?.flag?.label || "GREEN";
  const flagColor =
    statusCode === "5" || flagCode === "RED"
      ? "#FF241E"
      : statusCode === "4" ||
          statusCode === "6" ||
          statusCode === "7" ||
          flagCode === "SC" ||
          flagCode === "VSC"
        ? "#F59E0B"
        : statusCode === "2" || flagCode === "YELLOW"
          ? "#EAB308"
          : "#22C55E";
  const weather = windowData?.weather;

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
              {drsZones.length > 0 ? ` · ${drsZones.length} DRS` : ""}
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
            <span>{statusLabel}</span>
          </div>
        </div>

        {weather && (weather.track_temp || weather.air_temp) ? (
          <div
            className="font-mono-tech"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              alignItems: "center",
              justifyContent: "space-between",
              borderRadius: 6,
              background: "#0B0C0F",
              border: "1px solid rgba(255,255,255,0.07)",
              padding: "5px 8px",
              fontSize: 9.5,
              color: "#A4A6B0",
            }}
          >
            <span>AIR {Math.round(weather.air_temp ?? 0)}°C</span>
            <span>TRK {Math.round(weather.track_temp ?? 0)}°C</span>
            <span>HUM {Math.round(weather.humidity ?? 0)}%</span>
            <span>WND {(weather.wind_speed ?? 0).toFixed(1)} m/s</span>
            <span
              style={{
                fontWeight: 700,
                color:
                  weather.rain_state === "RAINING"
                    ? "#38BDF8"
                    : weather.rain_state === "DAMP"
                      ? "#F59E0B"
                      : "#22C55E",
              }}
            >
              {weather.rain_state || weather.track_condition || "DRY"}
            </span>
          </div>
        ) : null}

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

function sectorColor(status?: string): string {
  if (status === "session_best") return "#C084FC";
  if (status === "personal_best") return "#22C55E";
  return "#888A94";
}

export const TimingTowerList: React.FC<{
  leaderboard: LeaderboardEntry[];
  compact?: boolean;
  selectedDriver?: string;
  onSelectDriver?: (tla: string) => void;
}> = ({ leaderboard, compact = false, selectedDriver, onSelectDriver }) => (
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
        <span>TYRE / GAP</span>
      </div>
      {leaderboard.length === 0 ? (
        <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>Menunggu data timing pembalap...</div>
      ) : (
        leaderboard.slice(0, 20).map((row) => {
          const teamColor = parseHexColor(row.color, "#E10600");
          const tyreCol = parseHexColor(row.tyre_color, "#8C8C96");
          const healthCol = parseHexColor(row.tyre_health_color, "#22C55E");
          const isP1 = row.pos === 1 && !row.is_out;
          const isSelected = Boolean(
            selectedDriver &&
              row.tla &&
              selectedDriver.toUpperCase() === row.tla.toUpperCase()
          );
          const hasSectors = row.s1 != null || row.s2 != null || row.s3 != null;
          return (
            <div
              key={`${row.pos}_${row.number || row.tla}`}
              onClick={() => row.tla && onSelectDriver?.(row.tla)}
              className={onSelectDriver ? "tactile" : undefined}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 3,
                borderRadius: 5,
                background: isSelected
                  ? `${teamColor}26`
                  : isP1
                    ? "rgba(225,6,0,0.13)"
                    : "#0B0C0F",
                border: `1px solid ${
                  isSelected
                    ? teamColor
                    : isP1
                      ? "rgba(225,6,0,0.45)"
                      : "rgba(255,255,255,0.08)"
                }`,
                padding: compact ? "5px 7px" : "7px 8px",
                cursor: onSelectDriver ? "pointer" : "default",
                opacity: row.is_out ? 0.55 : 1,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span
                  className="font-mono-tech"
                  style={{
                    width: compact ? 26 : 30,
                    fontSize: compact ? 10 : 11,
                    fontWeight: 700,
                    color: row.is_out ? "#888A94" : isP1 ? "#FF241E" : "#A4A6B0",
                    flexShrink: 0,
                  }}
                >
                  {row.is_out ? "OUT" : `P${String(row.pos).padStart(2, "0")}`}
                </span>
                <span
                  style={{
                    width: 3,
                    height: compact ? 13 : 16,
                    background: teamColor,
                    flexShrink: 0,
                  }}
                />
                <span
                  className="font-mono-tech"
                  style={{
                    width: compact ? 34 : 40,
                    fontSize: compact ? 11 : 12,
                    fontWeight: 700,
                    color: "#F4F4F5",
                    flexShrink: 0,
                  }}
                >
                  {row.tla || `#${row.number}`}
                </span>
                {row.in_pit && (
                  <span
                    className="font-mono-tech"
                    style={{
                      fontSize: 8.5,
                      fontWeight: 700,
                      color: "#F59E0B",
                      background: "rgba(245,158,11,0.18)",
                      borderRadius: 3,
                      padding: "1px 4px",
                    }}
                  >
                    PIT
                  </span>
                )}
                {row.tyre_short && row.tyre_short !== "?" ? (
                  <span
                    className="font-mono-tech"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 9,
                      fontWeight: 700,
                      background: "#0B0C0F",
                      border: `1px solid ${tyreCol}66`,
                      borderRadius: 5,
                      padding: "2px 5px",
                    }}
                  >
                    <TyreWheelIcon compound={row.tyre || row.tyre_short} size={15} />
                    {row.tyre_life != null && row.tyre_life > 0 && (
                      <span style={{ color: "#A4A6B0", fontWeight: 500 }}>L{row.tyre_life}</span>
                    )}
                    {row.tyre_health != null && (
                      <span style={{ color: healthCol }}>{row.tyre_health}%</span>
                    )}
                  </span>
                ) : null}
                <span style={{ flex: 1 }} />
                <span
                  className="font-mono-tech"
                  style={{
                    fontSize: compact ? 10 : 11,
                    fontWeight: 600,
                    color: isP1 ? "#C8AC78" : "#F4F4F5",
                    whiteSpace: "nowrap",
                  }}
                >
                  {row.is_out ? "OUT" : isP1 ? "LEADER" : row.gap || row.interval || "-"}
                </span>
              </div>
              {hasSectors && (
                <div
                  className="font-mono-tech"
                  style={{
                    display: "flex",
                    gap: 8,
                    paddingLeft: compact ? 34 : 38,
                    fontSize: 9,
                  }}
                >
                  <span style={{ color: sectorColor(row.s1_status) }}>
                    S1 {row.s1 != null ? row.s1.toFixed(3) : "-"}
                  </span>
                  <span style={{ color: sectorColor(row.s2_status) }}>
                    S2 {row.s2 != null ? row.s2.toFixed(3) : "-"}
                  </span>
                  <span style={{ color: sectorColor(row.s3_status) }}>
                    S3 {row.s3 != null ? row.s3.toFixed(3) : "-"}
                  </span>
                </div>
              )}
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
