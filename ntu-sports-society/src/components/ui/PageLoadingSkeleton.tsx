import React from "react";
import { Spinner } from "@/components/ui/Spinner";

interface PageLoadingSkeletonProps {
  title?: string;
  subtitle?: string;
  cards?: number;
}

export function PageLoadingSkeleton({
  title = "Loading page…",
  subtitle = "Fetching latest tournament data",
  cards = 3,
}: PageLoadingSkeletonProps) {
  return (
    <div
      className="mx-auto w-full max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <Spinner size="md" />
        </span>
        <div>
          <p className="font-display text-lg font-bold text-ink">{title}</p>
          <p className="text-xs text-muted">{subtitle}</p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="h-8 w-64 max-w-full animate-pulse rounded-xl bg-surface-alt" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded-lg bg-surface-alt" />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, idx) => (
          <div
            key={idx}
            className="h-44 animate-pulse rounded-2xl border border-line bg-surface p-5 shadow-xs"
          >
            <div className="h-4 w-24 rounded-md bg-surface-alt" />
            <div className="mt-4 h-6 w-3/4 rounded-lg bg-surface-alt" />
            <div className="mt-3 h-4 w-1/2 rounded-md bg-surface-alt" />
          </div>
        ))}
      </div>
    </div>
  );
}
