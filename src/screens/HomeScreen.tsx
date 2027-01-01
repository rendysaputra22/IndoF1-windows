import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Code2,
  Crown,
  Film,
  HeartHandshake,
  Languages,
  Lock,
  Play,
  ShieldCheck,
  Tv,
  Users,
  X,
} from "lucide-react";
import { proxyMediaUrl } from "../lib/api";
import {
  Announcement,
  AppTab,
  AutoBroadcastResponse,
  F1_TEAMS_LIST,
  ImsaStatusResponse,
  LeaderboardResponse,
  MotoGpStatusInfo,
  NewsArticleDetail,
  NewsItem,
  ScheduleEventItem,
  ScheduleNextEvent,
  ScheduleResponse,
  deriveBroadcastSignal,
  formatWatchDuration,
  parseHexColor,
} from "../lib/types";
import {
  GlassSecondaryButton,
  ModalSheet,
  PrimaryActionButton,
  StateFeedbackBox,
} from "../components/LiquidGlass";

interface HomeScreenProps {
  announcement: Announcement | null;
  announcementDismissed: boolean;
  autoData: AutoBroadcastResponse | null;
  motogpStatus: MotoGpStatusInfo | null;
  imsaStatus?: ImsaStatusResponse | null;
  schedule: ScheduleResponse | null;
  viewerCount: number;
  statsYear: number;
  leaderboard: LeaderboardResponse | null;
  leaderboardSubmitting: boolean;
  news: NewsItem[];
  newsLoading: boolean;
  newsError: string | null;
  openArticle: NewsArticleDetail | null;
  articleLoading: boolean;
  articleTranslated: boolean;
  onWatchLive: () => void;
  onOpenMotoGp: () => void;
  onOpenImsa?: () => void;
  onOpenNobar?: () => void;
  onOpenTab: (tab: AppTab) => void;
  onOpenDonate: () => void;
  onOpenDeveloper: () => void;
  onPredictTeam: (teamKey: string) => void;
  onDismissAnnouncement: () => void;
  onOpenArticle: (url: string, translate: boolean) => void;
  onCloseArticle: () => void;
  onRetryNews: () => void;
  spoilerFree?: boolean;
  onToggleSpoilerFree?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  announcement,
  announcementDismissed,
  autoData,
  motogpStatus,
  imsaStatus,
  schedule,
  viewerCount,
  statsYear,
  leaderboard,
  leaderboardSubmitting,
  news,
  newsLoading,
  newsError,
  openArticle,
  articleLoading,
  articleTranslated,
  onWatchLive,
  onOpenMotoGp,
  onOpenImsa,
  onOpenNobar,
  onOpenTab,
  onOpenDonate,
  onOpenDeveloper,
  onPredictTeam,
  onDismissAnnouncement,
  onOpenArticle,
  onCloseArticle,
  onRetryNews,
  spoilerFree = false,
  onToggleSpoilerFree,
}) => {
  const signalState = deriveBroadcastSignal(autoData);
  const isLiveNow = signalState === "LIVE";
  const nextEv = schedule?.next_event || null;
  const firstCalEvent = schedule?.events?.[0] || null;

  const heroImageRaw =
    autoData?.replay?.image?.trim() ||
    autoData?.replay?.direct?.thumbnail?.trim() ||
    "/static/img/splash.webp";
  const heroImage = proxyMediaUrl(heroImageRaw);

  const heroTitle =
    isLiveNow && autoData?.f1tv?.title
      ? autoData.f1tv.title
      : nextEv?.name || firstCalEvent?.name || autoData?.replay?.name || "Formula 1";

  const heroCircuit =
    nextEv?.circuit || firstCalEvent?.circuit || autoData?.replay?.location || "";

  const isRaceDay =
    leaderboard?.is_race_day === true ||
    autoData?.f1tv?.is_race_day === true ||
    autoData?.live_session?.race_day?.is_race_day === true;
  const streamStarted = isLiveNow || leaderboard?.predictions_locked === true;
  const canPredict = isRaceDay && !streamStarted && leaderboard?.can_predict !== false;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Optional Quiet Announcement Bar */}
      {announcement && announcement.enabled && !announcementDismissed && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            borderRadius: 8,
            background: "#101216",
            padding: "10px 6px 10px 12px",
          }}
        >
          <div
            style={{
              width: 3,
              minHeight: 36,
              background: announcement.tone === "live" ? "#E10600" : "#C8AC78",
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
            {announcement.title && (
              <div style={{ fontWeight: 600, fontSize: 13.5, color: "#F4F4F5" }}>
                {announcement.title}
              </div>
            )}
            {announcement.message && (
              <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>{announcement.message}</div>
            )}
          </div>
          {announcement.dismissible !== false && (
            <button
              type="button"
              onClick={onDismissAnnouncement}
              className="tactile"
              style={{
                width: 38,
                height: 38,
                display: "grid",
                placeItems: "center",
                color: "#888A94",
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
      )}

      {/* Desktop 2-Column Hero + Session/Leaderboard Split */}
      <div className="desktop-home-top">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Next Race Editorial Hero */}
          <NextRaceEditorialHero
            isLive={isLiveNow}
            title={heroTitle}
            circuit={heroCircuit}
            nextEvent={nextEv}
            imageUrl={heroImage}
            onPrimaryAction={() => (isLiveNow ? onWatchLive() : onOpenTab("SCHEDULE"))}
            onSecondaryBroadcast={onWatchLive}
          />

          {/* Session Info Panel */}
          <SessionInfoPanel
            signalState={signalState}
            nextEvent={nextEv}
            firstCalendarEvent={firstCalEvent}
            viewerCount={viewerCount}
            activeReplayTitle={autoData?.replay?.name}
            onOpenSchedule={() => onOpenTab("SCHEDULE")}
            onOpenLive={onWatchLive}
          />
        </div>

        {/* Dual Leaderboard Panel (Tebak Win + Terlama) */}
        <HomeLeaderboardPanel
          leaderboard={leaderboard}
          isRaceDay={isRaceDay}
          canPredict={canPredict}
          submitting={leaderboardSubmitting}
          onPredictTeam={onPredictTeam}
        />
      </div>

      {/* Seri Motorsport Infinite Auto-Sliding Card Carousel (MotoGP -> IMSA -> FIA WEC Locked) */}
      <MotorsportSeriesShowcase
        motogpStatus={motogpStatus}
        imsaStatus={imsaStatus || null}
        onOpenMotoGp={onOpenMotoGp}
        onOpenImsa={() => onOpenImsa?.()}
      />

      {/* Quick Access Grid + Nobar Privat */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="font-display" style={{ fontWeight: 700, fontSize: 19, color: "#F4F4F5" }}>
          Akses Cepat
        </div>
        <div className="desktop-quick-grid">
          <QuickAccessTile
            title="Live"
            subtitle={isLiveNow ? "Sedang tayang" : "Broadcast & chat"}
            icon={<Tv size={19} color={isLiveNow ? "#E10600" : "#F4F4F5"} />}
            onClick={onWatchLive}
          />
          <QuickAccessTile
            title="Replays"
            subtitle="Arsip balapan"
            icon={<Film size={19} color="#F4F4F5" />}
            onClick={() => onOpenTab("REPLAYS")}
          />
          <QuickAccessTile
            title="Stats"
            subtitle={`Klasemen ${statsYear}`}
            icon={<BarChart3 size={19} color="#F4F4F5" />}
            onClick={() => onOpenTab("STATS")}
          />
          <QuickAccessTile
            title="Schedule"
            subtitle="Kalender WIB"
            icon={<Calendar size={19} color="#C8AC78" />}
            onClick={() => onOpenTab("SCHEDULE")}
          />
          <QuickAccessTile
            title="Nobar Privat"
            subtitle="Ruang bareng Live & Replay"
            icon={<Users size={19} color="#C8AC78" />}
            onClick={() => onOpenNobar?.()}
          />
        </div>
      </div>

      {/* Latest Motorsport News */}
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="font-display" style={{ fontWeight: 700, fontSize: 19, color: "#F4F4F5" }}>
            Berita Terbaru
          </div>
          <button
            type="button"
            onClick={onRetryNews}
            className="tactile"
            style={{ fontSize: 13, fontWeight: 500, color: "#A4A6B0", padding: "6px" }}
          >
            Segarkan
          </button>
        </div>

        {spoilerFree ? (
          <div
            className="editorial-panel"
            style={{
              padding: 20,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
              textAlign: "center",
            }}
          >
            <div className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700, color: "#C8AC78" }}>
              MODE ANTI-SPOILER AKTIF
            </div>
            <div style={{ fontSize: 13, color: "#A4A6B0", maxWidth: 420 }}>
              Judul berita dan hasil balapan disembunyikan sementara supaya kamu bisa menonton replay tanpa terkena spoiler.
            </div>
            {onToggleSpoilerFree && (
              <GlassSecondaryButton text="Tampilkan Berita Sekarang" onClick={onToggleSpoilerFree} />
            )}
          </div>
        ) : newsLoading && news.length === 0 ? (
          <StateFeedbackBox loading loadingLabel="Memuat berita motorsport..." />
        ) : newsError && news.length === 0 ? (
          <StateFeedbackBox error={newsError} onRetry={onRetryNews} />
        ) : news.length === 0 ? (
          <StateFeedbackBox
            empty
            emptyTitle="Belum ada berita"
            emptyDetail="Ketuk Segarkan untuk memuat artikel Formula 1 terbaru."
            onRetry={onRetryNews}
          />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {news[0] && (
              <div
                key={news[0].id || news[0].url}
                onClick={() => onOpenArticle(news[0].url, true)}
                className="tactile editorial-panel"
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(260px, 1.1fr) 1fr",
                  gap: 18,
                  padding: 14,
                  alignItems: "center",
                  cursor: "pointer",
                }}
              >
                {news[0].image && (
                  <div
                    style={{
                      position: "relative",
                      width: "100%",
                      aspectRatio: "16 / 9",
                      borderRadius: 10,
                      overflow: "hidden",
                      background: "#101216",
                    }}
                  >
                    <img
                      src={proxyMediaUrl(news[0].image)}
                      alt={news[0].title}
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                  </div>
                )}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div className="font-mono-tech" style={{ fontSize: 10.5, color: "#C8AC78", fontWeight: 700 }}>
                    HEADLINE · {news[0].category || "NEWS"} · {news[0].source || "Formula1.com"}
                  </div>
                  <div
                    className="font-display line-clamp-3"
                    style={{ fontWeight: 700, fontSize: 21, lineHeight: "26px", color: "#F4F4F5" }}
                  >
                    {news[0].title}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>
                    Klik untuk membaca artikel lengkap dengan terjemahan Bahasa Indonesia.
                  </div>
                </div>
              </div>
            )}

            <div className="desktop-news-grid">
              {news.slice(1).map((article) => (
                <div
                  key={article.id || article.url}
                  onClick={() => onOpenArticle(article.url, true)}
                  className="tactile editorial-panel"
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    cursor: "pointer",
                    padding: 10,
                  }}
                >
                  {article.image && (
                    <img
                      src={proxyMediaUrl(article.image)}
                      alt={article.title}
                      style={{
                        width: 104,
                        height: 68,
                        borderRadius: 7,
                        objectFit: "cover",
                        background: "#101216",
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                    <div className="font-mono-tech" style={{ fontSize: 10, color: "#888A94" }}>
                      {article.category || "NEWS"}
                    </div>
                    <div
                      className="line-clamp-2"
                      style={{ fontWeight: 600, fontSize: 13.5, lineHeight: "18.5px", color: "#F4F4F5" }}
                    >
                      {article.title}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Donate Support Link */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
        <div
          onClick={onOpenDonate}
          className="tactile"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 54,
            borderRadius: 8,
            background: "#101216",
            padding: "12px 14px",
            cursor: "pointer",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
            <HeartHandshake size={19} color="#C8AC78" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "#F4F4F5" }}>
                Dukung Server INDOF1
              </div>
              <div className="line-clamp-1" style={{ fontSize: 12.5, color: "#A4A6B0" }}>
                Donasi hosting & relay streaming via QRIS
              </div>
            </div>
          </div>
          <ArrowRight size={18} color="#A4A6B0" style={{ flexShrink: 0 }} />
        </div>

        <div
          onClick={onOpenDeveloper}
          className="tactile"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 54,
            borderRadius: 8,
            background: "#101216",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: "12px 14px",
            cursor: "pointer",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
            <Code2 size={19} color="#FF241E" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "#F4F4F5" }}>
                Informasi Developer
              </div>
              <div className="line-clamp-1" style={{ fontSize: 12.5, color: "#A4A6B0" }}>
                Profil pembuat INDOF1, media sosial & info 99% gratis
              </div>
            </div>
          </div>
          <ArrowRight size={18} color="#A4A6B0" style={{ flexShrink: 0 }} />
        </div>
      </div>

      {/* Article Reader Bottom Sheet */}
      <ModalSheet open={openArticle !== null || articleLoading} onClose={onCloseArticle}>
        <div style={{ padding: "12px 18px 26px", display: "flex", flexDirection: "column", gap: 12 }}>
          {articleLoading || !openArticle ? (
            <div
              style={{
                height: 180,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
              }}
            >
              <div
                className="animate-spin-fast"
                style={{
                  width: 28,
                  height: 28,
                  border: "2.5px solid rgba(255,255,255,0.15)",
                  borderTopColor: "#C8AC78",
                  borderRadius: "50%",
                }}
              />
              <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>Memuat artikel berita...</div>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span
                  className="font-mono-tech"
                  style={{ fontSize: 10, fontWeight: 700, color: "#C8AC78" }}
                >
                  {[openArticle.category, openArticle.published_wib].filter(Boolean).join(" · ")}
                </span>
                <GlassSecondaryButton
                  text={articleTranslated ? "English" : "Bahasa ID"}
                  icon={<Languages size={14} />}
                  onClick={() => openArticle.url && onOpenArticle(openArticle.url, !articleTranslated)}
                />
              </div>

              <div className="font-display" style={{ fontSize: 19, fontWeight: 700, color: "#F4F4F5" }}>
                {articleTranslated && openArticle.title_id ? openArticle.title_id : openArticle.title}
              </div>

              {openArticle.image && (
                <img
                  src={proxyMediaUrl(openArticle.image)}
                  alt={openArticle.title}
                  style={{
                    width: "100%",
                    aspectRatio: "16 / 9",
                    objectFit: "cover",
                    borderRadius: 8,
                  }}
                />
              )}

              {(articleTranslated && openArticle.paragraphs_id?.length
                ? openArticle.paragraphs_id
                : openArticle.paragraphs || []
              ).map((p, idx) => (
                <p key={idx} style={{ margin: 0, fontSize: 14, lineHeight: "22px", color: "#F4F4F5" }}>
                  {p}
                </p>
              ))}

              <GlassSecondaryButton text="Tutup Artikel" fullWidth onClick={onCloseArticle} />
            </>
          )}
        </div>
      </ModalSheet>
    </div>
  );
};

const NextRaceEditorialHero: React.FC<{
  isLive: boolean;
  title: string;
  circuit: string;
  nextEvent: ScheduleNextEvent | null;
  imageUrl: string;
  onPrimaryAction: () => void;
  onSecondaryBroadcast: () => void;
}> = ({ isLive, title, circuit, nextEvent, imageUrl, onPrimaryAction, onSecondaryBroadcast }) => {
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    if (!nextEvent?.target_utc) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [nextEvent?.target_utc]);

  const targetMs = nextEvent?.target_utc ? Date.parse(nextEvent.target_utc) || 0 : 0;
  const hasCountdown = !isLive && targetMs > nowMs;
  const diffSec = hasCountdown ? Math.max(0, Math.floor((targetMs - nowMs) / 1000)) : 0;
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: 276,
        borderRadius: 14,
        overflow: "hidden",
        background: "#101216",
        border: "1px solid rgba(255,255,255,0.12)",
      }}
    >
      {imageUrl && (
        <img
          src={imageUrl}
          alt={title}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(5,5,6,0.21) 0%, rgba(5,5,6,0.47) 38%, rgba(5,5,6,0.85) 72%, rgba(5,5,6,0.99) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(115deg, rgba(5,5,6,0.55) 0%, transparent 65%)",
        }}
      />

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          padding: "18px 20px",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              width: 3,
              height: 12,
              borderRadius: 1,
              background: isLive ? "#E10600" : "#C8AC78",
            }}
          />
          <span
            className="font-mono-tech"
            style={{
              fontWeight: 600,
              fontSize: 10.5,
              letterSpacing: "1.3px",
              color: isLive ? "#FF241E" : "#C8AC78",
            }}
          >
            {isLive ? "LIVE SEKARANG" : "BALAPAN BERIKUTNYA"}
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div
            className="font-display line-clamp-2"
            style={{
              fontWeight: 700,
              fontSize: 28,
              lineHeight: "31px",
              letterSpacing: "-0.7px",
              color: "#F4F4F5",
            }}
          >
            {title}
          </div>
          {circuit && (
            <div className="line-clamp-1" style={{ fontSize: 13.5, fontWeight: 500, color: "#A4A6B0" }}>
              {circuit}
            </div>
          )}
        </div>

        {(hasCountdown || nextEvent?.target_wib) && (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {hasCountdown && (
              <span
                className="font-mono-tech"
                style={{ fontWeight: 700, fontSize: 12.5, color: "#C8AC78" }}
              >
                {`${pad(days)}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`}
              </span>
            )}
            {nextEvent?.target_wib && (
              <span
                className="font-mono-tech line-clamp-1"
                style={{ fontSize: 11, color: "#A4A6B0" }}
              >
                {nextEvent.target_wib}
              </span>
            )}
          </div>
        )}

        <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 2 }}>
          <PrimaryActionButton
            text={isLive ? "Tonton Siaran" : "Lihat Jadwal"}
            icon={isLive ? <Play size={16} fill="#fff" /> : <Calendar size={16} />}
            editorialWhite={!isLive}
            onClick={onPrimaryAction}
            style={{ flex: 1 }}
          />
          {!isLive && (
            <GlassSecondaryButton
              text="Siaran"
              icon={<Play size={15} />}
              onClick={onSecondaryBroadcast}
            />
          )}
        </div>
      </div>
    </div>
  );
};

