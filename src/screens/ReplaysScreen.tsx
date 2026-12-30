import React, { useCallback, useMemo, useState } from "react";
import { ArrowLeft, Play, Search } from "lucide-react";
import { proxyMediaUrl, resolveUrl } from "../lib/api";
import {
  ReplayHistoryEntry,
  clearReplayHistoryEntries,
  getResumeSecondsForReplay,
  loadReplayHistory,
  removeReplayHistoryEntry,
  replayProgressFraction,
  upsertReplayHistoryEntry,
} from "../lib/history";
import {
  ActiveReplayTarget,
  ReplayDetail,
  ReplayRoundItem,
  UserProfile,
  normalizePlayerOption,
  normalizeSessionOption,
} from "../lib/types";
import { HlsVideoPlayer } from "../components/HlsVideoPlayer";
import { ReplayHistoryStrip } from "../components/ReplayHistoryStrip";
import {
  GlassSecondaryButton,
  LiquidGlassSurface,
  PrimaryActionButton,
  StateFeedbackBox,
} from "../components/LiquidGlass";

const REPLAY_CATEGORIES = [
  { key: "all", label: "Semua" },
  { key: "race", label: "Race" },
  { key: "qualifying", label: "Qualifying" },
  { key: "sprint", label: "Sprint" },
  { key: "practice", label: "Practice" },
  { key: "test", label: "Testing" },
];

interface ReplaysScreenProps {
  user: UserProfile | null;
  replayYears: number[];
  selectedReplayYear: number;
  replays: ReplayRoundItem[];
  replaysLoading: boolean;
  replaysError: string | null;
  activeReplayTarget: ActiveReplayTarget | null;
  activeReplayDetail: ReplayDetail | null;
  activeReplayLoading: boolean;
  activeReplayError: string | null;
  isFullscreen: boolean;
  isMiniOverlay: boolean;
  onSelectYear: (year: number) => void;
  onOpenReplay: (year: number, round: number, session: string, player: number, title: string) => void;
  onCloseReplay: () => void;
  onToggleFullscreen: () => void;
  onRequestMiniOverlay: () => void;
  onExitMiniOverlay: (pause?: boolean) => void;
  onRequireLogin: () => void;
}

