import React from "react";

export interface NoteCalloutProps {
  title?: string;
  variant?: "rest" | "info" | "warning" | "success";
  icon?: string;
  children: React.ReactNode;
  className?: string;
}

export function NoteCallout({
  title,
  variant = "rest",
  icon,
  children,
  className = "",
}: NoteCalloutProps) {
  const styles = {
    rest: {
      bg: "bg-[#FFF6E3]",
      border: "border-[#E7CE97]",
      ink: "text-[#6B4600]",
      defaultIcon: "⏱️",
    },
    info: {
      bg: "bg-[#E2F3EC]",
      border: "border-[#A7DDCB]",
      ink: "text-[#0B6A52]",
      defaultIcon: "ℹ️",
    },
    warning: {
      bg: "bg-[#FEE2E2]",
      border: "border-[#FCA5A5]",
      ink: "text-[#991B1B]",
      defaultIcon: "⚠️",
    },
    success: {
      bg: "bg-[#DCFCE7]",
      border: "border-[#86EFAC]",
      ink: "text-[#166534]",
      defaultIcon: "✅",
    },
  }[variant];

  return (
    <div
      role="note"
      className={`rounded-xl border p-4 text-sm ${styles.bg} ${styles.border} ${styles.ink} ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="text-base select-none mt-0.5" aria-hidden="true">
          {icon || styles.defaultIcon}
        </span>
        <div className="flex-1">
          {title && <h4 className="font-semibold mb-1 text-sm">{title}</h4>}
          <div className="leading-relaxed opacity-95 text-xs sm:text-sm">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
