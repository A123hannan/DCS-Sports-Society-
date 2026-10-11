import React from "react";
import type { Gender } from "@/lib/types";

export interface GenderTagProps {
  gender: Gender;
  size?: "sm" | "md";
  className?: string;
}

export function GenderTag({
  gender,
  size = "md",
  className = "",
}: GenderTagProps) {
  const isMale = gender === "male";
  const sizeStyles = size === "sm" ? "text-xs px-2 py-0.5" : "text-xs px-2.5 py-1 font-medium";

  return (
    <span
      className={`inline-flex items-center rounded-md border border-line bg-surface font-sans text-ink ${sizeStyles} ${className}`}
    >
      <span className="mr-1 opacity-70" aria-hidden="true">
        {isMale ? "♂" : "♀"}
      </span>
      <span>{isMale ? "Men" : "Women"}</span>
    </span>
  );
}