const SessionInfoPanel: React.FC<{
  signalState: ReturnType<typeof deriveBroadcastSignal>;
  nextEvent: ScheduleNextEvent | null;
  firstCalendarEvent: ScheduleEventItem | null;
  viewerCount: number;
  activeReplayTitle?: string;
  onOpenSchedule: () => void;
  onOpenLive: () => void;
}> = ({
  signalState,
  nextEvent,
  firstCalendarEvent,
  viewerCount,
  activeReplayTitle,
  onOpenSchedule,
  onOpenLive,
}) => {
  const broadcastStatusText =
    signalState === "LIVE"
      ? "Siaran langsung sedang aktif"
      : signalState === "SIGNAL_ONLINE"
        ? "Relay F1 TV siap diputar"
        : signalState === "REPLAY_AVAILABLE"
          ? activeReplayTitle
            ? `Simulcast: ${activeReplayTitle}`
            : "Replay simulcast tersedia"
          : "Tidak ada sesi balapan aktif";

  const wibShort = nextEvent?.target_wib?.includes("·")
    ? nextEvent.target_wib.split("·").slice(1).join("·").trim()
    : nextEvent?.date || firstCalendarEvent?.date || "-";

  return (
    <div
      className="editorial-panel"
      style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}
    >
      <div
        onClick={onOpenSchedule}
        className="tactile"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          cursor: "pointer",
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 12, color: "#888A94" }}>Sesi Berikutnya</div>
          <div className="line-clamp-1" style={{ fontWeight: 600, fontSize: 14.5, color: "#F4F4F5" }}>
            {nextEvent?.name || firstCalendarEvent?.name || "Belum terjadwal"}
          </div>
        </div>
        <span className="font-mono-tech" style={{ fontSize: 11.5, color: "#C8AC78", flexShrink: 0 }}>
          {wibShort}
        </span>
      </div>

      <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />

      <div
        onClick={onOpenLive}
        className="tactile"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          cursor: "pointer",
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 12, color: "#888A94" }}>Status Siaran</div>
          <div className="line-clamp-1" style={{ fontWeight: 500, fontSize: 14, color: "#F4F4F5" }}>
            {broadcastStatusText}
          </div>
        </div>
        {viewerCount > 0 && (
          <span className="font-mono-tech" style={{ fontSize: 11, color: "#A4A6B0", flexShrink: 0 }}>
            {viewerCount} menonton
          </span>
        )}
      </div>

      {firstCalendarEvent && (
        <>
          <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
          <div
            onClick={onOpenSchedule}
            className="tactile"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              cursor: "pointer",
            }}
          >
            <span className="line-clamp-1" style={{ fontSize: 12.5, color: "#A4A6B0", flex: 1 }}>
              {firstCalendarEvent.type || firstCalendarEvent.circuit}
            </span>
            <span className="font-mono-tech" style={{ fontSize: 11, color: "#888A94", flexShrink: 0 }}>
              {firstCalendarEvent.date}
            </span>
          </div>
        </>
      )}
    </div>
  );
};