export const ReplaysScreen: React.FC<ReplaysScreenProps> = ({
  user,
  replayYears,
  selectedReplayYear,
  replays,
  replaysLoading,
  replaysError,
  activeReplayTarget,
  activeReplayDetail,
  activeReplayLoading,
  activeReplayError,
  isFullscreen,
  isMiniOverlay,
  onSelectYear,
  onOpenReplay,
  onCloseReplay,
  onToggleFullscreen,
  onRequestMiniOverlay,
  onExitMiniOverlay,
  onRequireLogin,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [historyEntries, setHistoryEntries] = useState<ReplayHistoryEntry[]>(() => loadReplayHistory());

  const f1History = useMemo(
    () => historyEntries.filter((e) => e.sport === "f1"),
    [historyEntries]
  );

  const handleRecordProgress = useCallback(
    (
      year: number,
      round: number,
      session: string,
      player: number,
      title: string,
      subtitle: string,
      image: string,
      posSec: number,
      durSec: number
    ) => {
      setHistoryEntries((prev) =>
        upsertReplayHistoryEntry(prev, {
          sport: "f1",
          year,
          round,
          session,
          player,
          title,
          subtitle,
          image,
          positionSec: posSec,
          durationSec: durSec,
        })
      );
    },
    []
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return replays.filter((item) => {
      const matchesQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.location || "").toLowerCase().includes(q) ||
        `r${item.round}`.includes(q);
      const allSess = [...(item.sessions || []), item.session || "", item.name]
        .join(" ")
        .toLowerCase();
      const matchesCat =
        selectedCategory === "all"
          ? true
          : selectedCategory === "race"
            ? allSess.includes("race")
            : selectedCategory === "qualifying"
              ? allSess.includes("qualif")
              : selectedCategory === "sprint"
                ? allSess.includes("sprint")
                : selectedCategory === "practice"
                  ? allSess.includes("practice") || allSess.includes("fp")
                  : allSess.includes("test") || allSess.includes("shakedown") || allSess.includes("show");
      return matchesQ && matchesCat;
    });
  }, [replays, searchQuery, selectedCategory]);

  // Watch View when a replay is selected
  if (activeReplayTarget) {
    const detail = activeReplayDetail;
    const streamUrl = detail?.direct?.proxy_url?.trim()
      ? resolveUrl(detail.direct.proxy_url)
      : detail?.direct?.url?.trim() || detail?.direct?.mp4 || "";
    const replayTitle = detail?.name || activeReplayTarget.title;
    const replaySub = `${activeReplayTarget.year} · Round ${activeReplayTarget.round} · ${activeReplayTarget.session.replace(/_/g, " ").toUpperCase()}`;
    const roundImg =
      replays.find((r) => r.year === activeReplayTarget.year && r.round === activeReplayTarget.round)?.image || "";
    const resumeSec = getResumeSecondsForReplay(
      f1History,
      "f1",
      activeReplayTarget.year,
      activeReplayTarget.round,
      activeReplayTarget.session
    );

    if ((isFullscreen || isMiniOverlay) && streamUrl) {
      return (
        <div style={{ width: "100vw", height: "100vh", background: "#000" }}>
          <HlsVideoPlayer
            streamUrl={streamUrl}
            title={replayTitle}
            isLive={false}
            isSimulcast={false}
            isFullscreen={isFullscreen}
            isMiniOverlay={isMiniOverlay}
            showQualitySelector={!isMiniOverlay}
            seekInitialSeconds={resumeSec}
            onProgressSample={(pos, dur) =>
              handleRecordProgress(
                activeReplayTarget.year,
                activeReplayTarget.round,
                activeReplayTarget.session,
                activeReplayTarget.player,
                replayTitle,
                replaySub,
                roundImg,
                pos,
                dur
              )
            }
            onRequestMiniOverlay={onRequestMiniOverlay}
            onExitMiniOverlay={onExitMiniOverlay}
            onToggleFullscreen={onToggleFullscreen}
          />
        </div>
      );
    }

    const sessionOpts = (detail?.sessions || []).map(normalizeSessionOption);
    const playerOpts = (detail?.players || []).map(normalizePlayerOption);

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <GlassSecondaryButton text="Arsip" icon={<ArrowLeft size={15} />} onClick={onCloseReplay} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="font-display line-clamp-1" style={{ fontWeight: 700, fontSize: 16, color: "#F4F4F5" }}>
              {detail?.name || activeReplayTarget.title}
            </div>
            <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 600, color: "#C8AC78" }}>
              {activeReplayTarget.year} · ROUND {activeReplayTarget.round} ·{" "}
              {activeReplayTarget.session.toUpperCase()}
            </div>
          </div>
        </div>

        {!user && streamUrl.includes("/proxy?") ? (
          <LiquidGlassSurface dense style={{ padding: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: "#F4F4F5" }}>
                Masuk untuk Menonton Replay
              </div>
              <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>
                Akses video replay proxy memerlukan sesi login INDOF1.
              </div>
              <PrimaryActionButton text="Masuk / Daftar" fullWidth onClick={onRequireLogin} />
            </div>
          </LiquidGlassSurface>
        ) : activeReplayLoading || !streamUrl ? (
          <StateFeedbackBox
            loading={activeReplayLoading}
            error={activeReplayError}
            empty={!activeReplayLoading && !activeReplayError}
            loadingLabel="Memuat stream video replay..."
            emptyTitle="Stream tidak ditemukan"
            emptyDetail="Coba pilih server player atau sesi lain di bawah."
          />
        ) : (
          <HlsVideoPlayer
            streamUrl={streamUrl}
            title={`${replayTitle} · ${activeReplayTarget.session.toUpperCase()}`}
            isLive={false}
            isSimulcast={false}
            isFullscreen={false}
            showQualitySelector={true}
            seekInitialSeconds={resumeSec}
            onProgressSample={(pos, dur) =>
              handleRecordProgress(
                activeReplayTarget.year,
                activeReplayTarget.round,
                activeReplayTarget.session,
                activeReplayTarget.player,
                replayTitle,
                replaySub,
                roundImg,
                pos,
                dur
              )
            }
            onRequestMiniOverlay={onRequestMiniOverlay}
            onToggleFullscreen={onToggleFullscreen}
          />
        )}

        {sessionOpts.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 500, color: "#A4A6B0" }}>Pilih Sesi</div>
            <div className="h-scroll" style={{ gap: 8 }}>
              {sessionOpts.map((sess) => {
                const active =
                  sess.key.toLowerCase() === activeReplayTarget.session.toLowerCase() ||
                  sess.name.toLowerCase() === activeReplayTarget.session.toLowerCase();
                return (
                  <button
                    key={sess.key}
                    type="button"
                    onClick={() =>
                      onOpenReplay(
                        activeReplayTarget.year,
                        activeReplayTarget.round,
                        sess.key,
                        1,
                        activeReplayTarget.title
                      )
                    }
                    className="tactile"
                    style={{
                      minHeight: 40,
                      borderRadius: 999,
                      padding: "8px 14px",
                      background: active ? "#E10600" : "#101216",
                      color: active ? "#FFFFFF" : "#A4A6B0",
                      fontSize: 12.5,
                      fontWeight: active ? 600 : 400,
                      flexShrink: 0,
                    }}
                  >
                    {sess.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {playerOpts.length > 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 500, color: "#A4A6B0" }}>Server Player</div>
            <div className="h-scroll" style={{ gap: 8 }}>
              {playerOpts.map((pl) => {
                const active = pl.index === activeReplayTarget.player;
                return (
                  <button
                    key={pl.index}
                    type="button"
                    onClick={() =>
                      onOpenReplay(
                        activeReplayTarget.year,
                        activeReplayTarget.round,
                        activeReplayTarget.session,
                        pl.index,
                        activeReplayTarget.title
                      )
                    }
                    className="tactile font-mono-tech"
                    style={{
                      minHeight: 40,
                      borderRadius: 8,
                      padding: "8px 12px",
                      background: active ? "#E10600" : "#101216",
                      color: active ? "#FFFFFF" : "#A4A6B0",
                      fontSize: 11.5,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    {pl.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Editorial Archive Header */}
      <div>
        <div
          className="font-display"
          style={{ fontWeight: 700, fontSize: 26, letterSpacing: "-0.6px", color: "#F4F4F5" }}
        >
          Arsip Balapan
        </div>
        <div style={{ fontSize: 13, color: "#A4A6B0" }}>
          Musim {selectedReplayYear} · {filtered.length} seri tersedia
        </div>
      </div>

      {/* Watch History Strip */}
      <ReplayHistoryStrip
        title="Lanjutkan Menonton F1"
        entries={f1History}
        onResume={(entry) =>
          onOpenReplay(entry.year, entry.round, entry.session, entry.player, entry.title)
        }
        onRemove={(key) => setHistoryEntries((prev) => removeReplayHistoryEntry(prev, key))}
        onClearAll={() => setHistoryEntries((prev) => clearReplayHistoryEntries(prev, "f1"))}
      />

      {/* Filters */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="h-scroll" style={{ gap: 8 }}>
          {replayYears.map((yr) => {
            const selected = yr === selectedReplayYear;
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

        <div className="h-scroll" style={{ gap: 8 }}>
          {REPLAY_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className="tactile"
                style={{
                  minHeight: 36,
                  borderRadius: 8,
                  padding: "7px 12px",
                  background: active ? "rgba(200,172,120,0.10)" : "#0B0C0F",
                  border: `1px solid ${active ? "rgba(200,172,120,0.24)" : "rgba(255,255,255,0.08)"}`,
                  color: active ? "#C8AC78" : "#A4A6B0",
                  fontSize: 12,
                  fontWeight: active ? 600 : 400,
                  flexShrink: 0,
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div style={{ position: "relative" }}>
          <Search
            size={16}
            color="#888A94"
            style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}
          />
          <input
            className="indof1-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari Grand Prix atau sirkuit..."
            style={{ paddingLeft: 36 }}
          />
        </div>
      </div>

      {/* Content */}
      {replaysLoading && replays.length === 0 ? (
        <StateFeedbackBox loading loadingLabel={`Memuat arsip musim ${selectedReplayYear}...`} />
      ) : replaysError && replays.length === 0 ? (
        <StateFeedbackBox error={replaysError} onRetry={() => onSelectYear(selectedReplayYear)} />
      ) : filtered.length === 0 ? (
        <StateFeedbackBox
          empty
          emptyTitle="Arsip tidak ditemukan"
          emptyDetail="Ubah filter kategori sesi atau kata kunci pencarian."
        />
      ) : (
        <div className="desktop-replays-grid">
          {filtered.map((round) => {
            const imgUrl = round.image ? proxyMediaUrl(round.image) : "";
            const historyHit = f1History.find((h) => h.year === round.year && h.round === round.round);
            const watchedPct = Math.round(replayProgressFraction(historyHit) * 100);
            return (
              <div
                key={`${round.year}_${round.round}_${round.name}`}
                onClick={() =>
                  onOpenReplay(
                    round.year,
                    round.round,
                    historyHit?.session || round.session || "race",
                    1,
                    round.name
                  )
                }
                className="tactile"
                style={{ display: "flex", flexDirection: "column", gap: 8, cursor: "pointer" }}
              >
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    aspectRatio: "16 / 9",
                    borderRadius: 14,
                    overflow: "hidden",
                    background: "#101216",
                    border: "1px solid rgba(255,255,255,0.12)",
                  }}
                >
                  {imgUrl && (
                    <img
                      src={imgUrl}
                      alt={round.name}
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                  )}
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background:
                        "linear-gradient(180deg, rgba(5,5,6,0.22) 0%, rgba(5,5,6,0.44) 55%, rgba(5,5,6,0.92) 100%)",
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      top: 12,
                      left: 12,
                      right: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      className="font-mono-tech"
                      style={{
                        borderRadius: 6,
                        background: "rgba(5,5,6,0.72)",
                        padding: "5px 9px",
                        fontSize: 10.5,
                        fontWeight: 600,
                        color: "#FFFFFF",
                      }}
                    >
                      ROUND {String(round.round).padStart(2, "0")} · {(round.date || "").toUpperCase()}
                    </span>
                    <span
                      className="font-mono-tech"
                      style={{
                        borderRadius: 6,
                        background: "rgba(5,5,6,0.72)",
                        padding: "5px 8px",
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: "#C8AC78",
                      }}
                    >
                      {round.year}
                    </span>
                  </div>

                  <div
                    style={{
                      position: "absolute",
                      left: 14,
                      right: 14,
                      bottom: 14,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                      gap: 10,
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        className="font-display line-clamp-2"
                        style={{ fontWeight: 700, fontSize: 18, color: "#F4F4F5" }}
                      >
                        {round.name}
                      </div>
                      <div className="line-clamp-1" style={{ fontSize: 12.5, color: "#A4A6B0" }}>
                        {round.location || `Formula 1 ${round.year}`}
                      </div>
                    </div>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: "50%",
                        background: "#E10600",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Play size={22} color="#fff" fill="#fff" />
                    </div>
                  </div>
                  {watchedPct > 1 && (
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
                          width: `${Math.max(3, watchedPct)}%`,
                          height: "100%",
                          background: "#E10600",
                        }}
                      />
                    </div>
                  )}
                </div>

                {round.sessions && round.sessions.length > 0 && (
                  <div
                    className="line-clamp-1"
                    style={{ fontSize: 12, color: "#888A94", padding: "0 2px" }}
                  >
                    {round.sessions.join("  ·  ")}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
