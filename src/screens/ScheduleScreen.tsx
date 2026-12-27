import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ScheduleNextEvent, ScheduleResponse } from "../lib/types";
import { StateFeedbackBox } from "../components/LiquidGlass";

interface ScheduleScreenProps {
  schedule: ScheduleResponse | null;
  scheduleLoading: boolean;
  scheduleError: string | null;
  onRefresh: () => void;
}

export const ScheduleScreen: React.FC<ScheduleScreenProps> = ({
  schedule,
  scheduleLoading,
  scheduleError,
  onRefresh,
}) => {
  const events = schedule?.events || [];
  const nextNameLower = (schedule?.next_event?.name || "").toLowerCase();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div
            className="font-display"
            style={{ fontWeight: 700, fontSize: 26, letterSpacing: "-0.6px", color: "#F4F4F5" }}
          >
            Kalender Balapan
          </div>
          <div style={{ fontSize: 13, color: "#A4A6B0" }}>
            Zona waktu WIB (UTC+7) · {events.length} agenda
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="tactile"
          style={{
            width: 42,
            height: 42,
            borderRadius: 10,
            background: "#101216",
            display: "grid",
            placeItems: "center",
            color: "#A4A6B0",
          }}
        >
          <RefreshCw size={17} />
        </button>
      </div>

      {/* Next Event Planner Banner */}
      {schedule?.next_event && <CalendarPlannerBanner event={schedule.next_event} />}

      {/* Session Legend */}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <LegendDot label="Race" color="#E10600" />
        <LegendDot label="Sprint" color="#A855F7" />
        <LegendDot label="Qualifying" color="#C8AC78" />
        <LegendDot label="Practice" color="#888A94" />
      </div>

      {scheduleLoading && events.length === 0 ? (
        <StateFeedbackBox loading loadingLabel="Memuat kalender Formula 1..." />
      ) : scheduleError && events.length === 0 ? (
        <StateFeedbackBox error={scheduleError} onRetry={onRefresh} />
      ) : events.length === 0 ? (
        <StateFeedbackBox
          empty
          emptyTitle="Jadwal belum tersedia"
          emptyDetail="Tekan tombol muat ulang untuk menyegarkan kalender."
          onRetry={onRefresh}
        />
      ) : (
        <div>
          {events.map((ev, idx) => {
            const isNext =
              (idx === 0 && !nextNameLower) ||
              (!!nextNameLower && nextNameLower.includes(ev.name.toLowerCase().slice(0, 12)));
            const dateShort = (ev.date || "").replace(", 2027", "").replace(", 2026", "");
            return (
              <div key={`${ev.index}_${ev.name}`}>
                <div
                  style={{
                    display: "flex",
                    gap: 12,
                    padding: "14px 0",
                    alignItems: "flex-start",
                  }}
                >
                  {/* Left Date & Round Rail */}
                  <div style={{ width: 66, flexShrink: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                    <span
                      className="font-mono-tech"
                      style={{
                        fontWeight: 700,
                        fontSize: 12,
                        color: isNext ? "#C8AC78" : "#F4F4F5",
                      }}
                    >
                      {ev.round != null ? `R${String(ev.round).padStart(2, "0")}` : "TEST"}
                    </span>
                    <span className="font-mono-tech line-clamp-2" style={{ fontSize: 10, color: "#888A94" }}>
                      {dateShort}
                    </span>
                  </div>

                  {/* Vertical Status Accent */}
                  <div
                    style={{
                      width: 2.5,
                      minHeight: ev.sessions?.length ? 58 : 40,
                      borderRadius: 2,
                      background: isNext
                        ? "#C8AC78"
                        : ev.has_sprint
                          ? "#A855F7"
                          : "rgba(255,255,255,0.08)",
                      flexShrink: 0,
                    }}
                  />

                  {/* Event Details */}
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span
                        className="font-display line-clamp-2"
                        style={{ fontWeight: 700, fontSize: 15.5, color: "#F4F4F5" }}
                      >
                        {ev.name}
                      </span>
                      {isNext && (
                        <span
                          className="font-mono-tech"
                          style={{
                            fontWeight: 700,
                            fontSize: 9,
                            color: "#C8AC78",
                            borderRadius: 4,
                            background: "rgba(200,172,120,0.12)",
                            padding: "2px 5px",
                          }}
                        >
                          NEXT
                        </span>
                      )}
                    </div>
                    <div className="line-clamp-1" style={{ fontSize: 12.5, color: "#A4A6B0" }}>
                      {ev.circuit}
                    </div>
                    {ev.sessions && ev.sessions.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
                        {ev.sessions.map((sess) => {
                          const low = sess.toLowerCase();
                          const col =
                            low === "race" || low.endsWith(" race")
                              ? "#E10600"
                              : low.includes("sprint")
                                ? "#A855F7"
                                : low.includes("qualif")
                                  ? "#C8AC78"
                                  : "#888A94";
                          return (
                            <span
                              key={sess}
                              style={{
                                borderRadius: 5,
                                background: `${col}29`,
                                padding: "3px 7px",
                                fontSize: 10.5,
                                fontWeight: 500,
                                color: col === "#888A94" ? "#A4A6B0" : "#F4F4F5",
                              }}
                            >
                              {sess}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                {idx < events.length - 1 && (
                  <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const CalendarPlannerBanner: React.FC<{ event: ScheduleNextEvent }> = ({ event }) => {
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [event.target_utc]);

  const targetMs = event.target_utc ? Date.parse(event.target_utc) || 0 : 0;
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div
      style={{
        borderRadius: 12,
        background: "linear-gradient(180deg, #171921 0%, #0E1015 100%)",
        border: "1px solid rgba(200,172,120,0.24)",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span
          className="font-mono-tech"
          style={{ fontWeight: 700, fontSize: 10, letterSpacing: "1.2px", color: "#C8AC78" }}
        >
          AGENDA BERIKUTNYA
        </span>
        <span className="font-mono-tech" style={{ fontSize: 11, color: "#A4A6B0" }}>
          {event.target_wib || event.date}
        </span>
      </div>
      <div>
        <div className="font-display" style={{ fontWeight: 700, fontSize: 20, color: "#F4F4F5" }}>
          {event.name}
        </div>
        <div style={{ fontSize: 13, color: "#A4A6B0" }}>{event.circuit}</div>
      </div>
      {targetMs > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {[
            { label: "HARI", val: pad(days) },
            { label: "JAM", val: pad(hours) },
            { label: "MNT", val: pad(mins) },
            { label: "DTK", val: pad(secs) },
          ].map((c) => (
            <div
              key={c.label}
              style={{
                borderRadius: 8,
                background: "#050506",
                padding: "8px 4px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <span className="font-mono-tech" style={{ fontWeight: 700, fontSize: 17, color: "#F4F4F5" }}>
                {c.val}
              </span>
              <span className="font-mono-tech" style={{ fontSize: 9, color: "#888A94" }}>
                {c.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const LegendDot: React.FC<{ label: string; color: string }> = ({ label, color }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
    <span style={{ width: 7, height: 7, borderRadius: "50%", background: color }} />
    <span style={{ fontSize: 11.5, color: "#A4A6B0" }}>{label}</span>
  </div>
);
