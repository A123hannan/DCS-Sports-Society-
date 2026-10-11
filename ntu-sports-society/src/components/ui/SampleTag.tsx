import React from "react";

export interface SampleTagProps {
  label?: string;
  className?: string;
}

export function SampleTag({
  label = "Sample Record",
  className = "",
}: SampleTagProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border border-[#E6C687] bg-[#FFF6E3] px-2 py-0.5 text-[11px] font-semibold text-[#6B4600] uppercase tracking-wider ${className}`}
      title="This record is placeholder / sample data. Not verified real roster or winner."
    >
      <span aria-hidden="true">⚠️</span>
      <span>{label}</span>
    </span>
  );
}
