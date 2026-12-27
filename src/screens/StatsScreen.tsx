import React, { useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { proxyMediaUrl } from "../lib/api";
import { StatsResponse, parseHexColor } from "../lib/types";
import { GlassSegmentTabBar, StateFeedbackBox } from "../components/LiquidGlass";

interface StatsScreenProps {
  statsYear: number;
  stats: StatsResponse | null;
  statsLoading: boolean;
  statsError: string | null;
  onSelectYear: (year: number) => void;
  onRefresh: () => void;
}

export const StatsScreen: React.FC<StatsScreenProps> = ({
  statsYear,
  stats,
  statsLoading,
  statsError,
  onSelectYear,
  onRefresh,
}) => {
  const [tabIdx, setTabIdx] = useState(0);
  const [driverSearch, setDriverSearch] = useState("");

  const years = stats?.years?.length ? stats.years : [2026, 2025, 2024];
  const drivers = stats?.drivers || [];
  const constructors = stats?.constructors || [];
  const results = stats?.results || [];

  const maxDriverPts = Math.max(1, ...drivers.map((d) => d.points || 0));
  const maxConstructorPts = Math.max(1, ...constructors.map((c) => c.points || 0));

  const filteredDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter(
      (d) =>
        (d.full_name || d.name || "").toLowerCase().includes(q) ||
        (d.code || "").toLowerCase().includes(q) ||
        (d.team || "").toLowerCase().includes(q)
    );
  }, [drivers, driverSearch]);

  const dLead = drivers[0];
  const cLead = constructors[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div
            className="font-display"
            style={{ fontWeight: 700, fontSize: 26, letterSpacing: "-0.6px", color: "#F4F4F5" }}
          >
            Klasemen & Statistik
          </div>
          <div style={{ fontSize: 13, color: "#A4A6B0" }}>
            Kejuaraan Dunia Formula 1 {statsYear}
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

      {/* Year Pills */}
      <div className="h-scroll" style={{ gap: 8 }}>
        {years.map((yr) => {
          const selected = yr === statsYear;
          return (
            <button
              key={yr}
              type="button"
              onClick={() => onSelectYear(yr)}
              className="tactile font-mono-tech"
              style={{
                minHeight: 38,
                borderRadius: 999,
                padding: "8px 16px",
                background: selected ? "#F4F4F5" : "#101216",
                color: selected ? "#050506" : "#A4A6B0",
                fontSize: 12,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {yr}
            </button>
          );
        })}
      </div>

      {/* 2x2 Championship Summary */}
      {stats && (drivers.length > 0 || constructors.length > 0) && (
        <div
          className="editorial-panel"
          style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <MetricCell
              label="Pemimpin Pembalap"
              value={dLead?.full_name || dLead?.name || "-"}
              meta={dLead ? `${Math.round(dLead.points)} PTS · ${dLead.wins} menang` : "-"}
              metaColor="#C8AC78"
            />
            <MetricCell
              label="Pemimpin Konstruktor"
              value={cLead?.name || "-"}
              meta={cLead ? `${Math.round(cLead.points)} PTS · ${cLead.wins} menang` : "-"}
              metaColor={parseHexColor(cLead?.color, "#E10600")}
            />
          </div>
          <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <MetricCell
              label="Seri Selesai"
              value={`${results.length} Grand Prix`}
              meta={`Musim ${stats.year}`}
              metaColor="#A4A6B0"
            />
            <MetricCell
              label="Grid Aktif"
              value={`${drivers.length} Pembalap`}
              meta={`${constructors.length} Konstruktor`}
              metaColor="#A4A6B0"
            />
          </div>
        </div>
      )}

      <GlassSegmentTabBar
        tabs={["Pembalap", "Konstruktor", "Hasil GP"]}
        selectedIndex={tabIdx}
        onSelect={setTabIdx}
      />

      {statsLoading && !stats ? (
        <StateFeedbackBox loading loadingLabel={`Memuat klasemen musim ${statsYear}...`} />
      ) : statsError && !stats ? (
        <StateFeedbackBox error={statsError} onRetry={onRefresh} />
      ) : stats ? (
        tabIdx === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ position: "relative" }}>
              <Search
                size={16}
                color="#888A94"
                style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}
              />
              <input
                className="indof1-input"
                value={driverSearch}
                onChange={(e) => setDriverSearch(e.target.value)}
                placeholder="Cari pembalap, kode (VER, ANT), atau tim..."
                style={{ paddingLeft: 36 }}
              />
            </div>

            {filteredDrivers.length === 0 ? (
              <StateFeedbackBox
                empty
                emptyTitle="Pembalap tidak ditemukan"
                emptyDetail="Coba kata kunci lain atau kosongkan pencarian."
              />
            ) : (
              <>
                <div
                  className="font-mono-tech"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 10,
                    fontWeight: 600,
                    color: "#888A94",
                    padding: "0 4px",
                  }}
                >
                  <span>POS · PEMBALAP</span>
                  <span>PTS / GAP</span>
                </div>
                {filteredDrivers.map((d) => {
                  const accent = parseHexColor(d.team_color, "#E10600");
                  const ratio = Math.max(2, Math.min(100, (d.points / maxDriverPts) * 100));
                  return (
                    <div key={`d_${d.driver_id}_${d.rank}`}>
                      <div style={{ padding: "11px 0", display: "flex", flexDirection: "column", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span
                            className="font-mono-tech"
                            style={{
                              width: 24,
                              fontWeight: 700,
                              fontSize: 14,
                              color: d.rank === 1 ? "#C8AC78" : "#A4A6B0",
                            }}
                          >
                            {String(d.rank).padStart(2, "0")}
                          </span>
                          <span
                            style={{
                              width: 3,
                              height: 38,
                              borderRadius: 2,
                              background: accent,
                              flexShrink: 0,
                            }}
                          />
                          {d.portrait && (
                            <img
                              src={proxyMediaUrl(d.portrait)}
                              alt={d.full_name || d.name}
                              style={{
                                width: 38,
                                height: 42,
                                borderRadius: 6,
                                objectFit: "cover",
                                objectPosition: "top",
                                background: "#101216",
                                flexShrink: 0,
                              }}
                            />
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="line-clamp-1" style={{ fontWeight: 600, fontSize: 14.5, color: "#F4F4F5" }}>
                              {d.full_name || d.name}
                            </div>
                            <div className="line-clamp-1" style={{ fontSize: 11.5, color: "#A4A6B0" }}>
                              {d.team} · #{d.number} · {d.wins}W {d.poles}P
                            </div>
                          </div>
                          <div style={{ textAlign: "right", flexShrink: 0 }}>
                            <div className="font-mono-tech" style={{ fontWeight: 700, fontSize: 17, color: "#F4F4F5" }}>
                              {Math.round(d.points)}
                            </div>
                            <div
                              className="font-mono-tech"
                              style={{ fontSize: 10, color: d.rank === 1 ? "#C8AC78" : "#888A94" }}
                            >
                              {d.rank === 1 ? "LEAD" : `-${Math.round(d.gap)}`}
                            </div>
                          </div>
                        </div>
                        <div style={{ height: 3, borderRadius: 2, background: "#101216", overflow: "hidden" }}>
                          <div style={{ width: `${ratio}%`, height: "100%", background: accent }} />
                        </div>
                      </div>
                      <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
                    </div>
                  );
                })}
              </>
            )}
          </div>
        ) : tabIdx === 1 ? (
          constructors.length === 0 ? (
            <StateFeedbackBox
              empty
              emptyTitle="Belum ada klasemen konstruktor"
              emptyDetail={`Data tim untuk musim ${statsYear} belum tersedia.`}
            />
          ) : (
            <div className="desktop-cards-2col">
              {constructors.map((c) => {
                const accent = parseHexColor(c.color, "#E10600");
                const ratio = Math.max(2, Math.min(100, (c.points / maxConstructorPts) * 100));
                return (
                  <div
                    key={`c_${c.constructor_id}_${c.rank}`}
                    style={{
                      borderRadius: 12,
                      background: "linear-gradient(180deg, #15171E 0%, #0E1014 100%)",
                      padding: 14,
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span
                        className="font-mono-tech"
                        style={{
                          width: 24,
                          fontWeight: 700,
                          fontSize: 14,
                          color: c.rank === 1 ? "#C8AC78" : "#A4A6B0",
                        }}
                      >
                        {String(c.rank).padStart(2, "0")}
                      </span>
                      <span style={{ width: 3, height: 34, borderRadius: 2, background: accent }} />
                      {c.logo && (
                        <img
                          src={proxyMediaUrl(c.logo)}
                          alt={c.name}
                          style={{ width: 32, height: 32, objectFit: "contain" }}
                        />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="font-display line-clamp-1" style={{ fontWeight: 700, fontSize: 16, color: "#F4F4F5" }}>
                          {c.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: "#A4A6B0" }}>
                          {c.wins} menang · {c.podiums} podium · {c.poles} pole
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="font-mono-tech" style={{ fontWeight: 700, fontSize: 18, color: "#F4F4F5" }}>
                          {Math.round(c.points)}
                        </div>
                        <div className="font-mono-tech" style={{ fontSize: 9.5, color: "#888A94" }}>
                          PTS
                        </div>
                      </div>
                    </div>

                    <div style={{ height: 3, borderRadius: 2, background: "#050506", overflow: "hidden" }}>
                      <div style={{ width: `${ratio}%`, height: "100%", background: accent }} />
                    </div>

                    {c.car_image && (
                      <img
                        src={proxyMediaUrl(c.car_image)}
                        alt={`Mobil ${c.name}`}
                        style={{ width: "100%", height: 58, objectFit: "contain" }}
                      />
                    )}

                    {c.drivers && c.drivers.length > 0 && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                        {c.drivers.slice(0, 2).map((drv, idx) => (
                          <div
                            key={idx}
                            style={{
                              borderRadius: 8,
                              background: "#0B0C0F",
                              padding: 8,
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            {drv.portrait && (
                              <img
                                src={proxyMediaUrl(drv.portrait)}
                                alt={drv.full_name || drv.name}
                                style={{
                                  width: 30,
                                  height: 34,
                                  borderRadius: 4,
                                  objectFit: "cover",
                                  objectPosition: "top",
                                }}
                              />
                            )}
                            <div>
                              <div className="font-mono-tech" style={{ fontWeight: 700, fontSize: 11, color: "#F4F4F5" }}>
                                {drv.code || (drv.name || "").slice(0, 3).toUpperCase()}
                              </div>
                              <div className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
                                {Math.round(drv.points)} PTS
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : results.length === 0 ? (
          <StateFeedbackBox
            empty
            emptyTitle="Belum ada hasil balapan"
            emptyDetail="Hasil Grand Prix akan muncul setelah seri selesai."
          />
        ) : (
          <div>
            {results.map((r) => (
              <div key={`r_${r.round}_${r.name}`}>
                <div style={{ padding: "12px 0", display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }}>
                      {r.flag && (
                        <img
                          src={proxyMediaUrl(r.flag)}
                          alt={r.country}
                          style={{ width: 24, height: 16, borderRadius: 3, objectFit: "cover" }}
                        />
                      )}
                      <span className="font-display line-clamp-1" style={{ fontWeight: 700, fontSize: 14.5, color: "#F4F4F5" }}>
                        R{String(r.round).padStart(2, "0")} · {r.name}
                      </span>
                    </div>
                    <span className="font-mono-tech" style={{ fontSize: 11, color: "#888A94", flexShrink: 0 }}>
                      {r.date}
                    </span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 11, color: "#888A94" }}>Pemenang</div>
                      <div style={{ fontWeight: 600, fontSize: 13.5, color: "#C8AC78" }}>
                        {r.winner || "-"}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "#888A94" }}>Pole Position</div>
                      <div style={{ fontWeight: 500, fontSize: 13.5, color: "#F4F4F5" }}>
                        {r.pole || "-"}
                      </div>
                    </div>
                  </div>
                </div>
                <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
              </div>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
};

const MetricCell: React.FC<{
  label: string;
  value: string;
  meta: string;
  metaColor: string;
}> = ({ label, value, meta, metaColor }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
    <span className="line-clamp-1" style={{ fontSize: 11.5, color: "#888A94" }}>
      {label}
    </span>
    <span className="font-display line-clamp-1" style={{ fontWeight: 700, fontSize: 15.5, color: "#F4F4F5" }}>
      {value}
    </span>
    <span className="font-mono-tech line-clamp-1" style={{ fontSize: 10.5, color: metaColor }}>
      {meta}
    </span>
  </div>
);
