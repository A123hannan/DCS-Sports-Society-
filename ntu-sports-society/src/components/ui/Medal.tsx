import React from "react";

export interface MedalProps {
  rank: 1 | 2 | 3;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

export function Medal({
  rank,
  label,
  size = "md",
  className = "",
}: MedalProps) {
  const styles = {
    1: {
      bg: "bg-[#FFF4D9]",
      border: "border-[#F5C352]",
      text: "text-[#875503]",
      icon: "🥇",
      defaultLabel: "Champion",
    },
    2: {
      bg: "bg-[#F1F5F9]",
      border: "border-[#CBD5E1]",
      text: "text-[#475569]",
      icon: "🥈",
      defaultLabel: "Runner-up",
    },
    3: {
      bg: "bg-[#FFF1E8]",
      border: "border-[#F8B28B]",
      text: "text-[#9A3412]",
      icon: "🥉",
      defaultLabel: "3rd Place",
    },
  }[rank];

  const sizeStyles =
    size === "sm"
      ? "text-xs px-2 py-0.5 gap-1 font-semibold"
      : "text-xs px-2.5 py-1 gap-1.5 font-bold";

  return (
    <span
      className={`inline-flex items-center rounded-full border ${styles.bg} ${styles.border} ${styles.text} ${sizeStyles} ${className}`}
    >
      <span aria-hidden="true">{styles.icon}</span>
      <span>{label || styles.defaultLabel}</span>
    </span>
  );
}
