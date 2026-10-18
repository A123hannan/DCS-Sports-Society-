import React from "react";

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  children: React.ReactNode;
  count?: number;
}

export function Chip({
  active = false,
  children,
  count,
  className = "",
  ...props
}: ChipProps) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-[40px] items-center justify-center whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        active
          ? "border-primary bg-primary text-white shadow-sm"
          : "border-line bg-surface text-ink hover:bg-surface-alt active:scale-[0.98]"
      } ${className}`}
      {...props}
    >
      <span>{children}</span>
      {count !== undefined && (
        <span
          className={`ml-1.5 rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
            active ? "bg-white/20 text-white" : "bg-surface-alt text-muted"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

export interface ChipRowProps {
  children: React.ReactNode;
  className?: string;
  label?: string;
}

export function ChipRow({ children, className = "", label }: ChipRowProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`no-scrollbar flex items-center gap-2 overflow-x-auto py-1.5 px-0.5 scroll-smooth after:content-[''] after:w-4 after:shrink-0 ${className}`}
    >
      {children}
    </div>
  );
}
