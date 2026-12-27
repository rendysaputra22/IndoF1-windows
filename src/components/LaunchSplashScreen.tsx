import React from "react";

interface LaunchSplashScreenProps {
  statusLabel: string;
  isReady: boolean;
  visible: boolean;
}

export const LaunchSplashScreen: React.FC<LaunchSplashScreenProps> = ({
  statusLabel,
  isReady,
  visible,
}) => {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "linear-gradient(180deg, #0E1016 0%, #07080B 50%, #050506 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "36px 36px 34px",
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? "auto" : "none",
        transition: "opacity 320ms cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      {/* Top quiet technical eyebrow */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, opacity: 0.85 }}>
        <span
          className="animate-pulse-dot"
          style={{ width: 6, height: 6, borderRadius: "50%", background: "#E10600" }}
        />
        <span
          className="font-mono-tech"
          style={{
            fontSize: 10.5,
            fontWeight: 600,
            letterSpacing: "2px",
            color: "#888A94",
          }}
        >
          PITWALL BROADCAST
        </span>
      </div>

      {/* Center Brand Lockup: IndoF1 + Progress Bar */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 6,
              height: 36,
              borderRadius: 2,
              background: "#E10600",
            }}
          />
          <div
            className="font-display"
            style={{
              fontSize: 40,
              fontWeight: 700,
              letterSpacing: "-1.4px",
              lineHeight: 1,
            }}
          >
            <span style={{ color: "#F4F4F5" }}>Indo</span>
            <span style={{ color: "#FF241E" }}>F1</span>
          </div>
        </div>

        <div
          className="font-mono-tech"
          style={{
            marginTop: 10,
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: "1.6px",
            color: "#C8AC78",
            textAlign: "center",
          }}
        >
          FORMULA 1 LIVE · REPLAYS · TELEMETRY
        </div>

        <div
          style={{
            marginTop: 32,
            width: 210,
            height: 3,
            borderRadius: 999,
            background: "rgba(255,255,255,0.10)",
            overflow: "hidden",
          }}
        >
          {isReady ? (
            <div style={{ width: "100%", height: "100%", background: "#E10600" }} />
          ) : (
            <div className="progress-indeterminate" />
          )}
        </div>

        <div
          style={{
            marginTop: 14,
            fontSize: 12.5,
            color: "#A4A6B0",
          }}
        >
          {statusLabel}
        </div>

        <div
          style={{
            marginTop: 22,
            width: 180,
            height: 1,
            background: "rgba(255,255,255,0.06)",
          }}
        />
      </div>

      {/* Bottom Developer Credit: rnd.dev */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
        <span
          className="font-mono-tech"
          style={{
            fontSize: 9.5,
            fontWeight: 600,
            letterSpacing: "2px",
            color: "#888A94",
          }}
        >
          CRAFTED BY
        </span>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 14px",
            borderRadius: 999,
            background: "#0B0C0F",
            border: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <span
            style={{ width: 5, height: 5, borderRadius: "50%", background: "#C8AC78" }}
          />
          <span
            className="font-mono-tech"
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              letterSpacing: "0.6px",
              color: "#F4F4F5",
            }}
          >
            rnd.dev
          </span>
        </div>
      </div>
    </div>
  );
};
