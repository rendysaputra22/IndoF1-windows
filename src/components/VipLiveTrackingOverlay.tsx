import React, { useEffect, useRef, useState } from "react";
import { Crown, Eye, Move, Sliders, X } from "lucide-react";
import {
  SafetyCarPosition,
  TrackingSessionResponse,
  TrackingWindowResponse,
  parseHexColor,
} from "../lib/types";

interface VipLiveTrackingOverlayProps {
  visible: boolean;
  isVip: boolean;
  session: TrackingSessionResponse | null;
  windowData: TrackingWindowResponse | null;
  playbackOffsetSec: number;
  liveVideoSecProvider?: () => number;
  syncAdjustSec: number;
  onSyncAdjustChange: (deltaSec: number) => void;
  onClose: () => void;
}

const STORAGE_KEY = "indof1_vip_hud_prefs_v1";

interface HudPrefs {
  x: number;
  y: number;
  scale: number;
  bgOpacity: number;
  showRadar: boolean;
  showTower: boolean;
  showWeather: boolean;
  showRaceControl: boolean;
  towerCount: number;
}

const DEFAULT_PREFS: HudPrefs = {
  x: 14,
  y: 14,
  scale: 0.92,
  bgOpacity: 0.0, // Default fully transparent (tembus pandang)
  showRadar: true,
  showTower: true,
  showWeather: true,
  showRaceControl: true,
  towerCount: 8,
};

