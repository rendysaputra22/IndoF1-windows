import React from "react";
import { BroadcastSignalState } from "../lib/types";

export const LiquidGlassSurface: React.FC<{
  children: React.ReactNode;
  dense?: boolean;
  accentTint?: string;
  style?: React.CSSProperties;
  className?: string;
  onClick?: () => void;
}> = ({ children, dense = false, accentTint, style, className = "", onClick }) => {
  const customStyle: React.CSSProperties = {
    borderRadius: 12,
    ...(accentTint
      ? {
          background: `linear-gradient(180deg, ${accentTint}33 0%, rgba(11,12,15,0.95) 100%)`,
          borderColor: `${accentTint}70`,
        }
      : {}),
    ...style,
  };
  return (
    <div
      className={`liquid-glass ${dense ? "dense" : ""} ${onClick ? "tactile" : ""} ${className}`}
      style={customStyle}
      onClick={onClick}
    >
      {children}
    </div>
  );
};

export const SolidTelemetryCard: React.FC<{
  children: React.ReactNode;
  topAccentColor?: string;
  padding?: number | string;
  style?: React.CSSProperties;
  className?: string;
  onClick?: () => void;
}> = ({ children, topAccentColor, padding = 14, style, className = "", onClick }) => (
  <div
    className={`solid-telemetry-card ${onClick ? "tactile" : ""} ${className}`}
    style={{
      padding,
      ...(topAccentColor ? { borderTop: `2.5px solid ${topAccentColor}` } : {}),
      ...style,
    }}
    onClick={onClick}
  >
    {children}
  </div>
);

export const PitwallSignalBadge: React.FC<{
  state: BroadcastSignalState;
  customLabel?: string;
  onClick?: () => void;
}> = ({ state, customLabel, onClick }) => {
  const config = {
    LIVE: {
      bg: "#E10600",
      border: "#FF241E",
      dot: "#FFFFFF",
      text: "#F4F4F5",
      label: customLabel || "LIVE BROADCAST",
    },
    SIGNAL_ONLINE: {
      bg: "#123321",
      border: "rgba(34,197,94,0.65)",
      dot: "#22C55E",
      text: "#F4F4F5",
      label: customLabel || "SIGNAL ONLINE",
    },
    REPLAY_AVAILABLE: {
      bg: "rgba(200,172,120,0.12)",
      border: "rgba(200,172,120,0.32)",
      dot: "#C8AC78",
      text: "#F4F4F5",
      label: customLabel || "REPLAY AVAILABLE",
    },
    OFFLINE: {
      bg: "#17191F",
      border: "rgba(255,255,255,0.08)",
      dot: "#888A94",
      text: "#A4A6B0",
      label: customLabel || "NO ACTIVE SESSION",
    },
  }[state];

  return (
    <div
      onClick={onClick}
      className={`chamfer-tag font-mono-tech ${onClick ? "tactile" : ""}`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: config.bg,
        border: `1px solid ${config.border}`,
        padding: "5px 9px",
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: "1px",
        color: config.text,
        cursor: onClick ? "pointer" : "default",
        whiteSpace: "nowrap",
      }}
    >
      <span
        className={state === "LIVE" ? "animate-pulse-dot" : ""}
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: config.dot,
          flexShrink: 0,
        }}
      />
      <span>{config.label.toUpperCase()}</span>
    </div>
  );
};

export const LiveStatusChip: React.FC<{
  isLive: boolean;
  label: string;
}> = ({ isLive, label }) => (
  <PitwallSignalBadge
    state={isLive ? "LIVE" : "REPLAY_AVAILABLE"}
    customLabel={label}
  />
);

export const PrimaryActionButton: React.FC<{
  text: string;
  onClick: () => void;
  enabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  editorialWhite?: boolean;
  fullWidth?: boolean;
  style?: React.CSSProperties;
}> = ({
  text,
  onClick,
  enabled = true,
  loading = false,
  icon,
  editorialWhite = false,
  fullWidth = false,
  style,
}) => {
  const disabled = !enabled || loading;
  const bg = disabled ? "#17191F" : editorialWhite ? "#F4F4F5" : "#E10600";
  const fg = disabled ? "#888A94" : editorialWhite ? "#050506" : "#FFFFFF";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="chamfer-primary tactile font-mono-tech"
      style={{
        minHeight: 46,
        width: fullWidth ? "100%" : undefined,
        background: bg,
        color: fg,
        padding: "11px 18px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        fontWeight: 700,
        fontSize: 11.5,
        letterSpacing: "1.1px",
        textTransform: "uppercase",
        ...style,
      }}
    >
      {loading ? (
        <span
          className="animate-spin-fast"
          style={{
            width: 15,
            height: 15,
            border: `2px solid ${fg}40`,
            borderTopColor: fg,
            borderRadius: "50%",
          }}
        />
      ) : (
        icon
      )}
      <span className="line-clamp-1">{text}</span>
    </button>
  );
};