const HomeLeaderboardPanel: React.FC<{
  leaderboard: LeaderboardResponse | null;
  isRaceDay: boolean;
  canPredict: boolean;
  submitting: boolean;
  onPredictTeam: (key: string) => void;
}> = ({ leaderboard, isRaceDay, canPredict, submitting, onPredictTeam }) => {
  const [selectedBoard, setSelectedBoard] = useState<0 | 1>(0);
  const [showTeamPicker, setShowTeamPicker] = useState(false);

  const teams = leaderboard?.team_leaderboard || [];
  const totalPred = leaderboard?.total_predictions || 0;
  const myPick = leaderboard?.my_team_pick || "";
  const maxVotes = Math.max(1, ...teams.map((t) => t.votes || 0));
  const pickedName = F1_TEAMS_LIST.find(
    (t) => t.key.toLowerCase() === myPick.toLowerCase()
  )?.name;

  const watchers = leaderboard?.watch_leaderboard || [];
  const myWatchSec = leaderboard?.my_watch_seconds || 0;

  return (
    <div
      className="editorial-panel"
      style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="font-display" style={{ fontWeight: 700, fontSize: 16, color: "#F4F4F5" }}>
          Leaderboard
        </div>
        <div
          style={{
            display: "flex",
            gap: 2,
            padding: 2,
            borderRadius: 8,
            background: "#050506",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          {["Tebak Win", "Terlama"].map((lbl, idx) => {
            const active = selectedBoard === idx;
            return (
              <button
                key={lbl}
                type="button"
                onClick={() => setSelectedBoard(idx as 0 | 1)}
                className="tactile"
                style={{
                  borderRadius: 6,
                  padding: "5px 10px",
                  background: active ? "#E10600" : "transparent",
                  color: active ? "#FFFFFF" : "#A4A6B0",
                  fontSize: 11,
                  fontWeight: active ? 600 : 500,
                }}
              >
                {lbl}
              </button>
            );
          })}
        </div>
      </div>

      {selectedBoard === 0 ? (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="line-clamp-1" style={{ fontSize: 12, color: "#888A94" }}>
              {leaderboard?.race_name || "Tebak Win Balapan"}
            </span>
            <span className="font-mono-tech" style={{ fontSize: 10.5, color: "#C8AC78" }}>
              {totalPred} vote
            </span>
          </div>

          {teams.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>
              {!isRaceDay
                ? "Pemilihan tim Tebak Win otomatis muncul pada hari race sebelum balapan dimulai."
                : !canPredict
                  ? "Tebak Win sudah dikunci karena balapan sedang berlangsung."
                  : "Belum ada Tebak Win untuk seri ini. Pilih tim pemenang sebelum balapan dimulai!"}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {teams.slice(0, 5).map((row) => {
                const col = parseHexColor(row.team_color, "#E10600");
                const pctBar = Math.max(6, Math.min(100, (row.votes / maxVotes) * 100));
                const isMy = row.team_key.toLowerCase() === myPick.toLowerCase();
                return (
                  <div key={row.team_key} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                        <span
                          className="font-mono-tech"
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: row.rank === 1 ? "#C8AC78" : "#888A94",
                          }}
                        >
                          {String(row.rank).padStart(2, "0")}
                        </span>
                        <span style={{ width: 3, height: 14, background: col }} />
                        <span
                          className="line-clamp-1"
                          style={{
                            fontSize: 13.5,
                            fontWeight: isMy ? 700 : 500,
                            color: isMy ? "#F4F4F5" : "#A4A6B0",
                          }}
                        >
                          {row.team_name}
                        </span>
                      </div>
                      <span
                        className="font-mono-tech"
                        style={{ fontSize: 11, fontWeight: 600, color: "#F4F4F5" }}
                      >
                        {row.votes} ({Math.round(row.pct)}%)
                      </span>
                    </div>
                    <div
                      style={{
                        width: "100%",
                        height: 3,
                        borderRadius: 999,
                        background: "rgba(255,255,255,0.07)",
                        overflow: "hidden",
                      }}
                    >
                      <div style={{ width: `${pctBar}%`, height: "100%", background: col }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {isRaceDay ? (
            <>
              <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
              {!canPredict ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 12, color: "#888A94" }}>
                    {pickedName ? `Tebakanmu: ${pickedName}` : "Vote ditutup saat balapan mulai"}
                  </span>
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      borderRadius: 5,
                      background: "#17191F",
                      padding: "3px 7px",
                    }}
                  >
                    <Lock size={11} color="#C8AC78" />
                    <span
                      className="font-mono-tech"
                      style={{ fontSize: 9.5, fontWeight: 700, color: "#C8AC78" }}
                    >
                      DIKUNCI
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div
                    onClick={() => setShowTeamPicker((s) => !s)}
                    className="tactile"
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: pickedName ? "#C8AC78" : "#F4F4F5",
                      }}
                    >
                      {pickedName ? `Tebakanmu: ${pickedName}` : "Pilih Tebak Win sebelum race mulai"}
                    </span>
                    <span
                      className="font-mono-tech"
                      style={{ fontSize: 10, fontWeight: 700, color: "#FF241E" }}
                    >
                      {showTeamPicker ? "TUTUP" : pickedName ? "UBAH" : "VOTE"}
                    </span>
                  </div>
                  {showTeamPicker && (
                    <div className="h-scroll" style={{ gap: 7, paddingBottom: 2 }}>
                      {F1_TEAMS_LIST.map((team) => {
                        const active = myPick.toLowerCase() === team.key.toLowerCase();
                        return (
                          <button
                            key={team.key}
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              onPredictTeam(team.key);
                              setShowTeamPicker(false);
                            }}
                            className="tactile font-mono-tech"
                            style={{
                              borderRadius: 7,
                              padding: "7px 11px",
                              background: active ? `${team.colorHex}47` : "#0B0C0F",
                              border: `1px solid ${active ? team.colorHex : "rgba(255,255,255,0.08)"}`,
                              color: active ? "#FFFFFF" : "#A4A6B0",
                              fontSize: 11,
                              fontWeight: 700,
                              flexShrink: 0,
                            }}
                          >
                            {team.shortCode}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            teams.length > 0 && (
              <>
                <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
                <div style={{ fontSize: 11.5, color: "#888A94" }}>
                  Pemilihan tim Tebak Win otomatis muncul pada hari race.
                </div>
              </>
            )
          )}
        </>
      ) : (
        <>
          {watchers.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>
              Belum ada catatan durasi menonton. Tonton siaran di tab Live agar waktumu tercatat otomatis.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {watchers.slice(0, 5).map((w, idx) => {
                const col = parseHexColor(w.team_color, "#888A94");
                return (
                  <React.Fragment key={w.user_id}>
                    {idx > 0 && <div style={{ height: 1, background: "rgba(255,255,255,0.06)" }} />}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0, flex: 1 }}>
                        <span
                          className="font-mono-tech"
                          style={{
                            width: 20,
                            fontSize: 11,
                            fontWeight: 700,
                            color: w.rank === 1 ? "#C8AC78" : "#888A94",
                          }}
                        >
                          {String(w.rank).padStart(2, "0")}
                        </span>
                        {w.avatar_url ? (
                          <img
                            src={proxyMediaUrl(w.avatar_url)}
                            alt={w.username}
                            style={{ width: 26, height: 26, borderRadius: "50%", objectFit: "cover" }}
                          />
                        ) : (
                          <div
                            className="font-mono-tech"
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: "50%",
                              background: `${col}40`,
                              display: "grid",
                              placeItems: "center",
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: "#F4F4F5",
                              flexShrink: 0,
                            }}
                          >
                            {(w.username || "?")[0].toUpperCase()}
                          </div>
                        )}
                        <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
                          <span className="line-clamp-1" style={{ fontSize: 13, fontWeight: 500, color: "#F4F4F5" }}>
                            {w.username}
                          </span>
                          {w.is_admin && <ShieldCheck size={12} color="#FF241E" />}
                          {w.is_premium && <Crown size={12} color="#C8AC78" />}
                        </div>
                      </div>
                      <span
                        className="font-mono-tech"
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: w.rank === 1 ? "#C8AC78" : "#A4A6B0",
                        }}
                      >
                        {formatWatchDuration(w.watch_seconds)}
                      </span>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {myWatchSec > 0 && (
            <>
              <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 12, color: "#888A94" }}>Waktu menontonmu</span>
                <span className="font-mono-tech" style={{ fontSize: 11.5, fontWeight: 700, color: "#C8AC78" }}>
                  {formatWatchDuration(myWatchSec)}
                </span>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};

const QuickAccessTile: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onClick: () => void;
}> = ({ title, subtitle, icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="tactile"
    style={{
      minHeight: 68,
      borderRadius: 12,
      background: "linear-gradient(180deg, #171921 0%, #101217 100%)",
      border: "1px solid rgba(255,255,255,0.10)",
      padding: "12px 14px",
      display: "flex",
      alignItems: "center",
      gap: 12,
      textAlign: "left",
      width: "100%",
    }}
  >
    <div
      style={{
        width: 38,
        height: 38,
        borderRadius: 9,
        background: "#0B0C0F",
        border: "1px solid rgba(255,255,255,0.08)",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
      }}
    >
      {icon}
    </div>
    <div style={{ minWidth: 0, flex: 1 }}>
      <div className="font-display" style={{ fontWeight: 700, fontSize: 15, color: "#F4F4F5" }}>
        {title}
      </div>
      <div className="line-clamp-1" style={{ fontSize: 11.5, color: "#A4A6B0" }}>
        {subtitle}
      </div>
    </div>
  </button>
);

const MotorsportSeriesShowcase: React.FC<{
  motogpStatus: MotoGpStatusInfo | null;
  imsaStatus: ImsaStatusResponse | null;
  onOpenMotoGp: () => void;
  onOpenImsa: () => void;
}> = ({ motogpStatus, imsaStatus, onOpenMotoGp, onOpenImsa }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActiveIdx((cur) => (cur + 1) % 3);
    }, 4200);
    return () => window.clearInterval(id);
  }, [paused]);

  const motogpOnline = Boolean(motogpStatus?.available || motogpStatus?.online);
  const variantCount = motogpStatus?.variants?.length || 0;
  const motogpSubtitle = motogpOnline
    ? variantCount > 0
      ? `Stream Replay & Live TV (${variantCount} kualitas), Live Chat, dan Live Timing`
      : "Stream Replay & Live TV langsung, Live Chat, dan Live Timing"
    : "Auto-Replay Simulcast, Arsip Replays, Live Chat, dan Live Timing";
  const imsaLive = Boolean(imsaStatus?.online && imsaStatus?.available);

  const step = (delta: number) => setActiveIdx((cur) => (cur + delta + 3) % 3);

  const cards = [
    {
      key: "motogp",
      img: "/img/series_motogp.webp",
      alt: "Banner Logo MotoGP",
      bg: "#050507",
      border: motogpOnline ? "rgba(225,6,0,0.58)" : "rgba(255,255,255,0.12)",
      badge: motogpOnline ? "LIVE & REPLAY" : "REPLAY & TIMING",
      badgeBg: motogpOnline ? "#E10600" : "rgba(27,30,38,0.9)",
      badgeColor: "#FFFFFF",
      title: "MotoGP World Championship",
      subtitle: motogpSubtitle,
      cta: "Tonton",
      locked: false,
      onClick: onOpenMotoGp,
    },
    {
      key: "imsa",
      img: "/img/series_imsa.webp",
      alt: "Banner Logo IMSA",
      bg: "#1E222B",
      border: imsaLive ? "rgba(225,6,0,0.65)" : "rgba(200,172,120,0.45)",
      badge: imsaLive ? "LIVE STREAM" : "RACE 30 JAN 2027",
      badgeBg: imsaLive ? "#E10600" : "rgba(20,18,13,0.90)",
      badgeColor: imsaLive ? "#FFFFFF" : "#C8AC78",
      title: "WeatherTech SportsCar Championship",
      subtitle: imsaLive
        ? "Siaran langsung IMSA aktif · Klik untuk menonton"
        : "GTP · LMP2 · GTD Pro · Countdown 30 Jan 2027 & Live Stream",
      cta: "Buka IMSA",
      locked: false,
      onClick: onOpenImsa,
    },
    {
      key: "wec",
      img: "/img/series_wec.webp",
      alt: "Banner Logo FIA WEC",
      bg: "#FDFDFD",
      border: "rgba(255,255,255,0.14)",
      badge: "TERKUNCI · NEXT UPDATE",
      badgeBg: "rgba(16,18,24,0.92)",
      badgeColor: "#C8AC78",
      title: "FIA World Endurance Championship",
      subtitle: "Hypercar · LMGT3 · Segera hadir di update berikutnya",
      cta: "",
      locked: true,
      onClick: undefined,
    },
  ];

  // Arrange circularly: [prev, active, next] so sliding feels continuous & looping
  const orderedIndices = [(activeIdx + 2) % 3, activeIdx, (activeIdx + 1) % 3];

  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="font-display" style={{ fontWeight: 700, fontSize: 19, color: "#F4F4F5" }}>
          Seri Motorsport
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="font-mono-tech" style={{ fontSize: 11, fontWeight: 600, color: "#888A94" }}>
            0{activeIdx + 1} / 03 · MOTOGP · IMSA · WEC
          </span>
          <button
            type="button"
            onClick={() => step(-1)}
            className="tactile"
            title="Sebelumnya"
            style={{ width: 28, height: 28, borderRadius: 7, background: "#14161D", border: "1px solid rgba(255,255,255,0.1)", color: "#F4F4F5", display: "grid", placeItems: "center" }}
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            className="tactile"
            title="Berikutnya"
            style={{ width: 28, height: 28, borderRadius: 7, background: "#14161D", border: "1px solid rgba(255,255,255,0.1)", color: "#F4F4F5", display: "grid", placeItems: "center" }}
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* Circular Auto-Sliding 3-Card Deck */}
      <div style={{ display: "grid", gridTemplateColumns: "0.85fr 1.35fr 0.85fr", gap: 12, alignItems: "center" }}>
        {orderedIndices.map((idx, slot) => {
          const c = cards[idx];
          const isCenter = slot === 1;
          return (
            <div
              key={c.key}
              onClick={() => {
                if (!isCenter) {
                  setActiveIdx(idx);
                } else if (!c.locked && c.onClick) {
                  c.onClick();
                }
              }}
              className={c.locked && isCenter ? "" : "tactile"}
              style={{
                position: "relative",
                height: isCenter ? 220 : 186,
                borderRadius: 16,
                overflow: "hidden",
                background: c.bg,
                border: `1px solid ${isCenter ? c.border : "rgba(255,255,255,0.08)"}`,
                opacity: isCenter ? 1 : 0.72,
                cursor: c.locked && isCenter ? "default" : "pointer",
                transition: "all 0.35s ease",
              }}
            >
              <img
                src={c.img}
                alt={c.alt}
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background:
                    "linear-gradient(180deg, rgba(5,5,7,0.12) 0%, rgba(5,5,7,0.32) 52%, rgba(5,5,7,0.95) 100%)",
                  padding: isCenter ? "12px 16px" : "10px 12px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <span
                    className="font-mono-tech"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      borderRadius: 6,
                      background: c.badgeBg,
                      border: "1px solid rgba(255,255,255,0.14)",
                      color: c.badgeColor,
                      padding: "4px 8px",
                      fontSize: 9.5,
                      fontWeight: 700,
                    }}
                  >
                    {c.locked && <Lock size={10} />}
                    {c.badge}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 10 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="font-display line-clamp-1" style={{ fontSize: isCenter ? 15 : 13, fontWeight: 700, color: "#FFFFFF" }}>
                      {c.title}
                    </div>
                    {isCenter && (
                      <div className="line-clamp-1" style={{ fontSize: 11.5, color: "#D6DAE4", marginTop: 2 }}>
                        {c.subtitle}
                      </div>
                    )}
                  </div>
                  {isCenter && !c.locked && c.cta && (
                    <span
                      className="font-display"
                      style={{
                        borderRadius: 8,
                        background: "#E10600",
                        color: "#FFFFFF",
                        padding: "7px 13px",
                        fontSize: 12.5,
                        fontWeight: 700,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        flexShrink: 0,
                      }}
                    >
                      <Play size={13} color="#FFF" fill="#FFF" />
                      {c.cta}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination indicator pills */}
      <div style={{ display: "flex", justifyContent: "center", gap: 6 }}>
        {[0, 1, 2].map((i) => {
          const active = activeIdx === i;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setActiveIdx(i)}
              style={{
                height: 4,
                width: active ? 24 : 8,
                borderRadius: 99,
                background: active ? (i === 0 ? "#E10600" : i === 1 ? "#C8AC78" : "#38BDF8") : "rgba(255,255,255,0.16)",
                transition: "all 0.25s ease",
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
