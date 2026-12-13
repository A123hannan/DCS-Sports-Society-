import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ScheduleLaunchCountdown } from "./ScheduleLaunchCountdown";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

describe("ScheduleLaunchCountdown", () => {
  it("shows the pre-launch countdown without a post-launch success card", () => {
    const countdown = renderToStaticMarkup(
      <ScheduleLaunchCountdown
        targetAt="2026-12-21T10:00:00+05:00"
      />,
    );
    expect(countdown).toContain("Countdown to schedule launch");
    expect(countdown).toContain("Schedule launch countdown");
    expect(countdown).toContain("Days");
    expect(countdown).toContain("Seconds");
    expect(countdown).not.toContain("The tournament schedule is live!");
    expect(countdown).not.toContain('href="/schedule"');
  });
});
