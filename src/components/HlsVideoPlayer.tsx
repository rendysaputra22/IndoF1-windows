import React, { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import {
  Cast,
  Copy,
  Lock,
  Maximize2,
  Minimize2,
  MessageSquare,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { proxyMediaUrl, resizeMiniOverlay, startWindowDrag } from "../lib/api";
import { formatSeconds } from "../lib/types";
import {
  GlassSecondaryButton,
  LiquidGlassSurface,
  LiveStatusChip,
  TelemetryEqualizerBars,
} from "./LiquidGlass";

export interface VideoQualityOption {
  label: string;
  levelIndex: number; // -1 = Auto
  height: number | null;
}

interface HlsVideoPlayerProps {
  streamUrl: string;
  title: string;
  isLive: boolean;
  isSimulcast?: boolean;
  isFullscreen: boolean;
  isMiniOverlay?: boolean;
  showQualitySelector?: boolean;
  showSidebarToggle?: boolean;
  sidebarOpen?: boolean;
  externalVolumeScale?: number; // 0..1 for radio audio ducking
  onToggleSidebar?: () => void;
  onRequestMiniOverlay?: () => void;
  onExitMiniOverlay?: (pause?: boolean) => void;
  onToggleFullscreen: () => void;
  onPositionSeconds?: (sec: number) => void;
  onProgressSample?: (posSec: number, durSec: number) => void;
  onRetry?: () => void;
  seekInitialSeconds?: number | null;
  simulcastSyncTargetProvider?: () => number | null;
  videoRefExternal?: React.MutableRefObject<HTMLVideoElement | null>;
  overlayChildren?: React.ReactNode;
  extraHudControls?: React.ReactNode;
}

const MINI_PRESETS = [
  { label: "S", width: 340 },
  { label: "M", width: 480 },
  { label: "L", width: 680 },
];

export const HlsVideoPlayer: React.FC<HlsVideoPlayerProps> = ({
  streamUrl,
  title,
  isLive,
  isSimulcast = false,
  isFullscreen,
  isMiniOverlay = false,
  showQualitySelector = true,
  showSidebarToggle = false,
  sidebarOpen = false,
  externalVolumeScale = 1,
  onToggleSidebar,
  onRequestMiniOverlay,
  onExitMiniOverlay,
  onToggleFullscreen,
  onPositionSeconds,
  onProgressSample,
  onRetry,
  seekInitialSeconds = null,
  simulcastSyncTargetProvider,
  videoRefExternal,
  overlayChildren,
  extraHudControls,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const syncProviderRef = useRef(simulcastSyncTargetProvider);
  syncProviderRef.current = simulcastSyncTargetProvider;
  const onPosRef = useRef(onPositionSeconds);
  onPosRef.current = onPositionSeconds;
  const onProgressRef = useRef(onProgressSample);
  onProgressRef.current = onProgressSample;
  const [isCompactHud, setIsCompactHud] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width ?? 600;
      setIsCompactHud(w < 500);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [controlsVisible, setControlsVisible] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const [qualities, setQualities] = useState<VideoQualityOption[]>([
    { label: "Auto", levelIndex: -1, height: null },
  ]);
  const [selectedHeight, setSelectedHeight] = useState<number | null>(null);
  const [activeVideoHeight, setActiveVideoHeight] = useState<number | null>(null);
  const [shutterKey, setShutterKey] = useState(0);
  const [miniPresetIdx, setMiniPresetIdx] = useState(1);
  const [controlsLocked, setControlsLocked] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(1);
  const [gestureFeedback, setGestureFeedback] = useState<string | null>(null);
  const [castModalOpen, setCastModalOpen] = useState(false);
  const [castCopied, setCastCopied] = useState(false);
  const gestureTimerRef = useRef<number | null>(null);

  const flashGesture = (msg: string) => {
    setGestureFeedback(msg);
    if (gestureTimerRef.current) window.clearTimeout(gestureTimerRef.current);
    gestureTimerRef.current = window.setTimeout(() => setGestureFeedback(null), 1100);
  };

  const attachRef = (el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (videoRefExternal) videoRefExternal.current = el;
  };

  // Apply volume & radio ducking smoothly
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = isMuted;
    v.volume = isMuted ? 0 : Math.max(0, Math.min(1, volumeLevel * externalVolumeScale));
  }, [isMuted, volumeLevel, externalVolumeScale]);

  // Load stream via local authenticated Rust proxy + hls.js / progressive MP4
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setErrorMsg(null);
    setQualityMenuOpen(false);
    setSelectedHeight(null);
    setActiveVideoHeight(null);
    setQualities([{ label: "Auto", levelIndex: -1, height: null }]);

    const clean = (streamUrl || "").trim();
    if (!clean) {
      video.removeAttribute("src");
      video.load();
      setIsBuffering(false);
      setIsPlaying(false);
      return;
    }

    setShutterKey((k) => k + 1);
    setControlsVisible(false);
    setIsBuffering(true);

    const proxiedUrl = proxyMediaUrl(clean);
    const isHls =
      clean.toLowerCase().includes(".m3u8") ||
      clean.toLowerCase().includes("m3u8") ||
      clean.toLowerCase().includes("/api/f1tv/") ||
      clean.toLowerCase().includes("/api/motogp/") ||
      (clean.toLowerCase().includes("/proxy?") && !clean.toLowerCase().includes(".mp4"));

    const initialSeek = isSimulcast
      ? syncProviderRef.current?.() ?? seekInitialSeconds
      : seekInitialSeconds;

    let seekApplied = false;
    const applyInitialSeek = () => {
      if (seekApplied || !initialSeek || initialSeek <= 2) return;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        const clamped = Math.min(initialSeek, Math.max(0, video.duration - 1.5));
        video.currentTime = clamped;
        seekApplied = true;
      }
    };

    const tryAutoPlay = () => {
      applyInitialSeek();
      video.play().catch(() => {
        // Autoplay fallback if browser blocks unmuted autoplay
        video.muted = true;
        setIsMuted(true);
        video.play().catch(() => {});
      });
    };

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: isLive,
        capLevelToPlayerSize: false,
        maxBufferLength: 28,
        maxMaxBufferLength: 48,
        backBufferLength: 15,
      });
      hlsRef.current = hls;
      hls.loadSource(proxiedUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
        const seenHeights = new Map<number, number>();
        data.levels.forEach((lvl, idx) => {
          if (lvl.height && lvl.height > 0 && !seenHeights.has(lvl.height)) {
            seenHeights.set(lvl.height, idx);
          }
        });
        const sortedHeights = Array.from(seenHeights.entries()).sort((a, b) => b[0] - a[0]);
        setQualities([
          { label: "Auto", levelIndex: -1, height: null },
          ...sortedHeights.map(([h, idx]) => ({
            label: `${h}p`,
            levelIndex: idx,
            height: h,
          })),
        ]);
        tryAutoPlay();
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_ev, data) => {
        const lvl = hls.levels?.[data.level];
        if (lvl?.height && lvl.height > 0) {
          setActiveVideoHeight(lvl.height);
        }
      });

      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          const code = data.response?.code;
          if (code === 401 || code === 403) {
            setIsBuffering(false);
            setErrorMsg("Stream butuh login atau sesi kedaluwarsa. Pastikan kamu sudah masuk.");
            hls.destroy();
          } else {
            hls.startLoad();
          }
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          setIsBuffering(false);
          setErrorMsg("Pemutar mengalami gangguan. Coba muat ulang atau ganti sumber stream.");
          hls.destroy();
        }
      });
    } else {
      video.src = proxiedUrl;
      video.load();
      video.onloadedmetadata = () => {
        tryAutoPlay();
      };
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [streamUrl]);

  // Video event listeners & 500ms position + Simulcast drift lock
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onPlay = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => {
      if (!video.paused) setIsBuffering(true);
    };
    const onPlaying = () => {
      setIsPlaying(true);
      setIsBuffering(false);
      setErrorMsg(null);
    };
    const onCanPlay = () => {
      setIsBuffering(false);
      if (Number.isFinite(video.duration)) setDurationSec(video.duration);
      if (video.videoHeight > 0) setActiveVideoHeight(video.videoHeight);
    };
    const onError = () => {
      if (!streamUrl) return;
      setIsBuffering(false);
      setErrorMsg("Koneksi stream terputus atau format tidak dapat diputar. Coba muat ulang.");
    };

    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("canplay", onCanPlay);
    video.addEventListener("error", onError);

    let syncCounter = 0;
    let historyTick = 0;
    const interval = window.setInterval(() => {
      const pos = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      setPositionSec(pos);
      setDurationSec(dur);
      setIsPlaying(!video.paused && !video.ended);
      onPosRef.current?.(pos);

      if (!isLive && !isSimulcast && !video.paused && pos >= 3 && onProgressRef.current) {
        historyTick += 1;
        if (historyTick >= 10) {
          historyTick = 0;
          onProgressRef.current(pos, dur);
        }
      }

      if (isSimulcast && dur > 0 && video.readyState >= 2) {
        syncCounter++;
        if (syncCounter >= 8) {
          syncCounter = 0;
          const target = syncProviderRef.current?.();
          if (target != null && target >= 0) {
            const clamped = Math.min(target, Math.max(0, dur - 1.5));
            if (Math.abs(pos - clamped) > 3.2) {
              video.currentTime = clamped;
            }
          }
        }
      }
    }, 500);

    return () => {
      if (!isLive && !isSimulcast && onProgressRef.current) {
        const pos = Number.isFinite(video.currentTime) ? video.currentTime : 0;
        const dur = Number.isFinite(video.duration) ? video.duration : 0;
        if (pos >= 3) onProgressRef.current(pos, dur);
      }
      window.clearInterval(interval);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("canplay", onCanPlay);
      video.removeEventListener("error", onError);
    };
  }, [isSimulcast, streamUrl]);

  // Auto-hide controls after 3.2s while playing
  useEffect(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (controlsVisible && isPlaying && !qualityMenuOpen) {
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3200);
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [controlsVisible, isPlaying, qualityMenuOpen]);

  const togglePlayPause = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) {
      video.pause();
    } else {
      if (isSimulcast && Number.isFinite(video.duration) && video.duration > 0) {
        const target = syncProviderRef.current?.();
        if (target != null && Math.abs(video.currentTime - target) > 2.0) {
          video.currentTime = Math.min(target, Math.max(0, video.duration - 1.5));
        }
      }
      video.play().catch(() => {});
      setControlsVisible(false);
    }
  };

  const selectQuality = (opt: VideoQualityOption) => {
    setSelectedHeight(opt.height);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = opt.levelIndex;
    }
    setQualityMenuOpen(false);
  };

  const cycleMiniSize = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = (miniPresetIdx + 1) % MINI_PRESETS.length;
    setMiniPresetIdx(next);
    await resizeMiniOverlay(MINI_PRESETS[next].width).catch(() => {});
  };

  const containerStyle: React.CSSProperties =
    isFullscreen || isMiniOverlay
      ? {
          position: "relative",
          width: "100%",
          height: "100%",
          background: "#000000",
          overflow: "hidden",
          border: isMiniOverlay ? "1.5px solid rgba(225,6,0,0.75)" : "none",
          borderRadius: isMiniOverlay ? 10 : 0,
        }
      : {
          position: "relative",
          width: "100%",
          aspectRatio: "16 / 9",
          maxHeight: "min(62dvh, 580px)",
          borderRadius: 12,
          background: "#000000",
          border: "1px solid rgba(255,255,255,0.10)",
          overflow: "hidden",
        };

  const handleCastToTv = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current as (HTMLVideoElement & { remote?: { prompt?: () => Promise<void> } }) | null;
    if (v?.remote?.prompt) {
      v.remote.prompt().catch(() => setCastModalOpen(true));
    } else {
      setCastModalOpen(true);
    }
  };

  return (
    <div
      ref={containerRef}
      style={containerStyle}
      onClick={() => {
        if (controlsLocked) {
          setControlsVisible(true);
          return;
        }
        if (qualityMenuOpen) {
          setQualityMenuOpen(false);
        } else {
          setControlsVisible((v) => !v);
        }
      }}
      onDoubleClick={(e) => {
        if (isMiniOverlay || controlsLocked || isLive || isSimulcast || !videoRef.current) return;
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        if (relX < 0.4) {
          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
          flashGesture("<< -10 dtk");
        } else if (relX > 0.6) {
          videoRef.current.currentTime = videoRef.current.currentTime + 10;
          flashGesture("+10 dtk >>");
        } else {
          onToggleFullscreen();
        }
      }}
      onWheel={(e) => {
        if (isMiniOverlay || controlsLocked) return;
        if (Math.abs(e.deltaY) < 4) return;
        const nextVol = Math.max(0, Math.min(1, volumeLevel + (e.deltaY < 0 ? 0.08 : -0.08)));
        setIsMuted(nextVol <= 0.01);
        setVolumeLevel(nextVol);
        flashGesture(`Volume ${Math.round(nextVol * 100)}%`);
      }}
      onMouseDown={(e) => {
        if (isMiniOverlay && e.button === 0 && (e.target as HTMLElement).tagName === "VIDEO") {
          startWindowDrag().catch(() => {});
        }
      }}
    >
      <video
        ref={attachRef}
        playsInline
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          background: "#000000",
          display: "block",
        }}
      />

      {/* Subtle IndoF1 Watermark (hidden in Mini Overlay) */}
      {!isMiniOverlay && (
        <div
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            display: "flex",
            alignItems: "center",
            gap: 4,
            background: "rgba(5,5,6,0.38)",
            borderRadius: 4,
            padding: "3px 7px",
            pointerEvents: "none",
            zIndex: 5,
          }}
        >
          <span
            style={{
              width: 2.5,
              height: 10,
              borderRadius: 1,
              background: "rgba(225,6,0,0.85)",
            }}
          />
          <span
            className="font-display"
            style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "-0.3px" }}
          >
            <span style={{ color: "rgba(255,255,255,0.68)" }}>Indo</span>
            <span style={{ color: "rgba(255,36,30,0.85)" }}>F1</span>
          </span>
        </div>
      )}

      {/* Mini Overlay Compact Floating Controls (matches OverlayStreamManager.kt) */}
      {isMiniOverlay && (
        <div
          onMouseDown={(e) => {
            e.stopPropagation();
            startWindowDrag().catch(() => {});
          }}
          style={{
            position: "absolute",
            top: 6,
            right: 6,
            display: "flex",
            alignItems: "center",
            gap: 4,
            padding: "4px 6px",
            borderRadius: 8,
            background: "rgba(5,5,6,0.78)",
            border: "1px solid rgba(255,255,255,0.14)",
            zIndex: 20,
            cursor: "grab",
          }}
        >
          <button
            type="button"
            onClick={cycleMiniSize}
            className="tactile font-mono-tech"
            title="Ubah ukuran Overlay (S/M/L)"
            style={{
              padding: "3px 7px",
              borderRadius: 5,
              background: "rgba(200,172,120,0.22)",
              color: "#C8AC78",
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            {MINI_PRESETS[miniPresetIdx].label}
          </button>
          <button
            type="button"
            onClick={togglePlayPause}
            className="tactile"
            style={{ width: 28, height: 28, display: "grid", placeItems: "center", color: "#fff" }}
          >
            {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExitMiniOverlay?.(false);
            }}
            className="tactile"
            title="Kembali ke IndoF1"
            style={{ width: 28, height: 28, display: "grid", placeItems: "center", color: "#fff" }}
          >
            <Maximize2 size={14} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExitMiniOverlay?.(true);
            }}
            className="tactile"
            title="Tutup Overlay"
            style={{ width: 28, height: 28, display: "grid", placeItems: "center", color: "#FF241E" }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {isMiniOverlay && null}

      {/* Camera Shutter Wipe on stream switch (portrait only) */}
      {!isFullscreen && !isMiniOverlay && shutterKey > 0 && (
        <div
          key={shutterKey}
          className="shutter-wipe"
          style={{
            position: "absolute",
            inset: 0,
            background: "#050506",
            pointerEvents: "none",
            zIndex: 6,
          }}
        />
      )}

      {/* Portrait Buffering Spinner */}
      {!isMiniOverlay && isBuffering && !errorMsg && !isFullscreen && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            pointerEvents: "none",
            zIndex: 7,
          }}
        >
          <LiquidGlassSurface
            dense
            style={{ borderRadius: "50%", padding: 14, display: "grid", placeItems: "center" }}
          >
            <div
              className="animate-spin-fast"
              style={{
                width: 24,
                height: 24,
                border: "2.4px solid rgba(255,255,255,0.16)",
                borderTopColor: "#E10600",
                borderRadius: "50%",
              }}
            />
          </LiquidGlassSurface>
        </div>
      )}

      {/* Error Overlay */}
      {!isMiniOverlay && errorMsg && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(5,5,6,0.86)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: 18,
            textAlign: "center",
            zIndex: 12,
          }}
        >
          <div style={{ fontSize: 12.5, color: "#F4F4F5", maxWidth: 340 }}>{errorMsg}</div>
          <GlassSecondaryButton
            text="Muat Ulang Stream"
            icon={<RefreshCw size={14} />}
            onClick={() => {
              setErrorMsg(null);
              setIsBuffering(true);
              if (onRetry) {
                onRetry();
              } else if (videoRef.current) {
                videoRef.current.load();
                videoRef.current.play().catch(() => {});
              }
            }}
          />
        </div>
      )}

      {/* VIP Transparent Live Tracking Overlay Slot */}
      {!isMiniOverlay && overlayChildren}

      {/* Gesture Feedback Pill (-10s / +10s / Volume) */}
      {gestureFeedback && (
        <div
          className="font-mono-tech animate-fade-in"
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 36,
            borderRadius: 10,
            background: "rgba(5,5,6,0.82)",
            border: "1px solid rgba(255,255,255,0.22)",
            padding: "8px 16px",
            fontSize: 13,
            fontWeight: 700,
            color: "#FFFFFF",
            pointerEvents: "none",
          }}
        >
          {gestureFeedback}
        </div>
      )}

      {/* Lock Screen Unlock Pill */}
      {!isMiniOverlay && controlsLocked && controlsVisible && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setControlsLocked(false);
            flashGesture("Layar dibuka");
          }}
          className="tactile font-mono-tech"
          style={{
            position: "absolute",
            bottom: 16,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 38,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            borderRadius: 999,
            background: "rgba(225,6,0,0.92)",
            color: "#FFFFFF",
            padding: "8px 14px",
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          <Unlock size={14} />
          <span>BUKA KUNCI LAYAR</span>
        </button>
      )}

      {/* Interactive Broadcast HUD Controls */}
      {!isMiniOverlay && !controlsLocked && controlsVisible && !errorMsg && (!isBuffering || isFullscreen) && (
        <div
          className="animate-fade-in"
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(5,5,6,0.72) 0%, transparent 45%, rgba(5,5,6,0.86) 100%)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: 10,
            zIndex: 10,
          }}
        >
          {/* Top broadcast bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              paddingRight: 72,
            }}
          >
            <LiveStatusChip
              isLive={isLive || isSimulcast}
              label={isLive ? "LIVE" : isSimulcast ? "SIMULCAST" : "REPLAY"}
            />
            <div
              className="font-mono-tech line-clamp-1"
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: "0.8px",
                color: "#FFFFFF",
              }}
            >
              {title.toUpperCase()}
            </div>
          </div>

          {/* Center Play/Pause Cluster */}
          <div style={{ display: "flex", justifyContent: "center" }}>
            <LiquidGlassSurface
              dense
              style={{
                borderRadius: 12,
                padding: "6px 10px",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              {!isLive && !isSimulcast && (
                <HudIconBtn
                  title="Mundur 10 detik"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (videoRef.current) {
                      videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
                    }
                  }}
                >
                  <RotateCcw size={18} />
                </HudIconBtn>
              )}

              <button
                type="button"
                onClick={togglePlayPause}
                className="tactile"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 8,
                  background: "#E10600",
                  display: "grid",
                  placeItems: "center",
                  color: "#FFFFFF",
                }}
              >
                {isPlaying ? <Pause size={26} /> : <Play size={26} fill="#fff" />}
              </button>

              {!isLive && !isSimulcast && (
                <HudIconBtn
                  title="Maju 10 detik"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (videoRef.current) {
                      videoRef.current.currentTime = videoRef.current.currentTime + 10;
                    }
                  }}
                >
                  <RotateCw size={18} />
                </HudIconBtn>
              )}
            </LiquidGlassSurface>
          </div>

          {/* Bottom telemetry time & controls */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {!isLive && !isSimulcast && durationSec > 0 ? (
              <input
                type="range"
                min={0}
                max={durationSec}
                step={0.5}
                value={Math.min(positionSec, durationSec)}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (videoRef.current) videoRef.current.currentTime = val;
                  setPositionSec(val);
                }}
                className="replay-slider"
                style={{
                  background: `linear-gradient(90deg, #E10600 ${(positionSec / durationSec) * 100}%, rgba(255,255,255,0.25) ${(positionSec / durationSec) * 100}%)`,
                }}
              />
            ) : isSimulcast && durationSec > 0 ? (
              <div
                style={{
                  width: "100%",
                  height: 3,
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.22)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, (positionSec / durationSec) * 100)}%`,
                    height: "100%",
                    background: "#E10600",
                  }}
                />
              </div>
            ) : null}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: isCompactHud ? 6 : 8,
                minWidth: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: isCompactHud ? 6 : 8,
                  minWidth: 0,
                  flex: "1 1 auto",
                  overflow: "hidden",
                }}
              >
                <TelemetryEqualizerBars active={isPlaying && !isMuted} />
                <span
                  className="font-mono-tech"
                  style={{
                    fontSize: isCompactHud ? 10 : 11,
                    fontWeight: 600,
                    color: "rgba(255,255,255,0.92)",
                    letterSpacing: "0.5px",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {isLive
                    ? "LIVE"
                    : isSimulcast
                      ? isCompactHud
                        ? `SYNC ${formatSeconds(positionSec)}`
                        : `SYNC · ${formatSeconds(positionSec)} / ${formatSeconds(durationSec)}`
                      : `${formatSeconds(positionSec)} / ${formatSeconds(durationSec)}`}
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: isCompactHud ? 4 : 6,
                  flexShrink: 0,
                }}
              >
                {showQualitySelector && (qualities.length > 1 || activeVideoHeight !== null) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQualityMenuOpen((v) => !v);
                    }}
                    className="tactile font-mono-tech"
                    style={{
                      minHeight: isCompactHud ? 30 : 34,
                      borderRadius: 6,
                      background: qualityMenuOpen ? "#E10600" : "rgba(255,255,255,0.14)",
                      color: "#FFFFFF",
                      padding: isCompactHud ? "3px 6px" : "4px 8px",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 10,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    {!isCompactHud && <SlidersHorizontal size={13} />}
                    <span>
                      {selectedHeight
                        ? `${selectedHeight}p`
                        : activeVideoHeight
                          ? isCompactHud
                            ? `${activeVideoHeight}p`
                            : `AUTO ${activeVideoHeight}p`
                          : "AUTO"}
                    </span>
                  </button>
                )}

                {showSidebarToggle && isFullscreen && onToggleSidebar && (
                  <HudIconBtn
                    title={sidebarOpen ? "Tutup Sidebar" : "Buka Chat & Radar"}
                    highlighted={sidebarOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSidebar();
                    }}
                  >
                    <MessageSquare size={16} />
                  </HudIconBtn>
                )}

                {extraHudControls}

                <HudIconBtn
                  title="Cast ke Smart TV / Chromecast"
                  onClick={handleCastToTv}
                >
                  <Cast size={16} />
                </HudIconBtn>

                <HudIconBtn
                  title="Kunci Layar Player"
                  onClick={(e) => {
                    e.stopPropagation();
                    setControlsLocked(true);
                    setControlsVisible(false);
                    flashGesture("Layar terkunci");
                  }}
                >
                  <Lock size={15} />
                </HudIconBtn>

                {onRequestMiniOverlay && (
                  <HudIconBtn
                    title="Pop-Up Overlay Stream"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestMiniOverlay();
                    }}
                  >
                    <PictureInPicture2 size={17} />
                  </HudIconBtn>
                )}

                <HudIconBtn
                  title={isMuted ? "Bunyikan" : "Bisukan"}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMuted((m) => !m);
                  }}
                >
                  {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                </HudIconBtn>

                <HudIconBtn
                  title={isFullscreen ? "Keluar Layar Penuh" : "Layar Penuh"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFullscreen();
                  }}
                >
                  {isFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                </HudIconBtn>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Universal Resolution Selector Popup */}
      {!isMiniOverlay && qualityMenuOpen && showQualitySelector && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            right: 12,
            bottom: 58,
            width: 156,
            borderRadius: 10,
            background: "rgba(16,18,24,0.95)",
            border: "1px solid rgba(255,255,255,0.16)",
            padding: 6,
            zIndex: 20,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <div
            className="font-mono-tech"
            style={{
              fontSize: 9.5,
              fontWeight: 700,
              letterSpacing: "0.8px",
              color: "#C8AC78",
              padding: "4px 8px",
            }}
          >
            RESOLUSI VIDEO
          </div>
          {qualities.map((opt) => {
            const active = selectedHeight === opt.height;
            const rowLabel =
              opt.height === null && activeVideoHeight !== null
                ? `Auto (${activeVideoHeight}p)`
                : opt.label;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => selectQuality(opt)}
                className="tactile"
                style={{
                  width: "100%",
                  borderRadius: 6,
                  background: active ? "#E10600" : "transparent",
                  color: "#FFFFFF",
                  padding: "7px 10px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 12,
                  fontWeight: active ? 700 : 500,
                }}
              >
                <span>{rowLabel}</span>
                {active && (
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#fff" }} />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Cast to TV Helper Popup */}
      {!isMiniOverlay && castModalOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 40,
            background: "rgba(5,5,6,0.88)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 360,
              borderRadius: 12,
              background: "#101216",
              border: "1px solid rgba(255,255,255,0.16)",
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#C8AC78" }}>
                <Cast size={16} />
                <span className="font-mono-tech" style={{ fontSize: 11, fontWeight: 700 }}>
                  CAST KE SMART TV / CHROMECAST
                </span>
              </div>
              <button type="button" onClick={() => setCastModalOpen(false)} style={{ color: "#A4A6B0" }}>
                <X size={15} />
              </button>
            </div>
            <div style={{ fontSize: 12, color: "#A4A6B0", lineHeight: "18px" }}>
              Salin tautan stream ini untuk diputar langsung di Smart TV (browser TV / VLC / Web Video Caster) atau gunakan Cast layar Windows (Win+K) / AirPlay macOS.
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(streamUrl).catch(() => {});
                setCastCopied(true);
                window.setTimeout(() => setCastCopied(false), 2000);
              }}
              className="tactile"
              style={{
                borderRadius: 8,
                padding: "9px 12px",
                background: "#E10600",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 12.5,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <Copy size={14} />
              <span>{castCopied ? "Tautan Stream Disalin!" : "Salin Tautan Stream TV"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const HudIconBtn: React.FC<{
  children: React.ReactNode;
  title: string;
  highlighted?: boolean;
  onClick: (e: React.MouseEvent) => void;
}> = ({ children, title, highlighted = false, onClick }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className="tactile"
    style={{
      width: 36,
      height: 36,
      borderRadius: 6,
      background: highlighted ? "#E10600" : "rgba(255,255,255,0.13)",
      color: "#FFFFFF",
      display: "grid",
      placeItems: "center",
    }}
  >
    {children}
  </button>
);
