import React from "react";
import type { Match } from "@/lib/types";

export interface StatusPillProps {
  status: Match["status"];
  provisional?: boolean;
  className?: string;
}

export function StatusPill({
  status,
  provisional = false,
  className = "",
}: StatusPillProps) {
  if (provisional) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#B89647] bg-[#FFF8EB] px-2.5 py-0.5 text-xs font-semibold text-[#8C6207] ${className}`}
        title="Provisional time slot: exact timing is finalized when preceding matches complete."
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#D49E1F]" aria-hidden="true" />
        <span>Provisional</span>
      </span>
    );
  }

  const styles = {
    scheduled: {
      bg: "bg-surface-alt",
      text: "text-muted",
      border: "border-line",
      label: "Scheduled",
      dot: "bg-muted/60",
    },
    live: {
      bg: "bg-emerald-50",
      text: "text-emerald-700",
      border: "border-emerald-300",
      label: "Live Now",
      dot: "bg-emerald-500 animate-pulse",
    },
    finished: {
      bg: "bg-slate-100",
      text: "text-slate-600",
      border: "border-slate-200",
      label: "Finished",
      dot: "bg-slate-400",
    },
    postponed: {
      bg: "bg-amber-50",
      text: "text-amber-800",
      border: "border-amber-300",
      label: "Postponed",
      dot: "bg-amber-500",
    },
  }[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles.bg} ${styles.text} ${styles.border} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />
      <span>{styles.label}</span>
    </span>
  );
}
