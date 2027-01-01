import React, { useCallback, useEffect, useRef, useState } from "react";
import { apiCall } from "../lib/api";
import {
  F1LiveStandingsResponse,
  F1RaceControlFullResponse,
  F1SectorsResponse,
  F1TelemetryResponse,
  F1TelemetrySample,
  F1TyresResponse,
  TrackingSessionResponse,
  TrackingWindowResponse,
  parseHexColor,
} from "../lib/types";
import { SolidTelemetryCard } from "./LiquidGlass";
import { TyreWheelIcon } from "./TyreIcon";
import { CircuitTelemetryCanvas, RaceControlStrip, TimingTowerList } from "./TelemetryMap";

const PIT_TABS = [
  "Radar & Tower",
  "Telemetry",
  "Ban & Strategi",
  "Sektor & Ideal",
  "Klasemen Live",
  "Race Control",
] as const;

function interpolateTelemetrySample(
  samples: F1TelemetrySample[],
  targetOffsetSec: number
): F1TelemetrySample | null {
  if (!samples || samples.length === 0) return null;
  if (samples.length === 1) return samples[0];
  const firstOff = samples[0].offset ?? 0;
  const lastOff = samples[samples.length - 1].offset ?? 0;
  if (targetOffsetSec <= firstOff) return samples[0];
  if (targetOffsetSec >= lastOff) return samples[samples.length - 1];

  // Binary search for sample bracketing targetOffsetSec
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if ((samples[mid].offset ?? 0) <= targetOffsetSec) lo = mid;
    else hi = mid;
  }
  const s0 = samples[lo];
  const s1 = samples[hi];
  const o0 = s0.offset ?? 0;
  const o1 = s1.offset ?? o0;
  const span = Math.max(0.001, o1 - o0);
  const t = Math.max(0, Math.min(1, (targetOffsetSec - o0) / span));

  const lerp = (a?: number, b?: number) => (a ?? 0) + ((b ?? a ?? 0) - (a ?? 0)) * t;
  return {
    offset: targetOffsetSec,
    speed: lerp(s0.speed, s1.speed),
    rpm: Math.round(lerp(s0.rpm, s1.rpm)),
    gear: t < 0.5 ? (s0.gear ?? 0) : (s1.gear ?? s0.gear ?? 0),
    throttle: lerp(s0.throttle, s1.throttle),
    brake: lerp(s0.brake, s1.brake),
    drs: t < 0.5 ? (s0.drs ?? 0) : (s1.drs ?? 0),
    drs_active: t < 0.5 ? Boolean(s0.drs_active) : Boolean(s1.drs_active),
  };
}