function loadPrefs(): HudPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export const VipLiveTrackingOverlay: React.FC<VipLiveTrackingOverlayProps> = ({
  visible,
  isVip,
  session,
  windowData,
  playbackOffsetSec,
  liveVideoSecProvider,
  syncAdjustSec,
  onSyncAdjustChange,
  onClose,
}) => {
  const [prefs, setPrefs] = useState<HudPrefs>(() => loadPrefs());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const winRef = useRef(windowData);
  winRef.current = windowData;
  const fallbackRef = useRef(playbackOffsetSec);
  fallbackRef.current = playbackOffsetSec;
  const providerRef = useRef(liveVideoSecProvider);
  providerRef.current = liveVideoSecProvider;
  const syncAdjRef = useRef(syncAdjustSec);
  syncAdjRef.current = syncAdjustSec;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  // Transparent live radar renderer (60fps interpolated)
  useEffect(() => {
    if (!visible || !isVip || !prefs.showRadar || !session?.track?.points?.length) return;
    const points = session.track.points;
    const drsZones = session.track.drs_zones || [];
    const startPt = session.track.start || [];
    const introSec = session.saved_intro_seconds ?? session.auto_intro_seconds ?? 0;
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const cssW = Math.max(1, canvas.clientWidth);
        const cssH = Math.max(1, canvas.clientHeight);
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
          canvas.width = Math.round(cssW * dpr);
          canvas.height = Math.round(cssH * dpr);
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, cssW, cssH);
          const pad = 10;
          const w = Math.max(1, cssW - pad * 2);
          const h = Math.max(1, cssH - pad * 2);
          const mapPt = (pt: number[]) => ({
            x: pad + Math.max(0, Math.min(1, pt[0] ?? 0.5)) * w,
            y: pad + Math.max(0, Math.min(1, pt[1] ?? 0.5)) * h,
          });

          // Outline track with dark drop-shadow so it stays crisp over any bright video frame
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
          ctx.strokeStyle = "rgba(0,0,0,0.78)";
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,0.82)";
          ctx.lineWidth = 1.8;
          ctx.stroke();

          for (const z of drsZones) {
            if (!z.points || z.points.length < 2) continue;
            ctx.beginPath();
            const zp0 = mapPt(z.points[0]);
            ctx.moveTo(zp0.x, zp0.y);
            for (let i = 1; i < z.points.length; i++) {
              const zp = mapPt(z.points[i]);
              ctx.lineTo(zp.x, zp.y);
            }
            ctx.strokeStyle = "#22C55E";
            ctx.lineWidth = 3;
            ctx.stroke();
          }

          if (startPt.length >= 2) {
            const sp = mapPt(startPt);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 3.8, 0, Math.PI * 2);
            ctx.fillStyle = "#E10600";
            ctx.fill();
            ctx.strokeStyle = "#FFFFFF";
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }

          const frames = winRef.current?.frames || [];
          const pSec = providerRef.current?.();
          const basePos = pSec && pSec > 0.5 ? pSec : fallbackRef.current;
          let targetOff = Math.max(0, basePos - introSec + syncAdjRef.current);
          if (frames.length > 0) {
            targetOff = Math.max(frames[0].offset, Math.min(frames[frames.length - 1].offset, targetOff));
          }

          let drvMap: Record<string, number[]> = {};
          let sc: SafetyCarPosition | null = null;
          if (frames.length === 1) {
            drvMap = frames[0].drivers || {};
            sc = frames[0].safety_car || null;
          } else if (frames.length > 1) {
            let idx = 0;
            while (idx < frames.length - 2 && frames[idx + 1].offset < targetOff) idx++;
            const f0 = frames[idx];
            const f1 = frames[idx + 1];
            const t = Math.max(0, Math.min(1, (targetOff - f0.offset) / Math.max(0.001, f1.offset - f0.offset)));
            for (const [k, xy0] of Object.entries(f0.drivers || {})) {
              const xy1 = f1.drivers?.[k];
              drvMap[k] =
                xy0.length >= 2 && xy1 && xy1.length >= 2
                  ? [xy0[0] + (xy1[0] - xy0[0]) * t, xy0[1] + (xy1[1] - xy0[1]) * t]
                  : xy0;
            }
            sc = f1.safety_car || f0.safety_car || null;
          }

          ctx.font = '700 8px "IBM Plex Mono", monospace';
          ctx.textBaseline = "middle";
          for (const [num, xy] of Object.entries(drvMap)) {
            if (!xy || xy.length < 2) continue;
            const pt = mapPt(xy);
            const meta = session.drivers?.[num];
            const col = parseHexColor(meta?.color, "#E10600");
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(0,0,0,0.88)";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
            ctx.fillStyle = col;
            ctx.fill();
            const tla = meta?.tla || num;
            ctx.fillStyle = "#000000";
            ctx.fillText(tla, pt.x + 6, pt.y + 1);
            ctx.fillStyle = "#FFFFFF";
            ctx.fillText(tla, pt.x + 5, pt.y);
          }

          if (sc && (sc.alpha ?? 1) > 0.05) {
            const sp = mapPt([sc.x, sc.y]);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = "#F59E0B";
            ctx.fill();
            ctx.fillStyle = "#F59E0B";
            ctx.fillText(sc.label || "SC", sp.x + 7, sp.y);
          }
          ctx.restore();
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [visible, isVip, prefs.showRadar, session]);

  if (!visible) return null;

  if (!isVip) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "absolute",
          top: 16,
          right: 16,
          zIndex: 35,
          maxWidth: 290,
          borderRadius: 12,
          background: "rgba(10,11,15,0.86)",
          backdropFilter: "blur(10px)",
          border: "1px solid rgba(200,172,120,0.45)",
          padding: 14,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#C8AC78" }}>
            <Crown size={15} />
            <span className="font-mono-tech" style={{ fontSize: 10.5, fontWeight: 700 }}>
              FITUR VIP
            </span>
          </div>
          <button type="button" onClick={onClose} style={{ color: "#A4A6B0" }}>
            <X size={14} />
          </button>
        </div>
        <div style={{ fontSize: 12.5, color: "#F4F4F5", fontWeight: 600 }}>
          Overlay Live Tracking Transparan
        </div>
        <div style={{ fontSize: 11.5, color: "#A4A6B0", lineHeight: "17px" }}>
          Tampilkan Radar Sirkuit, Timing Tower, Cuaca, dan Race Control transparan di atas layar video dengan posisi & ukuran bebas atur. Khusus akun VIP INDOF1.
        </div>
      </div>
    );
  }

  const onDragStart = (e: React.MouseEvent) => {
    e.stopPropagation();
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: prefs.x,
      origY: prefs.y,
    };
    const onMove = (ev: MouseEvent) => {
      if (!draggingRef.current) return;
      const dx = ev.clientX - draggingRef.current.startX;
      const dy = ev.clientY - draggingRef.current.startY;
      setPrefs((p) => ({
        ...p,
        x: Math.max(4, Math.min(720, draggingRef.current!.origX + dx)),
        y: Math.max(4, Math.min(420, draggingRef.current!.origY + dy)),
      }));
    };
    const onUp = () => {
      draggingRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const leaderboard = windowData?.leaderboard || [];
  const weather = windowData?.weather;
  const latestRc = windowData?.race_control?.[windowData.race_control.length - 1];
  const shadowText: React.CSSProperties = {
    textShadow: "0 1px 4px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)",
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        position: "absolute",
        left: prefs.x,
        top: prefs.y,
        zIndex: 34,
        transform: `scale(${prefs.scale})`,
        transformOrigin: "top left",
        width: 248,
        borderRadius: 10,
        background: `rgba(5, 5, 6, ${prefs.bgOpacity})`,
        border: prefs.bgOpacity > 0.05 || settingsOpen ? "1px solid rgba(255,255,255,0.16)" : "none",
        padding: 6,
        display: "flex",
        flexDirection: "column",
        gap: 5,
        pointerEvents: "auto",
      }}
    >
      {/* Floating Drag Header */}
      <div
        onMouseDown={onDragStart}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 4,
          cursor: "grab",
          padding: "2px 4px",
          borderRadius: 6,
          background: "rgba(0,0,0,0.32)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 4, ...shadowText }}>
          <Move size={11} color="#C8AC78" />
          <span className="font-mono-tech" style={{ fontSize: 9.5, fontWeight: 700, color: "#FFFFFF" }}>
            VIP HUD · L{windowData?.current_lap ?? 0}
            {session?.total_laps ? `/${session.total_laps}` : ""}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            type="button"
            title="Atur HUD"
            onClick={(e) => {
              e.stopPropagation();
              setSettingsOpen((s) => !s);
            }}
            style={{ color: settingsOpen ? "#FF241E" : "#F4F4F5", padding: 2 }}
          >
            <Sliders size={11} />
          </button>
          <button
            type="button"
            title="Tutup HUD"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            style={{ color: "#F4F4F5", padding: 2 }}
          >
            <X size={11} />
          </button>
        </div>
      </div>

      {/* Customizer Drawer (Size, Transparency, Layers, Sync Offset) */}
      {settingsOpen && (
        <div
          style={{
            borderRadius: 8,
            background: "rgba(10,11,15,0.92)",
            border: "1px solid rgba(255,255,255,0.16)",
            padding: 8,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <label className="font-mono-tech" style={{ fontSize: 9.5, color: "#D4D4D8" }}>
            Ukuran HUD ({Math.round(prefs.scale * 100)}%)
            <input
              type="range"
              min={0.65}
              max={1.4}
              step={0.05}
              value={prefs.scale}
              onChange={(e) => setPrefs((p) => ({ ...p, scale: Number(e.target.value) }))}
              style={{ width: "100%" }}
            />
          </label>
          <label className="font-mono-tech" style={{ fontSize: 9.5, color: "#D4D4D8" }}>
            Background ({Math.round(prefs.bgOpacity * 100)}% {prefs.bgOpacity === 0 ? "Tembus Pandang" : ""})
            <input
              type="range"
              min={0}
              max={0.65}
              step={0.05}
              value={prefs.bgOpacity}
              onChange={(e) => setPrefs((p) => ({ ...p, bgOpacity: Number(e.target.value) }))}
              style={{ width: "100%" }}
            />
          </label>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
            <span className="font-mono-tech" style={{ fontSize: 9.5, color: "#C8AC78" }}>
              Sync: {syncAdjustSec >= 0 ? `+${syncAdjustSec}s` : `${syncAdjustSec}s`}
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                type="button"
                className="font-mono-tech"
                onClick={() => onSyncAdjustChange(syncAdjustSec - 2)}
                style={{ fontSize: 9, padding: "2px 5px", borderRadius: 4, background: "#17191F", color: "#fff" }}
              >
                -2s
              </button>
              <button
                type="button"
                className="font-mono-tech"
                onClick={() => onSyncAdjustChange(0)}
                style={{ fontSize: 9, padding: "2px 5px", borderRadius: 4, background: "#17191F", color: "#C8AC78" }}
              >
                0
              </button>
              <button
                type="button"
                className="font-mono-tech"
                onClick={() => onSyncAdjustChange(syncAdjustSec + 2)}
                style={{ fontSize: 9, padding: "2px 5px", borderRadius: 4, background: "#17191F", color: "#fff" }}
              >
                +2s
              </button>
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {(
              [
                ["showRadar", "Radar"],
                ["showTower", "Tower"],
                ["showWeather", "Cuaca"],
                ["showRaceControl", "RC"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, [k]: !p[k] }))}
                className="font-mono-tech"
                style={{
                  fontSize: 9,
                  padding: "3px 6px",
                  borderRadius: 4,
                  background: prefs[k] ? "#E10600" : "#17191F",
                  color: "#fff",
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Weather Strip (Transparent) */}
      {prefs.showWeather && weather && (weather.track_temp || weather.air_temp) ? (
        <div
          className="font-mono-tech"
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 9,
            fontWeight: 700,
            color: "#FFFFFF",
            padding: "0 4px",
            ...shadowText,
          }}
        >
          <span>AIR {Math.round(weather.air_temp ?? 0)}°</span>
          <span>TRK {Math.round(weather.track_temp ?? 0)}°</span>
          <span style={{ color: weather.rain_state === "RAINING" ? "#38BDF8" : "#22C55E" }}>
            {weather.rain_state || "DRY"}
          </span>
        </div>
      ) : null}

      {/* Transparent Track Radar */}
      {prefs.showRadar && session?.track?.points?.length ? (
        <div style={{ width: "100%", height: 112 }}>
          <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
        </div>
      ) : null}

      {/* Transparent Timing Tower */}
      {prefs.showTower && leaderboard.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {leaderboard.slice(0, prefs.towerCount).map((row) => (
            <div
              key={`${row.pos}_${row.tla}`}
              className="font-mono-tech"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                padding: "1px 4px",
                fontSize: 9.5,
                fontWeight: 700,
                color: "#FFFFFF",
                ...shadowText,
              }}
            >
              <span style={{ width: 16, color: row.pos === 1 ? "#C8AC78" : "#E4E4E7" }}>
                {row.is_out ? "X" : row.pos}
              </span>
              <span style={{ width: 2.5, height: 10, background: parseHexColor(row.color) }} />
              <span style={{ width: 30 }}>{row.tla || row.number}</span>
              {row.tyre_short && row.tyre_short !== "?" && (
                <span style={{ color: parseHexColor(row.tyre_color, "#ccc"), fontSize: 8.5 }}>
                  {row.tyre_short}
                  {row.tyre_health != null ? ` ${row.tyre_health}%` : ""}
                </span>
              )}
              <span style={{ flex: 1 }} />
              <span style={{ color: row.pos === 1 ? "#C8AC78" : "#FFFFFF" }}>
                {row.pos === 1 ? "LDR" : row.gap || row.interval || "-"}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Transparent Race Control ticker */}
      {prefs.showRaceControl && latestRc?.message && (
        <div
          className="font-mono-tech line-clamp-2"
          style={{
            fontSize: 8.5,
            fontWeight: 700,
            color: "#FACC15",
            padding: "2px 4px",
            ...shadowText,
          }}
        >
          RC: {latestRc.message}
        </div>
      )}
    </div>
  );
};

export const VipHudBadgeButton: React.FC<{ active: boolean; onClick: () => void }> = ({
  active,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="tactile font-mono-tech"
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 5,
      borderRadius: 7,
      padding: "5px 9px",
      background: active ? "rgba(225,6,0,0.9)" : "rgba(16,18,22,0.85)",
      border: `1px solid ${active ? "#FF241E" : "rgba(200,172,120,0.45)"}`,
      color: active ? "#FFFFFF" : "#C8AC78",
      fontSize: 10,
      fontWeight: 700,
    }}
  >
    <Eye size={12} />
    <span>HUD VIP</span>
  </button>
);
