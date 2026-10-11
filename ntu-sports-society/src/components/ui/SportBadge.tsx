import React from "react";

export interface SportBadgeProps {
  sportId: string;
  name?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SPORT_CONFIG: Record<
  string,
  { label: string; icon: string; bg: string; text: string; border: string }
> = {
  cricket: {
    label: "Cricket",
    icon: "🏏",
    bg: "bg-[#E2F3EC]",
    text: "text-[#0B6A52]",
    border: "border-[#A7DDCB]",
  },
  football: {
    label: "Football",
    icon: "⚽",
    bg: "bg-[#E4EDFC]",
    text: "text-[#1D5FD1]",
    border: "border-[#B8D3F8]",
  },
  basketball: {
    label: "Basketball",
    icon: "🏀",
    bg: "bg-[#FCEBDD]",
    text: "text-[#A64B0B]",
    border: "border-[#F5C7A5]",
  },
  badminton: {
    label: "Badminton",
    icon: "🏸",
    bg: "bg-[#EEE8FA]",
    text: "text-[#6D3FC4]",
    border: "border-[#D1C2F2]",
  },
  tugofwar: {
    label: "Tug of War",
    icon: "🪢",
    bg: "bg-[#FBE6EE]",
    text: "text-[#B4235A]",
    border: "border-[#F4BCCE]",
  },
  tabletennis: {
    label: "Table Tennis",
    icon: "🏓",
    bg: "bg-[#E0F4F9]",
    text: "text-[#00708A]",
    border: "border-[#AEE1EC]",
  },
};

export function SportBadge({
  sportId,
  name,
  size = "md",
  className = "",
}: SportBadgeProps) {
  const normId = sportId.toLowerCase().replace(/[^a-z]/g, "");
  const config = SPORT_CONFIG[normId] ?? {
    label: name || sportId,
    icon: "🏆",
    bg: "bg-surface-alt",
    text: "text-ink",
    border: "border-line",
  };

  const sizeStyles = {
    sm: "text-xs px-2 py-0.5 gap-1 font-medium",
    md: "text-xs px-2.5 py-1 gap-1.5 font-semibold",
    lg: "text-sm px-3.5 py-1.5 gap-2 font-bold",
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-full border ${config.bg} ${config.text} ${config.border} ${sizeStyles} ${className}`}
    >
      <span aria-hidden="true">{config.icon}</span>
      <span>{name || config.label}</span>
    </span>
  );
}