export const F1PitWallPanel: React.FC<{
  session: TrackingSessionResponse;
  windowData: TrackingWindowResponse | null;
  playbackOffsetSec: number;
  liveVideoSecProvider?: () => number;
  compact?: boolean;
}> = ({ session, windowData, playbackOffsetSec, liveVideoSecProvider, compact = true }) => {
  const [pitTab, setPitTab] = useState(0);
  const [standingsMode, setStandingsMode] = useState<0 | 1>(0);
  const [selectedDriver, setSelectedDriver] = useState("");
  const [loading, setLoading] = useState(false);

  const [sectors, setSectors] = useState<F1SectorsResponse | null>(null);
  const [tyres, setTyres] = useState<F1TyresResponse | null>(null);
  const [telemetry, setTelemetry] = useState<F1TelemetryResponse | null>(null);
  const [liveSample, setLiveSample] = useState<F1TelemetrySample | null>(null);
  const [liveStandings, setLiveStandings] = useState<F1LiveStandingsResponse | null>(null);
  const [raceControlFull, setRaceControlFull] = useState<F1RaceControlFullResponse | null>(null);

  const sessionKey = session.session_key || "";
  const currentLap = windowData?.current_lap ?? 0;
  const sessionYear = session.year || 2026;
  const introSec = session.saved_intro_seconds ?? session.auto_intro_seconds ?? 0;

  const telemetryRef = useRef(telemetry);
  telemetryRef.current = telemetry;
  const providerRef = useRef(liveVideoSecProvider);
  providerRef.current = liveVideoSecProvider;
  const fallbackRef = useRef(playbackOffsetSec);
  fallbackRef.current = playbackOffsetSec;
  const inflightTelRef = useRef(false);
  const lastFetchedRangeRef = useRef<{ drv: string; start: number; end: number; ts: number }>({
    drv: "",
    start: -999,
    end: -999,
    ts: 0,
  });

  // Reset cached insights when switching F1 sessions
  useEffect(() => {
    setSectors(null);
    setTyres(null);
    setTelemetry(null);
    setLiveSample(null);
    setLiveStandings(null);
    setRaceControlFull(null);
    setSelectedDriver("");
    lastFetchedRangeRef.current = { drv: "", start: -999, end: -999, ts: 0 };
  }, [sessionKey]);

  const computeCurrentOffset = useCallback(() => {
    const pSec = providerRef.current?.();
    const raw = pSec && pSec > 0.5 ? pSec : fallbackRef.current;
    return Math.max(0, raw - introSec);
  }, [introSec]);

  const loadSection = useCallback(
    async (section: string, driverOverride?: string, silent = false) => {
      if (!sessionKey) return;
      if (!silent) setLoading(true);
      try {
        if (section === "telemetry") {
          if (inflightTelRef.current) return;
          inflightTelRef.current = true;
          try {
            const drv = (
              driverOverride ||
              selectedDriver ||
              windowData?.leaderboard?.[0]?.tla ||
              "VER"
            ).toUpperCase();
            setSelectedDriver(drv);
            const curOff = computeCurrentOffset();
            const res = await apiCall<F1TelemetryResponse>("get_f1_telemetry", {
              session_key: sessionKey,
              driver: drv,
              offset: curOff,
              window: 38,
              mode: "replay",
            });
            const tr = res.drivers ? Object.values(res.drivers)[0] : undefined;
            if (tr?.samples && tr.samples.length > 0) {
              const firstO = tr.window_start ?? tr.samples[0].offset ?? curOff;
              const lastO = tr.window_end ?? tr.samples[tr.samples.length - 1].offset ?? curOff + 30;
              lastFetchedRangeRef.current = { drv, start: firstO, end: lastO, ts: Date.now() };
              setTelemetry(res);
              setLiveSample(interpolateTelemetrySample(tr.samples, curOff));
            } else {
              setTelemetry(res);
            }
          } finally {
            inflightTelRef.current = false;
          }
        } else if (section === "tyres") {
          const res = await apiCall<F1TyresResponse>("get_f1_tyres", {
            session_key: sessionKey,
            lap: currentLap,
          });
          setTyres(res);
        } else if (section === "sectors") {
          const res = await apiCall<F1SectorsResponse>("get_f1_sectors", {
            session_key: sessionKey,
            lap: currentLap,
          });
          setSectors(res);
        } else if (section === "standings") {
          const res = await apiCall<F1LiveStandingsResponse>("get_f1_live_standings", {
            session_key: sessionKey,
            year: sessionYear,
            lap: currentLap,
          });
          setLiveStandings(res);
        } else if (section === "race_control") {
          const res = await apiCall<F1RaceControlFullResponse>("get_f1_race_control", {
            session_key: sessionKey,
          });
          setRaceControlFull(res);
        }
      } catch {
        // silent fallback to existing state
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [sessionKey, currentLap, sessionYear, selectedDriver, windowData?.leaderboard, computeCurrentOffset]
  );

  // Trigger fetch on tab change AND automatically when lap changes so NO Pit-Wall tab goes stale!
  useEffect(() => {
    if (pitTab === 1) loadSection("telemetry");
    else if (pitTab === 2) loadSection("tyres", undefined, Boolean(tyres));
    else if (pitTab === 3) loadSection("sectors", undefined, Boolean(sectors));
    else if (pitTab === 4) loadSection("standings", undefined, Boolean(liveStandings));
    else if (pitTab === 5) loadSection("race_control", undefined, Boolean(raceControlFull));
  }, [pitTab, sessionKey, currentLap]);

  // 20fps Video-Synced Real-Time Telemetry Playback Loop + Automatic Rolling Buffer Prefetch!
  useEffect(() => {
    if (pitTab !== 1 || !sessionKey) return;
    const iv = window.setInterval(() => {
      const curOff = computeCurrentOffset();
      const tr = telemetryRef.current?.drivers
        ? Object.values(telemetryRef.current.drivers)[0]
        : undefined;
      if (tr?.samples && tr.samples.length > 0) {
        const interp = interpolateTelemetrySample(tr.samples, curOff);
        if (interp) setLiveSample(interp);
      }
      const rng = lastFetchedRangeRef.current;
      const needsRefetch =
        !rng.drv ||
        curOff < rng.start - 1.5 ||
        curOff > rng.end - 7.0 ||
        (Date.now() - rng.ts > 25000 && (!tr?.samples || tr.samples.length === 0));
      if (needsRefetch && !inflightTelRef.current) {
        loadSection("telemetry", selectedDriver || undefined, true);
      }
    }, 50); // 20 Hz smooth speedometer, throttle, brake, gear & RPM updates
    return () => window.clearInterval(iv);
  }, [pitTab, sessionKey, selectedDriver, computeCurrentOffset, loadSection]);

  const driversList = windowData?.leaderboard || [];
  const activeTrace = telemetry?.drivers ? Object.values(telemetry.drivers)[0] : undefined;
  const shownSample =
    liveSample ??
    (activeTrace?.samples?.length
      ? interpolateTelemetrySample(activeTrace.samples, computeCurrentOffset())
      : null);
  const rcMessages =
    raceControlFull?.messages && raceControlFull.messages.length > 0
      ? raceControlFull.messages
      : windowData?.race_control || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Horizontal Pit-Wall Sub-tabs */}
      <div
        className="scroll-area"
        style={{
          display: "flex",
          gap: 6,
          overflowX: "auto",
          paddingBottom: 2,
        }}
      >
        {PIT_TABS.map((label, idx) => {
          const active = pitTab === idx;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setPitTab(idx)}
              className="tactile"
              style={{
                borderRadius: 7,
                padding: "6px 10px",
                background: active ? "#E10600" : "#101216",
                border: `1px solid ${active ? "#FF241E" : "rgba(255,255,255,0.08)"}`,
                color: active ? "#FFFFFF" : "#A4A6B0",
                fontSize: 11,
                fontWeight: 700,
                whiteSpace: "nowrap",
                flexShrink: 0,
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Tab 0: Track Radar + Weather + DRS + 3-Phase SC + Enriched Timing Tower */}
      {pitTab === 0 && (
        <>
          <CircuitTelemetryCanvas
            session={session}
            windowData={windowData}
            playbackOffsetSec={playbackOffsetSec}
            liveVideoSecProvider={liveVideoSecProvider}
            compact={compact}
          />
          <RaceControlStrip events={windowData?.race_control || []} />
          <TimingTowerList
            leaderboard={driversList}
            compact={compact}
            selectedDriver={selectedDriver}
            onSelectDriver={(drv) => {
              setSelectedDriver(drv);
              setPitTab(1);
              loadSection("telemetry", drv);
            }}
          />
        </>
      )}

      {/* Tab 1: Real-Time 20Hz Video-Synced Driver Telemetry Inspector */}
      {pitTab === 1 && (
        <SolidTelemetryCard padding={10}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div
                className="font-mono-tech"
                style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1px", color: "#888A94" }}
              >
                DRIVER TELEMETRY · REAL-TIME SYNC
              </div>
              {shownSample && (
                <span className="font-mono-tech" style={{ fontSize: 9.5, color: "#22C55E", fontWeight: 700 }}>
                  LIVE 20Hz
                </span>
              )}
            </div>
            {driversList.length > 0 && (
              <div
                className="scroll-area"
                style={{ display: "flex", gap: 5, overflowX: "auto", paddingBottom: 2 }}
              >
                {driversList.slice(0, 20).map((d) => {
                  const tla = d.tla || d.number || "";
                  const active = selectedDriver.toUpperCase() === tla.toUpperCase();
                  const col = parseHexColor(d.color, "#E10600");
                  return (
                    <button
                      key={tla}
                      type="button"
                      onClick={() => {
                        lastFetchedRangeRef.current = { drv: "", start: -999, end: -999, ts: 0 };
                        loadSection("telemetry", tla);
                      }}
                      className="font-mono-tech tactile"
                      style={{
                        borderRadius: 6,
                        padding: "5px 8px",
                        background: active ? `${col}38` : "#101216",
                        border: `1px solid ${active ? col : "rgba(255,255,255,0.08)"}`,
                        color: "#FFFFFF",
                        fontSize: 10.5,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {tla}
                    </button>
                  );
                })}
              </div>
            )}

            {loading && !activeTrace ? (
              <div style={{ fontSize: 12, color: "#A4A6B0", padding: "12px 0" }}>
                Memuat telemetri real-time pembalap...
              </div>
            ) : !activeTrace || !shownSample ? (
              <div style={{ fontSize: 12, color: "#A4A6B0" }}>
                Pilih pembalap di atas untuk melihat Speed, RPM, Gear, Throttle, Brake, dan DRS secara real-time.
              </div>
            ) : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                  <MetricTile label="SPEED" value={`${Math.round(shownSample.speed ?? 0)} km/h`} />
                  <MetricTile label="GEAR" value={`G${shownSample.gear ?? 0}`} />
                  <MetricTile label="RPM" value={`${shownSample.rpm ?? 0}`} />
                  <MetricTile
                    label="DRS"
                    value={shownSample.drs_active ? "OPEN" : "OFF"}
                    accent={shownSample.drs_active ? "#22C55E" : "#888A94"}
                  />
                </div>
                <TelemetryProgressBar
                  label="THROTTLE (GAS)"
                  pct={Math.max(0, Math.min(100, shownSample.throttle ?? 0))}
                  color="#22C55E"
                />
                <TelemetryProgressBar
                  label="BRAKE (REM)"
                  pct={Math.max(0, Math.min(100, shownSample.brake ?? 0))}
                  color="#FF241E"
                />
                <div className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
                  Top Speed Buffer: {Math.round(activeTrace.max_speed ?? 0)} km/h ·{" "}
                  {activeTrace.sample_count ?? activeTrace.samples?.length ?? 0} sampel (3.7Hz interpolated)
                </div>
              </>
            )}
          </div>
        </SolidTelemetryCard>
      )}

      {/* Tab 2: Bayesian Tyre Strategy & Degradation */}
      {pitTab === 2 && (
        <SolidTelemetryCard padding={10}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div
              className="font-mono-tech"
              style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1px", color: "#888A94" }}
            >
              BAYESIAN TYRE STRATEGY & DEGRADATION
            </div>
            {!tyres ? (
              <div style={{ fontSize: 12, color: "#A4A6B0" }}>
                {loading ? "Memuat analisis degradasi ban..." : "Data strategi ban belum tersedia."}
              </div>
            ) : (
              <>
                {tyres.model && (
                  <div className="font-mono-tech" style={{ fontSize: 10, color: "#C8AC78" }}>
                    Abrasi: {tyres.model.track_abrasion ?? "-"} (
                    {(tyres.model.track_type || "MEDIUM").toUpperCase()}) · Kondisi:{" "}
                    {tyres.track_condition || "DRY"}
                  </div>
                )}
                {(tyres.drivers || []).map((d) => {
                  const h = d.bayesian_health;
                  const hCol = parseHexColor(h?.health_color, "#22C55E");
                  const tCol = parseHexColor(d.color, "#E10600");
                  return (
                    <div
                      key={d.code}
                      style={{
                        borderRadius: 6,
                        background: "#0B0C0F",
                        border: "1px solid rgba(255,255,255,0.08)",
                        padding: 8,
                        display: "flex",
                        flexDirection: "column",
                        gap: 5,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ width: 3, height: 13, background: tCol }} />
                          <span
                            className="font-mono-tech"
                            style={{ fontWeight: 700, fontSize: 11.5, color: "#F4F4F5" }}
                          >
                            {d.code}
                          </span>
                          <span className="font-mono-tech" style={{ fontSize: 9.5, color: "#888A94" }}>
                            {d.pit_stops_count ?? 0} pit
                          </span>
                        </div>
                        {h && (
                          <span
                            className="font-mono-tech"
                            style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, fontWeight: 700, color: hCol }}
                          >
                            <TyreWheelIcon compound={h.compound} size={16} />
                            L{h.laps_on_tyre ?? 0} · {h.health ?? 0}%
                          </span>
                        )}
                      </div>
                      {d.stints && d.stints.length > 0 && (
                        <div
                          style={{
                            display: "flex",
                            gap: 2,
                            height: 6,
                            borderRadius: 3,
                            overflow: "hidden",
                          }}
                        >
                          {d.stints.map((st, idx) => (
                            <div
                              key={idx}
                              title={`${st.compound} (${st.laps_in_stint ?? 1} lap)`}
                              style={{
                                flex: Math.max(1, st.laps_in_stint ?? 1),
                                background: parseHexColor(st.color, "#888A94"),
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </SolidTelemetryCard>
      )}

      {/* Tab 3: Sectors & Ideal Lap */}
      {pitTab === 3 && (
        <SolidTelemetryCard padding={10}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div
              className="font-mono-tech"
              style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1px", color: "#888A94" }}
            >
              SECTOR TIMES & IDEAL LAP
            </div>
            {!sectors ? (
              <div style={{ fontSize: 12, color: "#A4A6B0" }}>
                {loading ? "Memuat data sektor..." : "Data sektor belum tersedia."}
              </div>
            ) : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                  {(
                    [
                      ["sector1_s", "BEST S1"],
                      ["sector2_s", "BEST S2"],
                      ["sector3_s", "BEST S3"],
                    ] as const
                  ).map(([key, lbl]) => {
                    const holder = sectors.session_best_holders?.[key];
                    return (
                      <MetricTile
                        key={key}
                        label={`${lbl} (${holder?.holders?.[0] || "-"})`}
                        value={holder?.time_s != null ? holder.time_s.toFixed(3) : "-"}
                        accent="#C084FC"
                      />
                    );
                  })}
                </div>
                {(sectors.drivers || []).slice(0, 20).map((d) => (
                  <div
                    key={d.code}
                    className="font-mono-tech"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "38px 1fr 1fr 1fr auto",
                      alignItems: "center",
                      gap: 4,
                      borderRadius: 5,
                      background: "#0B0C0F",
                      padding: "5px 7px",
                      fontSize: 10,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: "#FFFFFF" }}>{d.code}</span>
                    <span style={{ color: secColor(d.sector1_status) }}>
                      {d.sector1_s != null ? d.sector1_s.toFixed(3) : "-"}
                    </span>
                    <span style={{ color: secColor(d.sector2_status) }}>
                      {d.sector2_s != null ? d.sector2_s.toFixed(3) : "-"}
                    </span>
                    <span style={{ color: secColor(d.sector3_status) }}>
                      {d.sector3_s != null ? d.sector3_s.toFixed(3) : "-"}
                    </span>
                    <span style={{ fontWeight: 700, color: "#C8AC78" }}>
                      {d.theoretical_best_fmt || d.best_lap_fmt || "-"}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </SolidTelemetryCard>
      )}

      {/* Tab 4: Live Projected WDC / WCC Standings */}
      {pitTab === 4 && (
        <SolidTelemetryCard padding={10}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {(["Pembalap (WDC)", "Konstruktor (WCC)"] as const).map((lbl, idx) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setStandingsMode(idx as 0 | 1)}
                  className="tactile"
                  style={{
                    borderRadius: 7,
                    padding: "7px 8px",
                    background: standingsMode === idx ? "#E10600" : "#101216",
                    color: "#FFFFFF",
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {!liveStandings ? (
              <div style={{ fontSize: 12, color: "#A4A6B0" }}>
                {loading ? "Memuat proyeksi klasemen live..." : "Data klasemen belum tersedia."}
              </div>
            ) : standingsMode === 0 ? (
              (liveStandings.drivers || []).slice(0, 20).map((d) => (
                <div
                  key={d.code}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                    borderRadius: 5,
                    background: "#0B0C0F",
                    padding: "6px 8px",
                  }}
                >
                  <span
                    className="font-mono-tech"
                    style={{ width: 26, fontSize: 10.5, fontWeight: 700, color: "#A4A6B0" }}
                  >
                    P{d.rank}
                  </span>
                  <span
                    style={{
                      width: 3,
                      height: 13,
                      background: parseHexColor(d.color, "#E10600"),
                    }}
                  />
                  <span
                    className="font-mono-tech"
                    style={{ width: 38, fontSize: 11.5, fontWeight: 700, color: "#FFFFFF" }}
                  >
                    {d.code}
                  </span>
                  <span
                    className="line-clamp-1"
                    style={{ flex: 1, fontSize: 11.5, color: "#A4A6B0" }}
                  >
                    {d.team}
                  </span>
                  {(d.race_points ?? 0) > 0 && (
                    <span className="font-mono-tech" style={{ fontSize: 10, color: "#22C55E" }}>
                      +{Math.round(d.race_points ?? 0)}
                    </span>
                  )}
                  <span
                    className="font-mono-tech"
                    style={{ fontSize: 11, fontWeight: 700, color: "#FFFFFF" }}
                  >
                    {Math.round(d.total_points ?? 0)} pts
                  </span>
                </div>
              ))
            ) : (
              (liveStandings.constructors || []).map((c) => (
                <div
                  key={c.team}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                    borderRadius: 5,
                    background: "#0B0C0F",
                    padding: "6px 8px",
                  }}
                >
                  <span
                    className="font-mono-tech"
                    style={{ width: 26, fontSize: 10.5, fontWeight: 700, color: "#A4A6B0" }}
                  >
                    P{c.rank}
                  </span>
                  <span
                    style={{
                      width: 3,
                      height: 13,
                      background: parseHexColor(c.color, "#E10600"),
                    }}
                  />
                  <span
                    className="line-clamp-1"
                    style={{ flex: 1, fontSize: 11.5, fontWeight: 600, color: "#FFFFFF" }}
                  >
                    {c.team}
                  </span>
                  {(c.race_points ?? 0) > 0 && (
                    <span className="font-mono-tech" style={{ fontSize: 10, color: "#22C55E" }}>
                      +{Math.round(c.race_points ?? 0)}
                    </span>
                  )}
                  <span
                    className="font-mono-tech"
                    style={{ fontSize: 11, fontWeight: 700, color: "#FFFFFF" }}
                  >
                    {Math.round(c.total_points ?? 0)} pts
                  </span>
                </div>
              ))
            )}
          </div>
        </SolidTelemetryCard>
      )}

      {/* Tab 5: Full FIA Race Control Feed */}
      {pitTab === 5 && (
        <SolidTelemetryCard topAccentColor="#EAB308" padding={10}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div
              className="font-mono-tech"
              style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1px", color: "#EAB308" }}
            >
              FIA RACE CONTROL FEED ({rcMessages.length})
            </div>
            {rcMessages.length === 0 ? (
              <div style={{ fontSize: 12, color: "#888A94" }}>Belum ada pesan Race Control.</div>
            ) : (
              rcMessages
                .slice(-30)
                .reverse()
                .map((rc, idx) => {
                  const sevCol =
                    rc.severity === "critical"
                      ? "#FF241E"
                      : rc.severity === "high"
                        ? "#F59E0B"
                        : rc.severity === "warn"
                          ? "#EAB308"
                          : "#A4A6B0";
                  return (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        gap: 8,
                        borderRadius: 6,
                        background: "#0B0C0F",
                        border: "1px solid rgba(255,255,255,0.08)",
                        padding: "7px 8px",
                      }}
                    >
                      {rc.lap != null && (
                        <span
                          className="font-mono-tech"
                          style={{ fontSize: 10, fontWeight: 700, color: sevCol, flexShrink: 0 }}
                        >
                          L{rc.lap}
                        </span>
                      )}
                      <span style={{ fontSize: 12, color: "#F4F4F5" }}>{rc.message}</span>
                    </div>
                  );
                })
            )}
          </div>
        </SolidTelemetryCard>
      )}
    </div>
  );
};

function secColor(status?: string): string {
  if (status === "session_best") return "#C084FC";
  if (status === "personal_best") return "#22C55E";
  return "#A4A6B0";
}

const MetricTile: React.FC<{ label: string; value: string; accent?: string }> = ({
  label,
  value,
  accent = "#F4F4F5",
}) => (
  <div
    style={{
      borderRadius: 7,
      background: "#0B0C0F",
      border: "1px solid rgba(255,255,255,0.08)",
      padding: "7px 6px",
      textAlign: "center",
    }}
  >
    <div className="font-mono-tech" style={{ fontSize: 8.5, color: "#888A94" }}>
      {label}
    </div>
    <div
      className="font-mono-tech"
      style={{ fontSize: 12, fontWeight: 700, color: accent, marginTop: 2 }}
    >
      {value}
    </div>
  </div>
);

const TelemetryProgressBar: React.FC<{ label: string; pct: number; color: string }> = ({
  label,
  pct,
  color,
}) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
    <div
      className="font-mono-tech"
      style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}
    >
      <span style={{ color: "#A4A6B0" }}>{label}</span>
      <span style={{ fontWeight: 700, color }}>{Math.round(pct)}%</span>
    </div>
    <div
      style={{
        height: 7,
        borderRadius: 4,
        background: "#101216",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: "100%",
          background: color,
          transition: "width 50ms linear",
        }}
      />
    </div>
  </div>
);
