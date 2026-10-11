import React from "react";

export interface ScoreStepperProps {
  value: number;
  onChange: (newValue: number) => void;
  min?: number;
  max?: number;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export function ScoreStepper({
  value,
  onChange,
  min = 0,
  max = 999,
  label,
  disabled = false,
  className = "",
}: ScoreStepperProps) {
  const handleDecrement = () => {
    if (value > min) {
      onChange(value - 1);
    }
  };

  const handleIncrement = () => {
    if (value < max) {
      onChange(value + 1);
    }
  };

  return (
    <div className={`inline-flex flex-col items-center gap-1 ${className}`}>
      {label && (
        <span className="text-xs font-medium text-muted">{label}</span>
      )}
      <div className="inline-flex items-center rounded-xl border border-line bg-surface p-1 shadow-sm">
        <button
          type="button"
          onClick={handleDecrement}
          disabled={disabled || value <= min}
          aria-label={`Decrease ${label || "score"}`}
          className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-surface-alt font-display text-lg font-bold text-ink transition-colors hover:bg-line active:scale-95 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          −
        </button>
        <span
          className="min-w-[48px] px-3 text-center font-display text-xl font-extrabold text-ink"
          aria-live="polite"
        >
          {value}
        </span>
        <button
          type="button"
          onClick={handleIncrement}
          disabled={disabled || value >= max}
          aria-label={`Increase ${label || "score"}`}
          className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-surface-alt font-display text-lg font-bold text-ink transition-colors hover:bg-line active:scale-95 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          +
        </button>
      </div>
    </div>
  );
}