export const GlassSecondaryButton: React.FC<{
  text: string;
  onClick: () => void;
  enabled?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  style?: React.CSSProperties;
}> = ({ text, onClick, enabled = true, icon, fullWidth = false, style }) => (
  <button
    type="button"
    disabled={!enabled}
    onClick={onClick}
    className="tactile font-mono-tech"
    style={{
      minHeight: 42,
      width: fullWidth ? "100%" : undefined,
      background: "rgba(16, 18, 22, 0.88)",
      border: "1px solid rgba(255, 255, 255, 0.16)",
      borderRadius: 4,
      color: "#F4F4F5",
      padding: "9px 14px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      fontWeight: 600,
      fontSize: 11,
      letterSpacing: "0.9px",
      textTransform: "uppercase",
      opacity: enabled ? 1 : 0.5,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {icon}
    <span>{text}</span>
  </button>
);

export const GlassSegmentTabBar: React.FC<{
  tabs: string[];
  selectedIndex: number;
  onSelect: (idx: number) => void;
}> = ({ tabs, selectedIndex, onSelect }) => (
  <LiquidGlassSurface dense style={{ borderRadius: 6, padding: 3 }}>
    <div style={{ display: "flex", gap: 3, width: "100%" }}>
      {tabs.map((title, idx) => {
        const selected = idx === selectedIndex;
        return (
          <button
            key={title}
            type="button"
            onClick={() => onSelect(idx)}
            className="tactile font-mono-tech"
            style={{
              flex: 1,
              minHeight: 42,
              borderRadius: 4,
              background: selected ? "#E10600" : "transparent",
              color: selected ? "#FFFFFF" : "#A4A6B0",
              fontWeight: selected ? 700 : 600,
              fontSize: 10.5,
              letterSpacing: "0.8px",
              textTransform: "uppercase",
              padding: "8px 6px",
              transition: "background-color 180ms ease, color 180ms ease",
            }}
          >
            <span className="line-clamp-1">{title}</span>
          </button>
        );
      })}
    </div>
  </LiquidGlassSurface>
);

export const TelemetryEqualizerBars: React.FC<{
  active: boolean;
  barColor?: string;
}> = ({ active, barColor = "#FF241E" }) => {
  const staticScale = [0.45, 0.92, 0.62, 0.8];
  return (
    <div style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, height: 14 }}>
      {[1, 2, 3, 4].map((n, i) => (
        <span
          key={n}
          className={`eq-bar ${active ? `active-${n}` : ""}`}
          style={{
            background: barColor,
            transform: active ? undefined : `scaleY(${staticScale[i]})`,
          }}
        />
      ))}
    </div>
  );
};

export const StateFeedbackBox: React.FC<{
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  loadingLabel?: string;
  emptyTitle?: string;
  emptyDetail?: string;
  onRetry?: () => void;
}> = ({
  loading = false,
  error = null,
  empty = false,
  loadingLabel = "Memuat...",
  emptyTitle = "",
  emptyDetail = "",
  onRetry,
}) => {
  const topAccent = error ? "#E10600" : loading ? "#C8AC78" : undefined;
  return (
    <SolidTelemetryCard topAccentColor={topAccent} padding={18}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 10,
        }}
      >
        {loading ? (
          <>
            <TelemetryEqualizerBars active barColor="#C8AC78" />
            <div
              className="font-mono-tech"
              style={{ fontSize: 11, fontWeight: 600, letterSpacing: "1.1px", color: "#A4A6B0" }}
            >
              {loadingLabel.toUpperCase()}
            </div>
          </>
        ) : error ? (
          <>
            <div
              className="font-mono-tech"
              style={{ fontSize: 11, fontWeight: 700, letterSpacing: "1.1px", color: "#FF241E" }}
            >
              SIGNAL INTERRUPTED
            </div>
            <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>{error}</div>
            {onRetry && <GlassSecondaryButton text="Reconnect" onClick={onRetry} />}
          </>
        ) : empty ? (
          <>
            <div
              className="font-mono-tech"
              style={{ fontSize: 11, fontWeight: 700, letterSpacing: "1.1px", color: "#F4F4F5" }}
            >
              {emptyTitle.toUpperCase()}
            </div>
            <div style={{ fontSize: 12.5, color: "#A4A6B0" }}>{emptyDetail}</div>
            {onRetry && <GlassSecondaryButton text="Muat Ulang" onClick={onRetry} />}
          </>
        ) : null}
      </div>
    </SolidTelemetryCard>
  );
};

export const ModalSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title?: string;
  maxWidth?: number;
  children: React.ReactNode;
}> = ({ open, onClose, title, maxWidth = 540, children }) => {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      className="animate-fade-in"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background: "rgba(0, 0, 0, 0.72)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-pop scroll-area"
        style={{
          width: "100%",
          maxWidth,
          maxHeight: "86vh",
          background: "#0B0C0F",
          borderRadius: 16,
          border: "1px solid rgba(255,255,255,0.14)",
          boxShadow: "0 24px 64px rgba(0,0,0,0.78)",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: title ? "space-between" : "flex-end",
            padding: "12px 16px 6px",
            position: "sticky",
            top: 0,
            background: "rgba(11,12,15,0.96)",
            backdropFilter: "blur(8px)",
            zIndex: 3,
          }}
        >
          {title && (
            <span
              className="font-mono-tech"
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: "1.2px",
                color: "#A4A6B0",
              }}
            >
              {title.toUpperCase()}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="tactile"
            title="Tutup (Esc)"
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              background: "#17191F",
              border: "1px solid rgba(255,255,255,0.10)",
              color: "#A4A6B0",
              display: "grid",
              placeItems: "center",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
