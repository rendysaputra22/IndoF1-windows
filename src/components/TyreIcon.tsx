import React from "react";

export const TyreWheelIcon: React.FC<{ compound?: string; size?: number }> = ({
  compound = "",
  size = 18,
}) => {
  const norm = compound.trim().toUpperCase();
  const ring = norm.startsWith("S")
    ? "#E8002D"
    : norm.startsWith("M")
      ? "#FACC15"
      : norm.startsWith("H")
        ? "#F4F4F5"
        : norm.startsWith("I")
          ? "#22C55E"
          : norm.startsWith("W")
            ? "#3B82F6"
            : "#8C8C96";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-label={compound || "Tyre"}
      style={{ flexShrink: 0, display: "inline-block", verticalAlign: "middle" }}
    >
      <circle cx="12" cy="12" r="11" fill="#15171D" />
      <circle cx="12" cy="12" r="8.4" fill="none" stroke={ring} strokeWidth="2.3" />
      <circle cx="12" cy="12" r="5.2" fill="#23262F" stroke="#525766" strokeWidth="0.9" />
      <path
        d="M12 7.4V16.6M7.4 12H16.6M8.8 8.8L15.2 15.2M15.2 8.8L8.8 15.2"
        stroke="#8A90A2"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.8" fill={ring} />
    </svg>
  );
};
