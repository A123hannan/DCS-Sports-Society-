import React from "react";

export interface SampleTagProps {
  label?: string;
  className?: string;
}

export function SampleTag({
  label = "Sample data",
  className = "",
}: SampleTagProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-primary/25 bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary ${className}`}
      title="This content is sample data and has not been verified"
    >
      {label}
    </span>
  );
}
